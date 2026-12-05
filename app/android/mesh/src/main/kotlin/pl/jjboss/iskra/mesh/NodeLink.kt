// NodeLink: wymiana torby z węzłem (DALEKI_ZASIEG.md, pkt 1; W-17.1, W-17.4, W-17.5; odpowiednik
// app/src/mesh/sync.ts z iteracji DEMO). Czysta logika bez API Androida:
//
//   adresy (mDNS → ustawienia/QR → internet) → POST /api/sync w CBOR → NODE_ACK i `out` przez Ingest
//   → migawka przez Bag.acceptSnapshot → rytm kolejnych prób
//
// HTTP podaje [NodeHttp] (na telefonie [UrlConnectionNodeHttp]), adresy z mDNS: `NodeDiscovery` w :app
// (NsdManager, `_iskra._tcp`). Wywołania idą z jednego wątku MeshService, tak jak sesje plotki: torba nie
// jest bezpieczna dla wielu wątków. Kontrakt z węzłem: server/src/http.ts, server/README.md.
package pl.jjboss.iskra.mesh

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

/** Skąd telefon zna adres węzła. `local` = sieć schronu: sync co 10 s. */
enum class NodeSource(val local: Boolean) {
    /** Usługa `_iskra._tcp` w sieci lokalnej. */
    MDNS(true),

    /** Adres wpisany w ustawieniach albo z kodu QR na plakacie w schronie (np. `http://10.0.0.2:5080`). */
    SETTINGS(true),

    /** Adres węzła w internecie z konfiguracji aplikacji (HTTPS). */
    INTERNET(false),
}

/** Adres węzła. `node` = klucz publiczny (hex 64) z TXT mDNS, jeśli znany. */
data class NodeAddress(val baseUrl: String, val source: NodeSource, val node: String? = null) {
    val syncUrl: String get() = baseUrl.trimEnd('/') + "/api/sync"

    companion object {
        const val MDNS_TYPE = "_iskra._tcp"
        const val PROTOCOL_VERSION = "1"

        /**
         * Usługa z mDNS po `resolve` (server/src/mdns.ts): host, port, TXT `v=1`, `node=<hex 64>`, `path=/api/sync`.
         * `null`, gdy to nie jest węzeł ISKRY w zgodnej wersji.
         */
        fun fromMdns(host: String, port: Int, txt: Map<String, ByteArray?>): NodeAddress? {
            if (host.isBlank() || port !in 1..65535) return null
            val t = txt.mapKeys { it.key.lowercase() }.mapValues { (_, v) -> v?.toString(Charsets.UTF_8) }
            val v = t["v"]
            if (v != null && v != PROTOCOL_VERSION) return null
            val path = t["path"]
            if (path != null && path != "/api/sync") return null
            val node = t["node"]?.lowercase()?.takeIf { HEX64.matches(it) }
            val h = host.trim().removePrefix("/") // NsdServiceInfo.host.toString() daje „/192.168.1.10”
            val hostPart = if (':' in h && !h.startsWith("[")) "[$h]" else h
            return NodeAddress("http://$hostPart:$port", NodeSource.MDNS, node)
        }

        private val HEX64 = Regex("^[0-9a-f]{64}$")
    }
}

/** Węzeł odpowiedział kodem innym niż 2xx. */
class NodeHttpException(val status: Int, message: String) : IOException(message)

/** Jedno żądanie POST z treścią CBOR. Rzuca [IOException], gdy węzła nie ma albo odpowiedział błędem. */
fun interface NodeHttp {
    @Throws(IOException::class)
    fun post(url: String, body: ByteArray, timeoutMs: Int): ByteArray
}

/** Zwykłe `HttpURLConnection` (Android i JVM). W sieci lokalnej HTTP bez TLS (`network_security_config`, W-K7). */
class UrlConnectionNodeHttp(private val maxResponse: Int = NodeProtocol.MAX_RESPONSE) : NodeHttp {
    override fun post(url: String, body: ByteArray, timeoutMs: Int): ByteArray {
        val c = URI(url).toURL().openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.connectTimeout = timeoutMs
            c.readTimeout = timeoutMs
            c.doOutput = true
            c.useCaches = false
            c.instanceFollowRedirects = false
            c.setRequestProperty("Content-Type", "application/cbor")
            c.setFixedLengthStreamingMode(body.size)
            c.outputStream.use { it.write(body) }
            val status = c.responseCode
            if (status !in 200..299) throw NodeHttpException(status, "węzeł odpowiedział $status")
            return c.inputStream.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(8192)
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    if (out.size() + n > maxResponse) throw IOException("odpowiedź węzła większa niż $maxResponse B")
                    out.write(buf, 0, n)
                }
                out.toByteArray()
            }
        } finally {
            c.disconnect()
        }
    }
}

/** Odpowiedź `POST /api/sync`: `{node, now, acks, out, rejected, snap?}`. */
class NodeResponse(
    val node: String?, // hex 64
    val now: Long?,
    val acks: List<ByteArray>,
    val out: List<ByteArray>,
    val rejected: List<Pair<Int, String>>,
    val snap: ByteArray?,
)

