// W-J1.2 (Kotlin), W-J1.8, W-06.7, W-15.3, W-J1.6: sesje plotki na telefonach w pamięci, bez Nearby (W-K10).
package pl.jjboss.iskra.mesh

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import pl.jjboss.iskra.mesh.Vectors.objects

class GossipSessionTest {
    private val t0 = 1_765_004_440_000L
    private var clock = t0
    private val node = Vectors.keys.getValue("node")

    inner class Phone(val name: String) {
        val key = Crypto.keyPairFromSecret(Crypto.sha256(name.toByteArray()))
        val bag = MemoryBag()
        val opts = IngestOptions(trustedNodes = setOf(node.publicKeyHex), self = key.publicKeyHex)

        fun own(type: String = "HAZARD", data: Map<String, Any?> = mapOf("category" to "fire")): Event {
            val e = Codec.createEvent(key, type, ++clock, data)
            assertEquals("accepted", Ingest.accept(e.raw, Via.SELF, 0, clock, bag, opts).code)
            return e
        }
        fun ids() = bag.entries.keys.toSet()
    }

    /** Sieć w pamięci: ramki w kolejce, dostarczane po kolei (bez rekursji), jak radio. */
    inner class Net {
        private val queue = ArrayDeque<Pair<() -> GossipSession?, ByteArray>>()
        val links = ArrayList<Triple<GossipSession, GossipSession, Pair<Phone, Phone>>>()
        var frames = 0
        var failNext = 0 // tyle kolejnych wysyłek się nie uda

        fun connect(a: Phone, b: Phone): Pair<GossipSession, GossipSession> {
            var sa: GossipSession? = null
            var sb: GossipSession? = null
            val send = { to: () -> GossipSession? -> { f: ByteArray ->
                if (failNext > 0) { failNext--; false } else { queue.add(to to f); true }
            } }
            sa = GossipSession(a.bag, a.opts, send { sb }, peer = b.name, now = { clock })
            sb = GossipSession(b.bag, b.opts, send { sa }, peer = a.name, now = { clock })
            links.add(Triple(sa, sb, a to b))
            sa.start(); sb.start()
            return sa to sb
        }

        /** Plotka gorliwa po zmianie torby (to robi `MeshService`). */
        fun pushAll() = links.forEach { (x, y) -> x.push(); y.push() }

        fun settle() {
            var guard = 0
            while (queue.isNotEmpty()) {
                val (to, f) = queue.removeFirst()
                frames++
                to()?.onFrame(f)
                if (++guard > 100_000) error("sieć się nie uspokoiła")
            }
        }
    }

    @Test
    fun `2 telefony - po wymianie obaj mają sumę zdarzeń, każde wysłane raz`() {
        val a = Phone("A"); val b = Phone("B")
        repeat(3) { a.own() }
        repeat(2) { b.own("SOS", mapOf("battery" to it)) }
        val net = Net()
        val (sa, sb) = net.connect(a, b)
        net.settle()
        assertEquals(a.ids() + b.ids(), a.ids())
        assertEquals(a.ids(), b.ids())
        assertEquals(3, sa.stats.sentEvents)
        assertEquals(2, sb.stats.sentEvents)
        assertEquals(0, sa.stats.rejected + sb.stats.rejected)
    }

    @Test
    fun `3 telefony w łańcuchu - zdarzenie A dochodzi do C z 2 przeskokami, bajty bez zmian`() {
        val a = Phone("A"); val b = Phone("B"); val c = Phone("C")
        val e = a.own("SOS", mapOf("battery" to 9))
        val net = Net()
        net.connect(a, b); net.connect(b, c)
        net.settle(); net.pushAll(); net.settle()
        val atC = c.bag.get(e.id)!!
        assertEquals(2, atC.hops)
        assertArrayEquals(e.raw, atC.raw)
        assertEquals(1, b.bag.get(e.id)!!.hops)
    }

