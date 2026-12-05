// `endpointInfo` w ogłoszeniu Nearby (PROTOKOL_MESH.md, pkt 2; W-J1.9), 10 B, widoczne przed połączeniem:
//   [0]    wersja protokołu = 1
//   [1]    flagi: bit0 niosę niepotwierdzone SOS, bit1 niosę niepotwierdzone zgłoszenia, bit2 mam węzeł
//   [2..5] skrót torby: SHA-256 posortowanych krótkich id do rozsyłania i par (węzeł, gen) migawek, 4 B
//   [6..9] losowy identyfikator sesji, nowy co godzinę (bez klucza autora: nie śledzimy osób)
package pl.jjboss.iskra.mesh

import java.security.SecureRandom

class EndpointInfo(val proto: Int, val flags: Int, val digest: ByteArray, val session: ByteArray) {
    init {
        require(digest.size == 4 && session.size == 4) { "skrót i sesja po 4 B" }
    }

    val digestHex: String get() = digest.toHex()
    val sessionHex: String get() = session.toHex()
    val carriesSos: Boolean get() = flags and FLAG_SOS != 0
    val carriesReports: Boolean get() = flags and FLAG_REPORTS != 0
    val hasNode: Boolean get() = flags and FLAG_NODE != 0

    fun encode(): ByteArray = byteArrayOf(proto.toByte(), flags.toByte()) + digest + session

    override fun toString() = "EndpointInfo(s=$sessionHex, bag=$digestHex, flags=$flags)"

    companion object {
        const val SIZE = 10
        const val PROTO = 1
        const val FLAG_SOS = 1
        const val FLAG_REPORTS = 2
        const val FLAG_NODE = 4

        /** `null`, gdy to nie ISKRA w zgodnej wersji (np. telefon z wersją DEMO, która ogłasza nazwę). */
        fun decode(b: ByteArray?): EndpointInfo? {
            if (b == null || b.size < SIZE || b[0].toInt() != PROTO) return null
            return EndpointInfo(PROTO, b[1].toInt() and 0xff, b.copyOfRange(2, 6), b.copyOfRange(6, 10))
        }

        /** Skrót torby: równe skróty = te same zdarzenia do rozsyłania i te same migawki → nie łączymy się. */
        fun digest(bag: Bag, now: Long): ByteArray {
            val ids = bag.forMesh(now).map { it.id8 }.sorted()
            val snaps = bag.snapshots().map { "${it.node8}:${it.gen}" }.sorted()
            val text = (ids + "|" + snaps).joinToString("\n")
            return Crypto.sha256(text.toByteArray(Charsets.UTF_8)).copyOf(4)
        }

        fun flags(bag: Bag, hasNode: Boolean): Int {
            val unacked = bag.all().filter { !it.trusted && it.deliveredAt == null }
            var f = 0
            if (unacked.any { it.type == "SOS" }) f = f or FLAG_SOS
            if (unacked.any { it.type != "SOS" }) f = f or FLAG_REPORTS
            if (hasNode) f = f or FLAG_NODE
            return f
        }
    }
}

/** Losowy identyfikator sesji, nowy co [rotateMs] (W-J1.9). */
class SessionId(private val random: SecureRandom = SecureRandom(), private val rotateMs: Long = 3_600_000L) {
    private var current: ByteArray? = null
    private var since = 0L

    fun at(now: Long): ByteArray {
        val c = current
        if (c != null && now - since < rotateMs) return c
        val n = ByteArray(4).also { random.nextBytes(it) }
        current = n
        since = now
        return n
    }
}
