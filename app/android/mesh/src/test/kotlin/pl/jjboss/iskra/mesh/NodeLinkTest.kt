// W-17.1, W-17.4, W-17.5, W-01.5: NodeLink na atrapie węzła (klucz „node” z keys.json), prawdziwym HTTP
// (com.sun.net.httpserver) i prawdziwej migawce startowej z seed/. Węzeł w TS: server/src/node.ts.
package pl.jjboss.iskra.mesh

import com.sun.net.httpserver.HttpServer
import java.io.File
import java.io.IOException
import java.net.InetSocketAddress
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

class NodeLinkTest {
    private val keys = Vectors.keys
    private val nodeKey = keys.getValue("node")
    private val rogue = keys.getValue("rogue")
    private val me = keys.getValue("residentA")
    private val t0 = 1_765_004_440_000L
    private var now = t0
    private val opts = IngestOptions(trustedNodes = setOf(nodeKey.publicKeyHex), self = me.publicKeyHex)

    private val local = NodeAddress("http://192.168.137.1:5080", NodeSource.SETTINGS)
    private val mdns = NodeAddress("http://10.0.0.2:5080", NodeSource.MDNS, nodeKey.publicKeyHex)
    private val internet = NodeAddress("https://iskra.example", NodeSource.INTERNET)

    private fun ev(key: KeyPair, type: String, data: Map<String, Any?>, ts: Long = now) = Codec.createEvent(key, type, ts, data)
    private fun put(bag: Bag, e: Event, via: Via, hops: Int) = Ingest.accept(e.raw, via, hops, now, bag, opts)

    /**
     * Atrapa węzła jak server/src/node.ts: potwierdza niezaufane zdarzenia (ten sam NODE_ACK przy powtórce, W-17.4),
     * oddaje `out` i podpisaną migawkę. Zapisuje każdą prośbę.
     */
    private inner class FakeNode(val key: KeyPair = nodeKey) : NodeHttp {
        val requests = ArrayList<Pair<String, List<List<*>>>>()
        val ackFor = HashMap<String, ByteArray>() // id8 → raw NODE_ACK
        val out = ArrayList<ByteArray>()
        var gen = t0
        var snap = true
        var fail: IOException? = null

        override fun post(url: String, body: ByteArray, timeoutMs: Int): ByteArray {
            fail?.let { throw it }
            @Suppress("UNCHECKED_CAST")
            val events = ((Cbor.decode(body) as Map<String, Any?>)["events"] as List<List<*>>)
            requests += url to events
            val acks = LinkedHashMap<String, ByteArray>()
            val missing = ArrayList<String>()
            for (it in events) {
                val e = Codec.decodeWire(it[0] as ByteArray)
                if (e.author == key.publicKeyHex) continue
                ackFor[e.id8]?.let { a -> acks[a.toHex()] = a } ?: missing.add(e.id8)
            }
            for (chunk in missing.chunked(16)) {
                val a = Codec.createEvent(key, "NODE_ACK", now, mapOf("ids" to chunk.map { it.hexToBytes() })).raw
                chunk.forEach { ackFor[it] = a }
                acks[a.toHex()] = a
            }
            val res = linkedMapOf<String, Any?>(
                "node" to key.publicKey,
                "now" to now,
                "acks" to acks.values.toList(),
                "out" to out.toList(),
                "rejected" to emptyList<Any>(),
            )
            if (snap) res["snap"] = SignedSnapshot.sign(mapOf("view" to "resident", "points" to emptyList<Any>(), "incidents" to emptyList<Any>()), key, gen)
            return Cbor.encode(res)
        }
    }

    private fun link(bag: Bag, http: NodeHttp) = NodeLink(bag, opts, http, clock = { now })