    @Test
    fun `10 telefonów w losowej sieci - wszyscy mają sumę, nikt nie dostaje tego samego dwa razy od jednego sąsiada`() {
        val rnd = java.util.Random(42)
        val phones = (0 until 10).map { Phone("P$it") }
        phones.forEach { p -> repeat(1 + rnd.nextInt(3)) { p.own() } }
        val all = phones.flatMap { it.ids() }.toSet()
        val net = Net()
        for (i in 1 until 10) net.connect(phones[i], phones[rnd.nextInt(i)]) // drzewo: spójna sieć
        repeat(3) { net.connect(phones[rnd.nextInt(10)], phones[rnd.nextInt(10)].let { if (it == phones[0]) phones[1] else it }) }
        net.settle()
        repeat(12) { net.pushAll(); net.settle() }
        phones.forEach { assertEquals(it.name, all, it.ids()) }
        // każde zdarzenie idzie łączem co najwyżej raz w każdą stronę
        for ((x, y) in net.links) {
            assertTrue(x.stats.sentEvents <= all.size)
            assertTrue(y.stats.sentEvents <= all.size)
        }
    }

    @Test
    fun `plotka gorliwa - nowe zdarzenie idzie do połączonego sąsiada bez nowej sesji`() {
        val a = Phone("A"); val b = Phone("B")
        val net = Net()
        val (sa, _) = net.connect(a, b)
        net.settle()
        val e = a.own()
        sa.push(); net.settle()
        assertNotNull(b.bag.get(e.id))
        sa.push(); net.settle()
        assertEquals(1, sa.stats.sentEvents)
    }

    @Test
    fun `W-J1_8 - zdarzenie z 31 przeskokami dociera z 32, ale dalej nie idzie (ani w have, ani na want)`() {
        val a = Phone("A"); val b = Phone("B"); val c = Phone("C")
        val far = Codec.createEvent(Phone("X").key, "SOS", clock, mapOf("battery" to 1))
        Ingest.accept(far.raw, Via.MESH, 31, clock, a.bag, a.opts)
        val net = Net()
        net.connect(a, b); net.settle()
        assertEquals(32, b.bag.get(far.id)!!.hops)
        net.connect(b, c); net.settle(); net.pushAll(); net.settle()
        assertNull(c.bag.get(far.id))
        assertTrue(b.bag.forNode(clock).any { it.id == far.id }) // węzłowi oddajemy

        // sąsiad prosi wprost o to id: nie wysyłamy
        val sent = ArrayList<ByteArray>()
        val s = GossipSession(b.bag, b.opts, { sent.add(it); true }, peer = "Z", now = { clock })
        s.onFrame(Frames.encode(Frame.Want(listOf(far.id8))))
        assertTrue(sent.isEmpty())
    }

    @Test
    fun `nieudana wysyłka - zdarzenie nie jest uznane za dostarczone, idzie przy następnym push`() {
        val a = Phone("A"); val b = Phone("B")
        val net = Net()
        val (sa, _) = net.connect(a, b)
        net.settle()
        val e = a.own("SOS", mapOf("battery" to 3))
        net.failNext = 1
        sa.push(); net.settle()
        assertNull(b.bag.get(e.id))
        assertFalse(sa.peerKnows(e.id8))
        sa.push(); net.settle()
        assertNotNull(b.bag.get(e.id))
    }

    @Test
    fun `W-06_7 - przekazano 2 telefonom`() {
        val a = Phone("A"); val b = Phone("B"); val c = Phone("C")
        val e = a.own()
        val net = Net()
        net.connect(a, b); net.settle()
        assertEquals(1, a.bag.forwardedCount(e.id))
        net.connect(a, c); net.settle()
        assertEquals(2, a.bag.forwardedCount(e.id))
    }