/** Format na łączu telefon ↔ węzeł (server/src/http.ts, `parseSyncRequest`). */
object NodeProtocol {
    /** Prośba najwyżej tyle (DALEKI_ZASIEG.md, pkt 1); reszta torby idzie przy następnej próbie. */
    const val MAX_REQUEST = 256 * 1024
    const val MAX_RESPONSE = 2 * 1024 * 1024

    /** Narzut mapy `{events: [...]}` z zapasem. */
    private const val ENVELOPE = 32

    /** `via` wysyłamy tylko dla kanałów, które węzeł zapisuje (jak sync.ts); własne i od węzła bez `via`. */
    private val VIA_FOR_NODE = setOf(Via.MESH, Via.LORA, Via.SMS, Via.BEACON)

    /**
     * `{events: [[raw, hops, via?], …]}` z wpisów w kolejności priorytetu, do [maxBytes].
     * Zwraca bajty prośby i liczbę wysłanych wpisów. `raw` idzie bez ponownego kodowania.
     */
    fun request(entries: List<BagEntry>, maxBytes: Int = MAX_REQUEST): Pair<ByteArray, Int> {
        val items = ArrayList<List<Any>>()
        var size = ENVELOPE
        for (e in entries) {
            val item: List<Any> = if (e.via in VIA_FOR_NODE) listOf(e.raw, e.hops.toLong(), e.via.code) else listOf(e.raw, e.hops.toLong())
            val n = Cbor.encode(item).size
            if (size + n > maxBytes) break
            size += n
            items += item
        }
        return Cbor.encode(mapOf("events" to items)) to items.size
    }

    /** Sprawdza każde pole: odpowiedź to cudze bajty. Śmieci w listach pomijamy, zły kształt całości → wyjątek. */
    fun parseResponse(bytes: ByteArray): NodeResponse {
        val m = try {
            Cbor.decode(bytes)
        } catch (e: CborException) {
            throw DecodeException("odpowiedź węzła nie jest CBOR: ${e.message}")
        } as? Map<*, *> ?: throw DecodeException("odpowiedź węzła nie jest mapą")
        fun blobs(k: String) = (m[k] as? List<*>).orEmpty().filterIsInstance<ByteArray>()
        val node = when (val n = m["node"]) {
            is ByteArray -> n.takeIf { it.size == 32 }?.toHex()
            is String -> n.lowercase().takeIf { it.length == 64 }
            else -> null
        }
        val rejected = (m["rejected"] as? List<*>).orEmpty().mapNotNull { r ->
            val p = r as? List<*> ?: return@mapNotNull null
            val i = Codec.safeInt(p.getOrNull(0))?.toInt() ?: return@mapNotNull null
            i to (p.getOrNull(1) as? String ?: "?")
        }
        return NodeResponse(node, Codec.safeInt(m["now"]), blobs("acks"), blobs("out"), rejected, m["snap"] as? ByteArray)
    }
}

/** Wynik jednej udanej wymiany. */
class NodeSyncReport(
    val at: Long,
    val address: NodeAddress,
    val node: String?,
    /** Ile wpisów torby poszło do węzła (≤ [NodeProtocol.MAX_REQUEST]). */
    val sent: Int,
    val acks: Int,
    val out: Int,
    /** Nowe zdarzenia z odpowiedzi przyjęte do torby (NODE_ACK, ASSIGN, CLOSE węzła). */
    val accepted: Int,
    /** Przyjęta nowa migawka węzła. */
    val snap: Boolean,
    /** Odrzucenia węzła: indeks w prośbie i powód (W-30.1). */
    val rejected: List<Pair<Int, String>>,
)