    @Test
    fun `prośba - raw bez zmian, via tylko dla kanałów, bez zdarzeń węzła i wstrzymanych`() {
        val bag = MemoryBag()
        val own = ev(me, "HAZARD", mapOf("category" to "fire"))
        val held = ev(me, "SOS", mapOf("battery" to 50), ts = now + 1)
        val foreign = ev(keys.getValue("residentB"), "SOS", mapOf("battery" to 20))
        val assign = ev(nodeKey, "ASSIGN", mapOf("ref" to ByteArray(32), "team" to ByteArray(8)))
        put(bag, own, Via.SELF, 0)
        Ingest.accept(held.raw, Via.SELF, 0, now, bag.withHold(now + 5_000), opts)
        put(bag, foreign, Via.MESH, 3)
        put(bag, assign, Via.NODE, 0)

        val node = FakeNode()
        val r = link(bag, node).syncOnce(local)
        val (url, events) = node.requests.single()
        assertEquals("http://192.168.137.1:5080/api/sync", url)
        assertEquals(2, r.sent)
        // SOS przed HAZARD (prioritize), własne bez `via`, cudze z `via` i przeskokami
        assertEquals(foreign.raw.toHex(), (events[0][0] as ByteArray).toHex())
        assertEquals(listOf(3L, "mesh"), events[0].drop(1))
        assertEquals(own.raw.toHex(), (events[1][0] as ByteArray).toHex())
        assertEquals(listOf(0L), events[1].drop(1))
    }

    @Test
    fun `sync - NODE_ACK czyści torbę, ASSIGN z out w torbie, migawka przyjęta (W-17_1)`() {
        val bag = MemoryBag()
        val own = ev(me, "SOS", mapOf("battery" to 50))
        val foreign = ev(keys.getValue("residentB"), "HAZARD", mapOf("category" to "flood"))
        put(bag, own, Via.SELF, 0)
        put(bag, foreign, Via.MESH, 1)
        val node = FakeNode()
        val assign = ev(nodeKey, "ASSIGN", mapOf("ref" to Codec.idOf(Codec.splitWire(own.raw).first), "team" to ByteArray(8)))
        node.out += assign.raw

        val l = link(bag, node)
        val r = l.syncOnce(local)
        assertEquals(1, r.acks)
        assertEquals(1, r.out)
        assertEquals(2, r.accepted) // NODE_ACK + ASSIGN
        assertTrue(r.snap)
        assertEquals(nodeKey.publicKeyHex, r.node)

        assertNotNull("własne potwierdzone", bag.get(own.id)!!.deliveredAt)
        assertNull("cudze potwierdzone usunięte", bag.get(foreign.id))
        assertTrue("nagrobek cudzego", bag.hasTombstone(foreign.id8))
        assertNotNull("ASSIGN niesiemy dalej meshem", bag.get(assign.id))
        assertEquals(0, bag.carrying().first)
        assertEquals(1, bag.snapshots().size)
        assertTrue(l.hasNode())
        assertNull(l.lastError)
    }

    @Test
    fun `ponowny sync - ten sam NODE_ACK, nic nowego w torbie, zdarzeń węzła nie odsyłamy (W-17_4)`() {
        val bag = MemoryBag()
        val own = ev(me, "SOS", mapOf("battery" to 50))
        put(bag, own, Via.SELF, 0)
        val node = FakeNode()
        val l = link(bag, node)
        l.syncOnce(local)
        now += 10_000
        val r = l.syncOnce(local)
        // własne potwierdzone zostaje w torbie (dla UI) i wraca do węzła, który oddaje ten sam NODE_ACK
        assertEquals(1, r.acks)
        assertEquals(0, r.accepted)
        assertFalse("migawka tej samej gen nie jest nowa", r.snap)
        val sentTypes = node.requests.flatMap { (_, ev) -> ev.map { Codec.decodeWire(it[0] as ByteArray).type } }
        assertFalse(sentTypes.contains("NODE_ACK"))
        assertEquals(1, bag.all().count { it.type == "NODE_ACK" })
    }

    @Test
    fun `obcy węzeł - nic nie przyjmujemy, telefon nie ma węzła`() {
        val bag = MemoryBag()
        put(bag, ev(me, "SOS", mapOf("battery" to 50)), Via.SELF, 0)
        val node = FakeNode(rogue).apply { out += Codec.createEvent(rogue, "ASSIGN", now, mapOf("ref" to ByteArray(32), "team" to ByteArray(8))).raw }
        val l = link(bag, node)
        assertNull(l.tick(listOf(local)))
        assertTrue(l.lastError!!.contains("zaufanych"))
        assertFalse(l.hasNode())
        assertEquals(1, bag.all().size)
        assertNull(bag.all().single().deliveredAt)
        assertEquals(NodeLink.RETRY_INTERVAL_MS, l.nextDelayMs())
    }

