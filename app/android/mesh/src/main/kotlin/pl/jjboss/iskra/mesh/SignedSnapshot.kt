// Podpisana migawka (MODEL_DANYCH.md, pkt 5; odpowiednik core/src/signed-snapshot.ts).
//   SignedSnapshot = CBOR [ body: bstr, sig: bstr(64) ]
//   body = { node: bstr32, gen: uint, view, points, incidents, sos?, acked? },  sig = Ed25519(kluczWęzła, SHA-256(body))
// Telefon tylko sprawdza i niesie dalej `raw` bez ponownego kodowania. Treść liczy węzeł.
package pl.jjboss.iskra.mesh

class SnapshotInfo(
    val node: String, // hex 64
    val gen: Long,
    val view: String,
    val points: List<Any?>,
    val incidents: List<Any?>,
    val acked: List<String>, // krótkie id (hex 16)
    val id: String, // hex SHA-256(body)
    val raw: ByteArray,
) {
    val node8: String get() = node.substring(0, 16)
}

sealed class SnapshotResult {
    class Ok(val snapshot: SnapshotInfo) : SnapshotResult()
    /** Powody jak w TS: too_large, malformed, bad_signature, untrusted_node, future_gen, stale. */
    class Rejected(val reason: String, val detail: String? = null) : SnapshotResult()

    val code: String get() = when (this) {
        is Ok -> "ok"
        is Rejected -> reason
    }
}

object SignedSnapshot {
    /** Mieści się w jednej ramce Nearby. */
    const val MAX = 24 * 1024
    const val MAX_ACKED = 500

    fun decode(raw: ByteArray): Triple<SnapshotInfo, ByteArray, ByteArray> {
        val outer = try {
            Cbor.decode(raw)
        } catch (e: CborException) {
            throw DecodeException("migawka nie jest CBOR: ${e.message}")
        }
        if (outer !is List<*> || outer.size != 2) throw DecodeException("migawka nie jest parą [body, sig(64)]")
        val body = outer[0] as? ByteArray ?: throw DecodeException("body migawki nie jest bstr")
        val sig = (outer[1] as? ByteArray)?.takeIf { it.size == 64 } ?: throw DecodeException("sig migawki nie jest bstr(64)")
        val m = try {
            Cbor.decode(body)
        } catch (e: CborException) {
            throw DecodeException("body migawki nie jest CBOR: ${e.message}")
        } as? Map<*, *> ?: throw DecodeException("body migawki nie jest mapą")
        val node = (m["node"] as? ByteArray)?.takeIf { it.size == 32 } ?: throw DecodeException("brak node")
        val gen = Codec.safeInt(m["gen"]) ?: throw DecodeException("brak gen")
        val view = (m["view"] as? String)?.takeIf { it == "resident" || it == "staff" } ?: throw DecodeException("zły view")
        val points = m["points"] as? List<*> ?: throw DecodeException("brak points/incidents")
        val incidents = m["incidents"] as? List<*> ?: throw DecodeException("brak points/incidents")
        val acked = when (val a = m["acked"]) {
            null -> if (m.containsKey("acked")) throw DecodeException("złe acked") else emptyList()
            is List<*> -> a.map { (it as? ByteArray)?.takeIf { b -> b.size == 8 }?.toHex() ?: throw DecodeException("złe acked") }
            else -> throw DecodeException("złe acked")
        }
        val info = SnapshotInfo(node.toHex(), gen, view, points, incidents, acked, Crypto.sha256(body).toHex(), raw)
        return Triple(info, body, sig)
    }

    /**
     * Rozmiar, koperta, zaufany węzeł, podpis, `gen` najwyżej 5 min w przyszłości, a jeśli podano
     * `currentGen` (najnowsza znana migawka tego węzła), tylko nowsza.
     */
    fun verify(raw: ByteArray, trustedNodes: Set<String>, now: Long, currentGen: Long? = null): SnapshotResult {
        if (raw.size > MAX) return SnapshotResult.Rejected("too_large", "${raw.size} B")
        val (s, body, sig) = try {
            decode(raw)
        } catch (e: DecodeException) {
            return SnapshotResult.Rejected("malformed", e.message)
        }
        if (s.node !in trustedNodes) return SnapshotResult.Rejected("untrusted_node")
        if (!Crypto.verify(sig, Crypto.sha256(body), s.node.hexToBytes())) return SnapshotResult.Rejected("bad_signature")
        if (s.gen > now + Verify.MAX_FUTURE_MS) return SnapshotResult.Rejected("future_gen")
        if (currentGen != null && s.gen <= currentGen) return SnapshotResult.Rejected("stale")
        return SnapshotResult.Ok(s)
    }

    /** Podpis migawki (węzeł; na telefonie tylko testy i symulator). */
    fun sign(content: Map<String, Any?>, key: KeyPair, gen: Long): ByteArray {
        val body = Cbor.encode(LinkedHashMap(content).apply { put("node", key.publicKey); put("gen", gen) })
        return Cbor.encode(listOf(body, Crypto.sign(key.secretKey, Crypto.sha256(body))))
    }
}
