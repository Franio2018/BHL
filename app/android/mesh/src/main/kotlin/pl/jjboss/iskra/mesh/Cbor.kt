// CBOR na łączu (MODEL_DANYCH.md, pkt 1), odpowiednik `cborg` w core/ (TS).
//
// Dekoder czyta dowolne Wire (cudze bajty, także od atakującego), ale bez rekursji powyżej 64 poziomów.
// Wynik: Long (albo BigInteger, gdy uint64 > Long.MAX), Double, ByteArray, String, Boolean, null,
// List<Any?>, Map<String, Any?> (kolejność jak w bajtach). Mapy z kluczami innymi niż tekst są odrzucane
// (jak `cborg` z domyślnym `useMaps: false`), tagi też.
//
// Koder jest tylko dla WŁASNYCH zdarzeń i ramek: deterministyczny (RFC 8949 pkt 4.2.1), klucze mapy
// posortowane po zakodowanej postaci (krótsze najpierw, potem bajtowo), najkrótsze kodowanie liczb.
// Cudzych zdarzeń nigdy nie kodujemy ponownie: przechowujemy i wysyłamy `raw`.
package pl.jjboss.iskra.mesh

import java.io.ByteArrayOutputStream
import java.math.BigInteger

class CborException(msg: String) : Exception(msg)

object Cbor {
    private const val MAX_DEPTH = 64
    private val BREAK = Any()

    fun decode(bytes: ByteArray): Any? {
        val r = Reader(bytes)
        val v = r.item(0)
        if (v === BREAK) throw CborException("nieoczekiwany break")
        if (r.pos != bytes.size) throw CborException("nadmiarowe bajty po wartości (${bytes.size - r.pos} B)")
        return v
    }

    fun encode(value: Any?): ByteArray = ByteArrayOutputStream().also { write(it, value) }.toByteArray()

    // ── dekodowanie ─────────────────────────────────────────────────────────

    private class Reader(val b: ByteArray) {
        var pos = 0

        fun byte(): Int {
            if (pos >= b.size) throw CborException("ucięte dane")
            return b[pos++].toInt() and 0xff
        }

        fun take(n: Long): ByteArray {
            if (n < 0 || n > b.size - pos) throw CborException("ucięte dane")
            val out = b.copyOfRange(pos, pos + n.toInt())
            pos += n.toInt()
            return out
        }

        /** Argument nagłówka; -1 = długość nieokreślona (31). Wartość > Long.MAX jako BigInteger. */
        fun arg(info: Int): Any = when {
            info < 24 -> info.toLong()
            info == 24 -> byte().toLong()
            info == 25 -> ((byte() shl 8) or byte()).toLong()
            info == 26 -> (0 until 4).fold(0L) { acc, _ -> (acc shl 8) or byte().toLong() }
            info == 27 -> {
                val raw = take(8)
                val bi = BigInteger(1, raw)
                if (bi.bitLength() <= 63) bi.toLong() else bi
            }
            info == 31 -> -1L
            else -> throw CborException("zła informacja dodatkowa $info")
        }

        fun len(info: Int): Long = when (val a = arg(info)) {
            is Long -> a
            else -> throw CborException("za duża długość")
        }

        fun item(depth: Int): Any? {
            if (depth > MAX_DEPTH) throw CborException("za głęboko zagnieżdżone")
            val ib = byte()
            val major = ib shr 5
            val info = ib and 0x1f
            return when (major) {
                0 -> {
                    if (info == 31) throw CborException("uint bez długości")
                    arg(info)
                }
                1 -> {
                    if (info == 31) throw CborException("negint bez długości")
                    when (val n = arg(info)) {
                        is Long -> -1L - n
                        else -> BigInteger.ONE.negate().subtract(n as BigInteger)
                    }
                }
                2 -> chunks(info, 2)
                3 -> {
                    val bytes = chunks(info, 3)
                    val dec = Charsets.UTF_8.newDecoder()
                    try {
                        dec.decode(java.nio.ByteBuffer.wrap(bytes)).toString()
                    } catch (e: java.nio.charset.CharacterCodingException) {
                        throw CborException("tekst nie jest UTF-8")
                    }
                }
                4 -> {
                    val n = len(info)
                    val out = ArrayList<Any?>()
                    if (n < 0) {
                        while (true) {
                            val v = item(depth + 1)
                            if (v === BREAK) break
                            out.add(v)
                        }
                    } else {
                        if (n > b.size - pos) throw CborException("ucięte dane")
                        for (i in 0 until n) out.add(notBreak(item(depth + 1)))
                    }
                    out
                }
                5 -> {
                    val n = len(info)
                    val out = LinkedHashMap<String, Any?>()
                    var i = 0L
                    while (n < 0 || i < n) {
                        if (n >= 0 && n > b.size - pos) throw CborException("ucięte dane")
                        val k = item(depth + 1)
                        if (k === BREAK) {
                            if (n < 0) break
                            throw CborException("nieoczekiwany break")
                        }
                        if (k !is String) throw CborException("klucz mapy nie jest tekstem")
                        out[k] = notBreak(item(depth + 1))
                        i++
                    }
                    out
                }
                6 -> throw CborException("tagi CBOR nie są obsługiwane")
                else -> when (info) {
                    20 -> false
                    21 -> true
                    22, 23 -> null
                    25 -> half((byte() shl 8) or byte())
                    26 -> java.lang.Float.intBitsToFloat(arg(26).let { (it as Long).toInt() }).toDouble()
                    27 -> java.lang.Double.longBitsToDouble(BigInteger(1, take(8)).toLong())
                    31 -> BREAK
                    else -> throw CborException("nieobsługiwana wartość prosta $info")
                }
            }
        }