    @Test
    fun `fałszywy NODE_ACK w odpowiedzi zaufanego węzła odrzuca Ingest`() {
        val bag = MemoryBag()
        val own = ev(me, "SOS", mapOf("battery" to 50))
        put(bag, own, Via.SELF, 0)
        val forged = Codec.createEvent(rogue, "NODE_ACK", now, mapOf("ids" to listOf(own.id8.hexToBytes()))).raw
        val http = NodeHttp { _, _, _ ->
            Cbor.encode(mapOf("node" to nodeKey.publicKey, "acks" to listOf(forged), "out" to emptyList<Any>(), "rejected" to emptyList<Any>()))
        }
        val r = link(bag, http).syncOnce(local)
        assertEquals(0, r.accepted)
        assertNull(bag.get(own.id)!!.deliveredAt)
    }

    @Test
    fun `kolejność adresów - mDNS, ustawienia, internet, ostatni działający najpierw, obcy mDNS pominięty (W-17_5)`() {
        val bag = MemoryBag()
        val rogueMdns = NodeAddress("http://10.0.0.66:5080", NodeSource.MDNS, rogue.publicKeyHex)
        val l = link(bag, FakeNode())
        assertEquals(listOf(mdns, local, internet), l.order(listOf(internet, local, rogueMdns, mdns, local)))

        val tried = ArrayList<String>()
        val node = FakeNode()
        val http = NodeHttp { url, body, t ->
            tried += url
            if (url.startsWith(mdns.baseUrl)) throw IOException("brak trasy") else node.post(url, body, t)
        }
        val l2 = link(bag, http)
        val r = l2.tick(listOf(internet, local, rogueMdns, mdns))!!
        assertEquals(local, r.address)
        assertEquals(listOf(mdns.syncUrl, local.syncUrl), tried)
        assertEquals(NodeLink.LOCAL_INTERVAL_MS, l2.nextDelayMs())

        tried.clear()
        l2.tick(listOf(internet, local, mdns))
        assertEquals("najpierw adres, który działał", listOf(local.syncUrl), tried)
    }

    @Test
    fun `brak węzła - błąd do diagnostyki, ponowna próba za 30 s`() {
        val l = link(MemoryBag(), NodeHttp { _, _, _ -> throw NodeHttpException(503, "węzeł odpowiedział 503") })
        assertNull(l.tick(listOf(local)))
        assertTrue(l.lastError!!.contains("503"))
        assertFalse(l.hasNode())
        assertEquals(NodeLink.RETRY_INTERVAL_MS, l.nextDelayMs())
        assertNull(l.tick(emptyList()))
        assertEquals("nie znam adresu węzła", l.lastError)
    }

    @Test
    fun `rytm przez internet - 30 s z niepotwierdzonymi, 5 min bez`() {
        val bag = MemoryBag()
        val node = FakeNode()
        val l = link(bag, node)
        l.syncOnce(internet)
        assertEquals(NodeLink.INTERNET_IDLE_INTERVAL_MS, l.nextDelayMs())
        node.fail = null
        put(bag, ev(me, "HAZARD", mapOf("category" to "fire")), Via.SELF, 0)
        assertEquals(NodeLink.INTERNET_BUSY_INTERVAL_MS, l.nextDelayMs())
        now += NodeLink.HAS_NODE_MS + 1
        assertFalse("stary sync to już nie „ma węzeł”", l.hasNode())
    }