class NodeLink(
    private val bag: Bag,
    private val ingest: IngestOptions,
    private val http: NodeHttp,
    private val clock: () -> Long = System::currentTimeMillis,
    private val timeoutMs: Int = 4_000,
) {
    companion object {
        /** W sieci węzła co 10 s, żeby `ASSIGN` szybko trafiał do meshu (W-17.1). */
        const val LOCAL_INTERVAL_MS = 10_000L

        /** Przez internet, gdy niesiemy niepotwierdzone zdarzenia. */
        const val INTERNET_BUSY_INTERVAL_MS = 30_000L

        /** Przez internet tylko po świeżą migawkę i nowe `ASSIGN`. */
        const val INTERNET_IDLE_INTERVAL_MS = 5 * 60_000L

        /** Węzła nie ma: kolejna próba. Zmiana sieci i nowy wpis z mDNS wołają [tick] od razu. */
        const val RETRY_INTERVAL_MS = 30_000L

        /** Tyle po udanym syncu telefon uchodzi za „ma węzeł” (bit2 `endpointInfo`, pasek „Sztab: X temu”). */
        const val HAS_NODE_MS = 60_000L
    }

    /** Ostatni udany sync. */
    var lastOk: NodeSyncReport? = null
        private set

    /** Ostatni błąd (po polsku, do ekranu diagnostycznego); `null` po udanym syncu. */
    var lastError: String? = null
        private set

    /** Adres, który ostatnio odpowiedział: próbujemy go najpierw. */
    var current: NodeAddress? = null
        private set

    private var lastAttemptOk = false

    /**
     * Kolejność prób: adres, który ostatnio działał, potem mDNS → ustawienia → internet. Bez powtórzeń.
     * mDNS z kluczem spoza `seed/nodes.json` pomijamy: nie oddajemy torby (pozycje SOS) obcemu węzłowi.
     */
    fun order(candidates: List<NodeAddress>): List<NodeAddress> {
        val ok = candidates.filter { it.source != NodeSource.MDNS || it.node == null || it.node in ingest.trustedNodes }
        val sorted = ok.sortedBy { it.source.ordinal }
        val cur = current?.takeIf { c -> ok.any { it.syncUrl == c.syncUrl } }
        return (listOfNotNull(cur) + sorted).distinctBy { it.syncUrl }
    }

    /** Jedna próba: pierwszy adres, który odpowie. `null`, gdy żaden (powód w [lastError]). */
    fun tick(candidates: List<NodeAddress>): NodeSyncReport? {
        val list = order(candidates)
        if (list.isEmpty()) {
            lastAttemptOk = false
            lastError = "nie znam adresu węzła"
            return null
        }
        for (a in list) {
            try {
                return syncOnce(a)
            } catch (e: IOException) {
                lastError = "${a.baseUrl}: ${e.message ?: e.javaClass.simpleName}"
            } catch (e: DecodeException) {
                lastError = "${a.baseUrl}: ${e.message}"
            } catch (e: UntrustedNodeException) {
                lastError = "${a.baseUrl}: ${e.message}"
            }
        }
        lastAttemptOk = false
        return null
    }

    /**
     * Jedna wymiana z danym adresem. Rzuca [IOException] (brak węzła, kod HTTP), [DecodeException] (zła odpowiedź)
     * albo [UntrustedNodeException] (odpowiedział węzeł spoza listy zaufanych: nic z odpowiedzi nie przyjmujemy).
     */
    fun syncOnce(address: NodeAddress): NodeSyncReport {
        val (body, sent) = prepare()
        return handle(address, http.post(address.syncUrl, body, timeoutMs), sent)
    }

    /**
     * Prośba do węzła z torby (wątek torby). Na telefonie HTTP idzie potem na osobnym wątku, żeby nie
     * wstrzymywać plotki, a odpowiedź wraca do [handle] znów na wątek torby. Zwraca bajty i liczbę wpisów.
     */
    fun prepare(): Pair<ByteArray, Int> = NodeProtocol.request(bag.forNode(clock()))

    /** Odpowiedź węzła z adresu `address` (wątek torby). */
    fun handle(address: NodeAddress, response: ByteArray, sent: Int): NodeSyncReport {
        val res = NodeProtocol.parseResponse(response)
        if (res.node != null && res.node !in ingest.trustedNodes)
            throw UntrustedNodeException("węzeł ${res.node.take(16)} nie jest na liście zaufanych")

        val at = clock()
        var accepted = 0
        // NODE_ACK najpierw (czyści torbę), potem `out`. Ten sam Ingest co z meshu: podpis i zaufanie sprawdza on.
        for (raw in res.acks + res.out) {
            if (Ingest.accept(raw, Via.NODE, 0, at, bag, ingest) is IngestResult.Accepted) accepted++
        }
        val snap = res.snap?.let { bag.acceptSnapshot(it, ingest.trustedNodes, at) is SnapshotResult.Ok } ?: false

        val report = NodeSyncReport(at, address, res.node, sent, res.acks.size, res.out.size, accepted, snap, res.rejected)
        lastOk = report
        lastError = null
        lastAttemptOk = true
        current = address
        return report
    }

    /** Żaden adres nie odpowiedział (wątek torby). */
    fun failed(error: String) {
        lastAttemptOk = false
        lastError = error
    }

    /** Ile czekać do następnej próby (DALEKI_ZASIEG.md, pkt 1). */
    fun nextDelayMs(): Long {
        val ok = lastOk
        if (!lastAttemptOk || ok == null) return RETRY_INTERVAL_MS
        if (ok.address.source.local) return LOCAL_INTERVAL_MS
        return if (bag.carrying().first > 0) INTERNET_BUSY_INTERVAL_MS else INTERNET_IDLE_INTERVAL_MS
    }

    /** Telefon ma teraz węzeł: dobry kurier dla sąsiadów (bit2 flag `endpointInfo`). */
    fun hasNode(now: Long = clock()): Boolean = lastAttemptOk && lastOk?.let { now - it.at <= HAS_NODE_MS } == true
}

class UntrustedNodeException(message: String) : Exception(message)

/** Pierwsza migawka wbudowana w APK (W-01.5): `seed/seed-snapshot.cbor`, podpis węzła demo. */
object SeedSnapshot {
    /** Przyjmuje migawkę startową, jeśli torba nie ma nowszej od tego węzła („stale” to nie błąd). */
    fun install(bag: Bag, raw: ByteArray, trustedNodes: Set<String>, now: Long): SnapshotResult =
        bag.acceptSnapshot(raw, trustedNodes.map { it.lowercase() }.toSet(), now)
}
