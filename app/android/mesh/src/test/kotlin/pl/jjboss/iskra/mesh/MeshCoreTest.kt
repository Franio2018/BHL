// N-07, N-08, N-10, W-05.2, W-15.3, W-15.4: rdzenie MeshService połączone w pamięci przez kolejkę ramek
// (jak Nearby: wysyłka nie wraca od razu odpowiedzią). Łańcuch A → B → C → D → węzeł i z powrotem.
package pl.jjboss.iskra.mesh

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MeshCoreTest {
    private var now = 1_765_004_440_000L
    private val keys = Vectors.keys
    private val node = keys.getValue("node")
    private val trusted = setOf(node.publicKeyHex)

    /** Sieć w pamięci: ramki w kolejce, [run] dostarcza aż do ciszy. */
    private inner class Net {
        val queue = ArrayDeque<Triple<MeshCore, String, ByteArray>>()
        val links = HashSet<Pair<MeshCore, MeshCore>>()

        fun connect(a: MeshCore, b: MeshCore, an: String, bn: String) {
            links += a to b; links += b to a
            a.connected(bn, bn) { bytes -> if (a to b in links) queue.addLast(Triple(b, an, bytes)); a to b in links }
            b.connected(an, an) { bytes -> if (b to a in links) queue.addLast(Triple(a, bn, bytes)); b to a in links }
        }

        fun disconnect(a: MeshCore, b: MeshCore, an: String, bn: String) {
            links -= a to b; links -= b to a
            a.disconnected(bn); b.disconnected(an)
        }

        fun run() {
            var n = 0
            while (queue.isNotEmpty()) {
                val (to, from, bytes) = queue.removeFirst()
                to.frame(from, bytes)
                check(++n < 10_000) { "sieć się nie uspokaja" }
            }
        }
    }

    private class Events : MeshListener {
        val sos = ArrayList<Event>()
        val assigns = ArrayList<Pair<Event, BagEntry>>()
        var bagChanges = 0
        override fun onBagChanged() { bagChanges++ }
        override fun onNearbySos(event: Event) { sos += event }
        override fun onAssignForMe(assign: Event, report: BagEntry) { assigns += assign to report }
    }

    private fun core(key: String, events: Events = Events()) =
        MeshCore(PersistentBag(MemoryBagStore()), Signer.of(keys.getValue(key)), trusted, clock = { now }).also { it.listener = events }

    @Test
    fun `W-05_2 - SOS czeka 5 s na Cofnij, cofnięte nie wychodzi, potem plotka gorliwa`() {
        val net = Net()
        val bEvents = Events()
        val a = core("residentA")
        val b = core("residentB", bEvents)
        net.connect(a, b, "A", "B"); net.run()

        val undone = a.publish("SOS", mapOf("battery" to 30L))
        net.run()
        assertNull(b.bag.get(undone.id))
        assertTrue(a.cancel(undone.id))
        now += 6_000; a.tick(); net.run()
        assertNull("cofnięte nigdy nie wychodzi", b.bag.get(undone.id))

        val sos = a.publish("SOS", mapOf("battery" to 30L))
        val survey = a.publish("SURVEY", mapOf("ref" to sos.event.id.hexToBytes(), "injured" to true))
        assertEquals("dopisek czeka razem ze zgłoszeniem", sos.holdUntil, survey.holdUntil)
        now += 4_999; a.tick(); net.run()
        assertNull(b.bag.get(sos.id))
        now += 1; a.tick(); net.run()
        assertNotNull("po 5 s SOS jest u sąsiada bez nowej sesji", b.bag.get(sos.id))
        assertNotNull(b.bag.get(survey.id))
        assertEquals(1, b.bag.get(sos.id)!!.hops)
        assertEquals(listOf(sos.id), bEvents.sos.map { it.id })
        assertEquals("przekazano 1 telefonowi", 1, a.bag.forwardedCount(sos.id))
        assertFalse(a.cancel(sos.id))
    }

    @Test
    fun `zgłoszenie bez Cofnij idzie od razu, typów węzła nie wydajemy`() {
        val net = Net()
        val a = core("residentA")
        val b = core("residentB")
        net.connect(a, b, "A", "B"); net.run()
        val c = a.publish("CONFIRM", mapOf("ref" to ByteArray(32)))
        net.run()
        assertNotNull(b.bag.get(c.id))
        for (t in listOf("NODE_ACK", "ASSIGN", "POINT"))
            try {
                a.publish(t, emptyMap())
                throw AssertionError("$t nie powinno przejść")
            } catch (_: IllegalArgumentException) {
            }
    }

    @Test
    fun `T-CHAIN w pamięci - A do D, NODE_ACK i ASSIGN wracają do A, nagrobki u pośredników (N-10, W-15_3, W-15_4)`() {
        val net = Net()
        val aEvents = Events()
        val a = core("residentA", aEvents)
        val b = core("residentB")
        val c = core("residentC")
        val d = core("residentD")
        net.connect(a, b, "A", "B"); net.connect(b, c, "B", "C"); net.connect(c, d, "C", "D"); net.run()

        val sos = a.publish("SOS", mapOf("battery" to 12L))
        now += 5_000
        a.tick(); net.run()
        assertEquals(3, d.bag.get(sos.id)!!.hops)

        // D przy węźle: atrapa węzła potwierdza i przydziela ekipę
        var assign: Event? = null
        val http = NodeHttp { _, body, _ ->
            @Suppress("UNCHECKED_CAST")
            val evs = (Cbor.decode(body) as Map<String, Any?>)["events"] as List<List<*>>
            val ids = evs.map { Codec.decodeWire(it[0] as ByteArray).id8.hexToBytes() }
            val ack = Codec.createEvent(node, "NODE_ACK", now, mapOf("ids" to ids))
            assign = Codec.createEvent(node, "ASSIGN", now, mapOf("ref" to sos.event.id.hexToBytes(), "team" to ByteArray(8)))
            Cbor.encode(mapOf("node" to node.publicKey, "acks" to listOf(ack.raw), "out" to listOf(assign!!.raw), "rejected" to emptyList<Any>()))
        }
        val link = NodeLink(d.bag, d.opts, http, clock = { now })
        assertNotNull(d.syncNode(link, listOf(NodeAddress("http://10.0.0.2:5080", NodeSource.SETTINGS))))
        net.run()

        assertNotNull("✓ Sztab otrzymał na A", a.bag.get(sos.id)!!.deliveredAt)
        for (x in listOf(b, c, d)) {
            assertNull(x.bag.get(sos.id))
            assertTrue(x.bag.hasTombstone(sos.event.id8))
        }
        assertNotNull("ASSIGN dotarł do A", a.bag.get(assign!!.id))
        assertEquals(listOf(sos.id), aEvents.assigns.map { it.second.id })

        // T-ACK: SOS od kogoś, kto go jeszcze niesie, nie wraca do C
        val late = core("residentB")
        Ingest.accept(sos.event.raw, Via.MESH, 1, now, late.bag, late.opts)
        net.connect(late, c, "L", "C2"); net.run()
        assertNull(c.bag.get(sos.id))
    }

    @Test
    fun `fałszywe zdarzenia od sąsiada liczone jako odrzucone (T-FORGE)`() {
        val net = Net()
        val a = core("residentA")
        val b = core("residentB")
        net.connect(a, b, "A", "B"); net.run()
        val rogue = keys.getValue("rogue")
        val forged = Codec.createEvent(rogue, "NODE_ACK", now, mapOf("ids" to listOf(ByteArray(8))))
        val f = Frames.encode(Frame.Events(listOf(forged.raw to 0)))
        b.frame("A", f)
        assertEquals(1, b.counters.rejected)
        assertNull(b.bag.get(forged.id))
    }

    @Test
    fun `rozłączenie kończy sesję, nowa sesja wymienia zaległe`() {
        val net = Net()
        val a = core("residentA")
        val b = core("residentB")
        net.connect(a, b, "A", "B"); net.run()
        net.disconnect(a, b, "A", "B")
        assertEquals(0, a.peersNearby)
        val h = a.publish("CONFIRM", mapOf("ref" to ByteArray(32)))
        net.run()
        assertNull(b.bag.get(h.id))
        net.connect(a, b, "A", "B"); net.run()
        assertNotNull(b.bag.get(h.id))
        assertNotNull(a.lastPeerAt)
    }
}
