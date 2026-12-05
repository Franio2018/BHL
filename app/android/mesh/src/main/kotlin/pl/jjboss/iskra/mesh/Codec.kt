// Format na łączu (MODEL_DANYCH.md, pkt 1; odpowiednik core/src/codec.ts):
//   Wire = CBOR [ body: bstr, sig: bstr(64) ],  body = { v, t, a, ts, d },  id = SHA-256(body),
//   sig = Ed25519(sekret, id). `id` liczymy z bajtów `body` dokładnie tak, jak przyszły.
// Nigdy nie kodujemy ponownie cudzego zdarzenia: `Event.raw` to otrzymane bajty.
package pl.jjboss.iskra.mesh

class DecodeException(msg: String) : Exception(msg)

object Codec {
    /** Maks. rozmiar Wire przyjmowanego przez Ingest. */
    const val MAX_WIRE = 1024

    /** Maks. rozmiar Wire zdarzeń dla LoRa i SMS. */
    const val MAX_WIRE_LORA = 220

    /** Number.MAX_SAFE_INTEGER z TS: większe liczby `cborg` daje jako BigInt, więc nie są „number”. */
    const val MAX_SAFE = 9_007_199_254_740_991L

    /** Treść własnego zdarzenia, deterministycznie (RFC 8949 pkt 4.2.1). Tylko liczby całkowite (W-K4). */
    fun encodeBody(type: String, author: ByteArray, ts: Long, data: Map<String, Any?>): ByteArray {
        require(author.size == 32) { "autor musi mieć 32 B" }
        require(ts in 0..MAX_SAFE) { "ts musi być liczbą całkowitą ≥ 0" }
        return Cbor.encode(mapOf("v" to EventTypes.FORMAT_VERSION, "t" to EventTypes.code(type), "a" to author, "ts" to ts, "d" to data))
    }

    fun encodeWire(body: ByteArray, sig: ByteArray): ByteArray = Cbor.encode(listOf(body, sig))

    fun idOf(body: ByteArray): ByteArray = Crypto.sha256(body)

    /** Rozdziela Wire na bajty treści i podpis, bez dekodowania treści. */
    fun splitWire(raw: ByteArray): Pair<ByteArray, ByteArray> {
        val outer = try {
            Cbor.decode(raw)
        } catch (e: CborException) {
            throw DecodeException("Wire nie jest CBOR: ${e.message}")
        }
        if (outer !is List<*> || outer.size != 2) throw DecodeException("Wire nie jest parą [body, sig]")
        val body = outer[0] as? ByteArray ?: throw DecodeException("body nie jest bstr")
        val sig = outer[1] as? ByteArray ?: throw DecodeException("sig nie jest bstr(64)")
        if (sig.size != 64) throw DecodeException("sig nie jest bstr(64)")
        return body to sig
    }

    /** Liczba całkowita w zakresie `Number.isSafeInteger` (także float o wartości całkowitej, jak w JS). */
    fun safeInt(x: Any?): Long? = when (x) {
        is Long -> x.takeIf { it in -MAX_SAFE..MAX_SAFE }
        is Int -> x.toLong()
        is Double -> if (x.isFinite() && x == Math.floor(x) && Math.abs(x) <= MAX_SAFE) x.toLong() else null
        else -> null
    }

    /** Wire → widok [Event]. Nie sprawdza podpisu ani kanoniczności (to robi [Verify]). */
    fun decodeWire(raw: ByteArray): Event {
        val (body, sig) = splitWire(raw)
        val m = try {
            Cbor.decode(body)
        } catch (e: CborException) {
            throw DecodeException("body nie jest CBOR: ${e.message}")
        }
        if (m !is Map<*, *>) throw DecodeException("body nie jest mapą")
        for (k in listOf("v", "t", "a", "ts", "d")) if (!m.containsKey(k) || (m[k] == null && k != "d")) throw DecodeException("brak pola $k")
        val v = safeInt(m["v"]) ?: throw DecodeException("v nie jest liczbą")
        val t = safeInt(m["t"])?.takeIf { it >= 0 } ?: throw DecodeException("t nie jest liczbą")
        val a = (m["a"] as? ByteArray)?.takeIf { it.size == 32 } ?: throw DecodeException("a nie jest bstr(32)")
        val ts = safeInt(m["ts"])?.takeIf { it >= 0 } ?: throw DecodeException("ts nie jest uint")
        @Suppress("UNCHECKED_CAST")
        val d = m["d"] as? Map<String, Any?> ?: throw DecodeException("d nie jest mapą")
        val tInt = if (t > Int.MAX_VALUE) throw DecodeException("t za duże") else t.toInt()
        return Event(
            id = idOf(body).toHex(),
            v = v,
            t = tInt,
            type = EventTypes.name(tInt),
            author = a.toHex(),
            ts = ts,
            data = d,
            sig = sig.toHex(),
            raw = raw,
        )
    }

    /** Tworzy i podpisuje nowe własne zdarzenie. */
    fun createEvent(key: KeyPair, type: String, ts: Long, data: Map<String, Any?>): Event {
        val body = encodeBody(type, key.publicKey, ts, data)
        val sig = Crypto.sign(key.secretKey, idOf(body))
        return decodeWire(encodeWire(body, sig))
    }
}
