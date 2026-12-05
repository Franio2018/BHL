// Ramki sesji plotki (PROTOKOL_MESH.md, pkt 3). Jedna ramka = mapa CBOR z polem "k".
// Zdarzenia i migawki jadą jako bstr z `raw`, dokładnie tak, jak przyszły: nie kodujemy ich ponownie.
package pl.jjboss.iskra.mesh

sealed class Frame {
    data class Hello(val proto: Int, val flags: Int, val bag: Int, val snaps: List<Pair<String, Long>>) : Frame() // (node8 hex, gen)
    class Have(val ids: List<String>) : Frame() // krótkie id (hex 16)
    class Want(val ids: List<String>) : Frame()
    class Events(val items: List<Pair<ByteArray, Int>>) : Frame() // (raw, hops)
    class Snap(val raw: ByteArray) : Frame()
    object Bye : Frame()
}

class FrameException(msg: String) : Exception(msg)

object Frames {
    const val PROTO = 1

    /** Najwyżej tyle krótkich id w ramce `have`. */
    const val MAX_HAVE = 500

    /** Ramka `events` ≤ 30 KB; więcej = kilka ramek. */
    const val MAX_EVENTS_FRAME = 30 * 1024

    fun encode(f: Frame): ByteArray = Cbor.encode(
        when (f) {
            is Frame.Hello -> mapOf("k" to "hello", "proto" to f.proto, "flags" to f.flags, "bag" to f.bag,
                "snaps" to f.snaps.map { (n, g) -> listOf(n.hexToBytes(), g) })
            is Frame.Have -> mapOf("k" to "have", "ids" to f.ids.map { it.hexToBytes() })
            is Frame.Want -> mapOf("k" to "want", "ids" to f.ids.map { it.hexToBytes() })
            is Frame.Events -> mapOf("k" to "events", "items" to f.items.map { (raw, hops) -> listOf(raw, hops) })
            is Frame.Snap -> mapOf("k" to "snap", "raw" to f.raw)
            Frame.Bye -> mapOf("k" to "bye")
        },
    )

    private fun ids(m: Map<*, *>, k: String): List<String> {
        val l = m["ids"] as? List<*> ?: throw FrameException("$k: ids nie jest listą")
        if (l.any { it !is ByteArray }) throw FrameException("$k: ids nie jest listą bstr")
        return l.map { it as ByteArray }.filter { it.size == 8 }.map { it.toHex() }
    }

    fun decode(b: ByteArray): Frame {
        val m = try {
            Cbor.decode(b)
        } catch (e: CborException) {
            throw FrameException("ramka nie jest CBOR: ${e.message}")
        } as? Map<*, *> ?: throw FrameException("ramka nie jest mapą")
        return when (m["k"]) {
            "hello" -> Frame.Hello(
                proto = Codec.safeInt(m["proto"])?.toInt() ?: 0,
                flags = Codec.safeInt(m["flags"])?.toInt() ?: 0,
                bag = Codec.safeInt(m["bag"])?.toInt() ?: 0,
                // sprawdzamy każdy element: od sąsiada mogą przyjść dowolne bajty
                snaps = (m["snaps"] as? List<*>).orEmpty().mapNotNull { it ->
                    val p = it as? List<*> ?: return@mapNotNull null
                    val n = (p.getOrNull(0) as? ByteArray)?.takeIf { it.size == 8 } ?: return@mapNotNull null
                    val g = Codec.safeInt(p.getOrNull(1)) ?: return@mapNotNull null
                    n.toHex() to g
                },
            )
            "have" -> Frame.Have(ids(m, "have"))
            "want" -> Frame.Want(ids(m, "want"))
            "events" -> {
                val items = m["items"] as? List<*> ?: throw FrameException("events: brak items")
                Frame.Events(items.mapNotNull { it ->
                    val p = it as? List<*> ?: return@mapNotNull null
                    val raw = p.getOrNull(0) as? ByteArray ?: return@mapNotNull null
                    val hops = Codec.safeInt(p.getOrNull(1))?.takeIf { it in 0..Int.MAX_VALUE }?.toInt() ?: 0
                    raw to hops
                })
            }
            "snap" -> Frame.Snap(m["raw"] as? ByteArray ?: throw FrameException("snap: raw nie jest bstr"))
            "bye" -> Frame.Bye
            else -> throw FrameException("nieznany rodzaj ramki: ${m["k"]}")
        }
    }

    /** Dzieli zdarzenia na ramki `events` ≤ 30 KB (pojedyncze zdarzenie ma ≤ 1 KB); `size` = bajty `raw`. */
    fun <T> chunk(items: List<T>, max: Int = MAX_EVENTS_FRAME, size: (T) -> Int): List<List<T>> {
        val out = ArrayList<List<T>>()
        var cur = ArrayList<T>()
        var total = 16
        for (it in items) {
            val s = size(it) + 8
            if (cur.isNotEmpty() && total + s > max) {
                out.add(cur); cur = ArrayList(); total = 16
            }
            cur.add(it); total += s
        }
        if (cur.isNotEmpty()) out.add(cur)
        return out
    }
}