        private fun notBreak(v: Any?): Any? = if (v === BREAK) throw CborException("nieoczekiwany break") else v

        /** bstr / tstr, także w kawałkach (długość nieokreślona). */
        private fun chunks(info: Int, major: Int): ByteArray {
            val n = len(info)
            if (n >= 0) return take(n)
            val out = ByteArrayOutputStream()
            while (true) {
                val ib = byte()
                if (ib == 0xff) break
                if (ib shr 5 != major || (ib and 0x1f) == 31) throw CborException("zły kawałek łańcucha")
                out.write(take(len(ib and 0x1f)))
            }
            return out.toByteArray()
        }

        private fun half(h: Int): Double {
            val exp = (h shr 10) and 0x1f
            val mant = h and 0x3ff
            val v = when (exp) {
                0 -> mant * Math.pow(2.0, -24.0)
                31 -> if (mant == 0) Double.POSITIVE_INFINITY else Double.NaN
                else -> (mant + 1024) * Math.pow(2.0, exp - 25.0)
            }
            return if (h and 0x8000 != 0) -v else v
        }
    }

    // ── kodowanie (deterministyczne) ─────────────────────────────────────────

    private fun head(out: ByteArrayOutputStream, major: Int, n: Long) {
        val m = major shl 5
        when {
            n < 0 -> throw IllegalArgumentException("ujemna długość")
            n < 24 -> out.write(m or n.toInt())
            n <= 0xff -> { out.write(m or 24); out.write(n.toInt()) }
            n <= 0xffff -> { out.write(m or 25); out.write((n shr 8).toInt() and 0xff); out.write(n.toInt() and 0xff) }
            n <= 0xffffffffL -> { out.write(m or 26); for (s in 24 downTo 0 step 8) out.write((n shr s).toInt() and 0xff) }
            else -> { out.write(m or 27); for (s in 56 downTo 0 step 8) out.write((n shr s).toInt() and 0xff) }
        }
    }

    private fun write(out: ByteArrayOutputStream, v: Any?) {
        when (v) {
            null -> out.write(0xf6)
            is Boolean -> out.write(if (v) 0xf5 else 0xf4)
            is Byte, is Short, is Int, is Long -> {
                val n = (v as Number).toLong()
                if (n >= 0) head(out, 0, n) else head(out, 1, -1L - n)
            }
            is ByteArray -> { head(out, 2, v.size.toLong()); out.write(v) }
            is String -> {
                val b = v.toByteArray(Charsets.UTF_8)
                head(out, 3, b.size.toLong()); out.write(b)
            }
            is List<*> -> { head(out, 4, v.size.toLong()); v.forEach { write(out, it) } }
            is Array<*> -> write(out, v.toList())
            is Map<*, *> -> {
                val entries = v.entries.map { (k, value) ->
                    require(k is String) { "klucz mapy musi być tekstem" }
                    encode(k) to value
                }.sortedWith { a, b -> compareEncoded(a.first, b.first) }
                for (i in 1 until entries.size)
                    require(compareEncoded(entries[i - 1].first, entries[i].first) != 0) { "powtórzony klucz mapy" }
                head(out, 5, entries.size.toLong())
                for ((k, value) in entries) { out.write(k); write(out, value) }
            }
            is Float, is Double -> throw IllegalArgumentException("liczba niecałkowita (W-K4): $v")
            else -> throw IllegalArgumentException("nie umiem zakodować ${v::class.simpleName}")
        }
    }

    /** Porządek kluczy: krótsza zakodowana postać najpierw, potem bajtowo (jak `cborg`). */
    private fun compareEncoded(a: ByteArray, b: ByteArray): Int {
        if (a.size != b.size) return a.size - b.size
        for (i in a.indices) {
            val d = (a[i].toInt() and 0xff) - (b[i].toInt() and 0xff)
            if (d != 0) return d
        }
        return 0
    }
}