    @Test
    fun `prośba nie większa niż 256 KB, najpierw najważniejsze`() {
        val bag = MemoryBag(maxEvents = 10_000, maxBytes = 10_000_000)
        val pad = "x".repeat(700) // Wire ~850 B (limit 1024 B), 400 × ~850 B > 256 KB
        val authors = listOf("residentA", "residentB", "residentC", "residentD").map { keys.getValue(it) }
        // 4 autorów × 60/h to za mało na 256 KB: bez limitów autora
        val o = IngestOptions(trustedNodes = opts.trustedNodes, limits = null)
        repeat(400) { i -> Ingest.accept(Codec.createEvent(authors[i % 4], "HAZARD", now + i, mapOf("category" to "fire", "note" to pad)).raw, Via.MESH, 1, now, bag, o) }
        val sos = Codec.createEvent(authors[0], "SOS", now + 999, mapOf("battery" to 5))
        Ingest.accept(sos.raw, Via.MESH, 1, now, bag, o)
        val (body, sent) = NodeProtocol.request(bag.forNode(now))
        assertTrue(body.size <= NodeProtocol.MAX_REQUEST)
        assertTrue(sent in 200 until 401)
        @Suppress("UNCHECKED_CAST")
        val first = ((Cbor.decode(body) as Map<String, Any?>)["events"] as List<List<*>>)[0][0] as ByteArray
        assertEquals("SOS idzie pierwsze", sos.id, Codec.decodeWire(first).id)
    }

    @Test
    fun `odpowiedź - śmieci w polach pomijane, zły kształt to wyjątek`() {
        val r = NodeProtocol.parseResponse(
            Cbor.encode(mapOf("node" to "AB".repeat(32), "acks" to listOf(1L, byteArrayOf(1)), "out" to "x", "rejected" to listOf(listOf(2L, "bad_signature"), "?"))),
        )
        assertEquals("ab".repeat(32), r.node)
        assertEquals(1, r.acks.size)
        assertEquals(0, r.out.size)
        assertEquals(listOf(2 to "bad_signature"), r.rejected)
        assertNull(r.snap)
        for (bad in listOf(byteArrayOf(0xff.toByte()), Cbor.encode(listOf(1L))))
            try {
                NodeProtocol.parseResponse(bad)
                throw AssertionError("powinno rzucić")
            } catch (_: DecodeException) {
            }
    }

    @Test
    fun `mDNS - TXT węzła z server_src_mdns_ts`() {
        val txt = mapOf("v" to "1".toByteArray(), "node" to nodeKey.publicKeyHex.uppercase().toByteArray(), "path" to "/api/sync".toByteArray())
        assertEquals(NodeAddress("http://192.168.1.10:5080", NodeSource.MDNS, nodeKey.publicKeyHex), NodeAddress.fromMdns("/192.168.1.10", 5080, txt))
        assertEquals("http://[fe80::1]:5080/api/sync", NodeAddress.fromMdns("fe80::1", 5080, txt)!!.syncUrl)
        assertNull("inna wersja protokołu", NodeAddress.fromMdns("10.0.0.2", 5080, txt + ("v" to "2".toByteArray())))
        assertNull("inna ścieżka", NodeAddress.fromMdns("10.0.0.2", 5080, txt + ("path" to "/x".toByteArray())))
        assertNull(NodeAddress.fromMdns("10.0.0.2", 0, txt))
        assertNull("zły klucz → bez node", NodeAddress.fromMdns("10.0.0.2", 5080, mapOf("node" to "xyz".toByteArray()))!!.node)
    }

    @Test
    fun `prawdziwe HTTP - UrlConnectionNodeHttp z CBOR i kodem błędu`() {
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        val node = FakeNode()
        server.createContext("/api/sync") { x ->
            val req = x.requestBody.readBytes()
            val ok = x.requestHeaders.getFirst("Content-Type") == "application/cbor"
            val res = if (ok) node.post("", req, 0) else "zły typ".toByteArray()
            x.sendResponseHeaders(if (ok) 200 else 400, res.size.toLong())
            x.responseBody.use { it.write(res) }
        }
        server.createContext("/zle/api/sync") { x ->
            x.sendResponseHeaders(500, -1)
            x.close()
        }
        server.start()
        try {
            val base = "http://127.0.0.1:${server.address.port}"
            val bag = MemoryBag()
            val own = ev(me, "SOS", mapOf("battery" to 50))
            put(bag, own, Via.SELF, 0)
            val l = NodeLink(bag, opts, UrlConnectionNodeHttp(), clock = { now })
            val r = l.tick(listOf(NodeAddress("$base/zle", NodeSource.MDNS, nodeKey.publicKeyHex), NodeAddress(base, NodeSource.SETTINGS)))!!
            assertEquals(base, r.address.baseUrl)
            assertNotNull(bag.get(own.id)!!.deliveredAt)
            try {
                UrlConnectionNodeHttp().post("$base/zle/api/sync", byteArrayOf(), 2_000)
                throw AssertionError("powinno rzucić")
            } catch (e: NodeHttpException) {
                assertEquals(500, e.status)
            }
        } finally {
            server.stop(0)
        }
    }