    @Test
    fun `W-15_3 - NODE_ACK i ASSIGN wracają przez mesh, fałszywe NODE_ACK nie ucisza SOS`() {
        val a = Phone("A"); val b = Phone("B")
        val sos = a.own("SOS", mapOf("battery" to 5))
        val ack = Codec.createEvent(node, "NODE_ACK", clock, mapOf("ids" to listOf(sos.id8.hexToBytes())))
        val assign = Codec.createEvent(node, "ASSIGN", clock, mapOf("ref" to sos.id.hexToBytes(), "team" to ByteArray(32)))
        val fake = Codec.createEvent(Vectors.keys.getValue("rogue"), "NODE_ACK", clock, mapOf("ids" to listOf(sos.id8.hexToBytes())))
        for (x in listOf(ack, assign, fake)) Ingest.accept(x.raw, Via.NODE, 0, clock, b.bag, IngestOptions(setOf(node.publicKeyHex), limits = null))
        val net = Net()
        net.connect(a, b); net.settle()
        assertEquals(clock, a.bag.get(sos.id)!!.deliveredAt)
        assertEquals(sos.id, a.bag.get(assign.id)!!.ref)
        assertFalse(a.bag.forNode(clock).any { it.trusted })
    }

    @Test
    fun `snapshot json - weryfikacja jak w TS`() {
        val v = Vectors.load("snapshot.json")
        val trusted = (0 until v.getJSONArray("trustedNodes").length()).map { v.getJSONArray("trustedNodes").getString(it) }.toSet()
        @Suppress("UNCHECKED_CAST")
        val content = Vectors.data(v.getJSONObject("content")) as Map<String, Any?>
        assertEquals(v.getString("signed"), SignedSnapshot.sign(content, node, v.getLong("gen")).toHex())
        assertEquals(v.getString("id"), SignedSnapshot.decode(v.getString("signed").hexToBytes()).first.id)
        for (c in v.getJSONArray("cases").objects()) {
            val cur = if (c.has("currentGen")) c.getLong("currentGen") else null
            assertEquals(c.getString("name"), c.getString("expect"), SignedSnapshot.verify(c.getString("raw").hexToBytes(), trusted, v.getLong("now"), cur).code)
        }
    }

    @Test
    fun `W-J1_6 - migawka przez mesh - nowsza jedzie raz, acked czyści torbę, podróbka odrzucona`() {
        val a = Phone("A"); val b = Phone("B"); val c = Phone("C")
        val h = Phone("X").let { x -> Codec.createEvent(x.key, "HAZARD", clock, mapOf("category" to "gas")) }
        Ingest.accept(h.raw, Via.MESH, 1, clock, a.bag, a.opts)
        val snap = SignedSnapshot.sign(mapOf("view" to "resident", "points" to listOf("p1"), "incidents" to emptyList<Any>(),
            "acked" to listOf(h.id8.hexToBytes())), node, clock - 1_000)
        assertEquals("ok", b.bag.acceptSnapshot(snap, b.opts.trustedNodes, clock).code)

        val net = Net()
        val (_, sb) = net.connect(a, b); net.settle()
        assertEquals(1, sb.stats.sentSnaps)
        assertArrayEquals(snap, a.bag.snapshots().single().raw) // bez ponownego kodowania
        assertNull("acked czyści torbę A", a.bag.get(h.id))
        assertTrue(a.bag.knows(h.id8))

        val (_, sb2) = net.connect(a, b); net.settle()
        assertEquals("ta sama gen nie jedzie drugi raz", 0, sb2.stats.sentSnaps)

        val fake = SignedSnapshot.sign(mapOf("view" to "resident", "points" to emptyList<Any>(), "incidents" to emptyList<Any>()),
            Vectors.keys.getValue("rogue"), clock)
        val s = GossipSession(c.bag, c.opts, { true }, peer = "Z", now = { clock })
        s.onFrame(Frames.encode(Frame.Snap(fake)))
        assertEquals(0, s.stats.acceptedSnaps)
        assertTrue(c.bag.snapshots().isEmpty())
    }

    @Test
    fun `zła ramka nie przerywa sesji`() {
        val a = Phone("A")
        val s = GossipSession(a.bag, a.opts, { true }, peer = "Z", now = { clock })
        s.onFrame(byteArrayOf(1, 2, 3))
        s.onFrame(Cbor.encode(mapOf("k" to "nieznana")))
        s.onFrame(Cbor.encode(mapOf("k" to "events", "items" to listOf(listOf("x", 1), listOf(byteArrayOf(9), 1)))))
        assertEquals(1, s.stats.rejected)
        assertFalse(s.closed)
    }
}