    // ---- W-01.5: migawka startowa z seed/ ----

    private val seedDir = File(System.getProperty("iskra.seed") ?: "../../../seed")

    private fun trustedFromNodesJson(): Set<String> {
        val nodes = JSONObject(File(seedDir, "nodes.json").readText()).getJSONArray("nodes")
        return (0 until nodes.length()).map { nodes.getJSONObject(it).getString("publicKey") }.toSet()
    }

    @Test
    fun `seed-snapshot_cbor - podpis węzła z nodes_json, wszystkie punkty z seed_json, przyjęta na świeżej torbie (W-01_5)`() {
        val raw = File(seedDir, "seed-snapshot.cbor").readBytes()
        val bag = MemoryBag()
        val r = SeedSnapshot.install(bag, raw, trustedFromNodesJson(), System.currentTimeMillis())
        assertTrue("migawka startowa: ${r.code}", r is SnapshotResult.Ok)
        val s = (r as SnapshotResult.Ok).snapshot
        assertEquals("resident", s.view)
        val seedPoints = JSONObject(File(seedDir, "seed.json").readText()).getJSONArray("points").length()
        assertEquals(seedPoints, s.points.size)
        assertEquals("ponowna instalacja to „stale”, nie błąd", "stale", SeedSnapshot.install(bag, raw, trustedFromNodesJson(), System.currentTimeMillis()).code)
        assertEquals(1, bag.snapshots().size)
    }

    @Test
    fun `seed-snapshot_cbor - nowsza migawka z węzła wygrywa, starsza ze startu jej nie zastępuje`() {
        val bag = MemoryBag()
        val fresh = SignedSnapshot.sign(mapOf("view" to "resident", "points" to emptyList<Any>(), "incidents" to emptyList<Any>()), nodeKey, t0)
        val trusted = setOf(nodeKey.publicKeyHex)
        assertTrue(bag.acceptSnapshot(fresh, trusted, t0) is SnapshotResult.Ok)
        val older = SignedSnapshot.sign(mapOf("view" to "resident", "points" to listOf(1L), "incidents" to emptyList<Any>()), nodeKey, t0 - 1)
        assertEquals("stale", SeedSnapshot.install(bag, older, trusted, t0).code)
        assertEquals(t0, bag.snapshots().single().gen)
    }

    // ---- na żywo z prawdziwym węzłem (npm run dev -w server); pomijane bez ISKRA_NODE_URL ----

    @Test
    fun `prawdziwy węzeł z ISKRA_NODE_URL`() {
        val url = System.getenv("ISKRA_NODE_URL")
        assumeTrue("ustaw ISKRA_NODE_URL=http://127.0.0.1:5080", !url.isNullOrBlank())
        val bag = MemoryBag()
        val t = System.currentTimeMillis()
        val o = IngestOptions(trustedNodes = trustedFromNodesJson(), self = me.publicKeyHex)
        val own = Codec.createEvent(me, "HAZARD", t, mapOf("category" to "fire", "noLocation" to true))
        Ingest.accept(own.raw, Via.SELF, 0, t, bag, o)
        val l = NodeLink(bag, o, UrlConnectionNodeHttp())
        val r = l.tick(listOf(NodeAddress(url!!, NodeSource.SETTINGS)))
        assertNotNull("sync: ${l.lastError}", r)
        assertNotNull("NODE_ACK od prawdziwego węzła", bag.get(own.id)!!.deliveredAt)
        assertTrue("migawka resident od węzła", r!!.snap)
    }
}
