// N-09, W-46.1: tryby pracy na atrapie zegara i baterii. W-J1.9: endpointInfo. N-08, W-J1.7: kiedy łączyć.
package pl.jjboss.iskra.mesh

import java.security.SecureRandom
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SchedulerTest {
    private val t0 = 1_765_004_440_000L
    private val keys = Vectors.keys
    private val node = keys.getValue("node")
    private val me = keys.getValue("residentA")
    private val opts = IngestOptions(trustedNodes = setOf(node.publicKeyHex), self = me.publicKeyHex)
    private fun input(bag: Bag, now: Long, battery: Int? = 80, foreground: Boolean = false, lastPeerAt: Long? = now) =
        SchedulerInput.from(bag, now, foreground, battery, lastPeerAt)

    @Test
    fun `W-46_1 - nowe zgłoszenie daje tryb aktywny na 10 min, potem czuwanie z szukaniem 10 s co 60 s`() {
        val bag = MemoryBag()
        val s = Scheduler()
        assertEquals(MeshMode.STANDBY, s.modeFor(input(bag, t0)))
        val h = Codec.createEvent(keys.getValue("residentB"), "HAZARD", t0, mapOf("category" to "fire"))
        Ingest.accept(h.raw, Via.MESH, 1, t0, bag, opts)
        val r = s.update(input(bag, t0 + 1_000))
        assertEquals(MeshMode.ACTIVE, s.mode)
        assertTrue(r.advertise && r.discover)
        assertEquals(MeshMode.ACTIVE, s.modeFor(input(bag, t0 + 9 * 60_000)))
        val later = t0 + 10 * 60_000
        assertEquals(MeshMode.STANDBY, s.modeFor(input(bag, later)))

        // czuwanie: ogłasza stale, szuka 10 s z każdych 60 s
        val sched = Scheduler(phase = later)
        var discoverMs = 0L
        var t = later
        while (t < later + 60_000) {
            val radio = sched.update(input(bag, t))
            assertTrue(radio.advertise)
            assertTrue(radio.nextChangeAt > t)
            if (radio.discover) discoverMs += radio.nextChangeAt - t
            t = radio.nextChangeAt
        }
        assertEquals(10_000, discoverMs)
    }

    @Test
    fun `bateria poniżej 15 proc bez własnego SOS - oszczędny, ogłasza 10 s co 60 s i nie szuka`() {
        val bag = MemoryBag()
        val s = Scheduler(phase = t0) // cykl zaczyna się w t0
        val r = s.update(input(bag, t0, battery = 14))
        assertEquals(MeshMode.SAVER, s.mode)
        assertFalse(r.discover)
        assertTrue(r.advertise) // początek cyklu: okno ogłaszania
        assertFalse(s.update(input(bag, t0 + 10_000, battery = 14)).advertise)
        assertEquals(MeshMode.STANDBY, s.modeFor(input(bag, t0, battery = 15)))
        assertEquals("bez znanej baterii nie oszczędzamy", MeshMode.STANDBY, s.modeFor(input(bag, t0, battery = null)))
    }

    @Test
    fun `własne SOS - aktywny do potwierdzenia, latarnia po 2 min bez nikogo, potwierdzone wraca do czuwania`() {
        val bag = MemoryBag()
        val s = Scheduler()
        val sos = Codec.createEvent(me, "SOS", t0, mapOf("battery" to 10L))
        Ingest.accept(sos.raw, Via.SELF, 0, t0, bag, opts)
        assertEquals(MeshMode.ACTIVE, s.modeFor(input(bag, t0 + 30 * 60_000, battery = 10, lastPeerAt = t0 + 30 * 60_000)))
        assertEquals(MeshMode.BEACON, s.modeFor(input(bag, t0 + 30 * 60_000, battery = 10, lastPeerAt = t0 + 27 * 60_000)))
        val low = s.update(input(bag, t0 + 30 * 60_000, battery = 10, lastPeerAt = null))
        assertEquals(MeshMode.BEACON, s.mode)
        assertTrue("latarnia ogłasza stale", low.advertise)
        Ingest.accept(Codec.createEvent(node, "NODE_ACK", t0 + 1, mapOf("ids" to listOf(sos.id8.hexToBytes()))).raw, Via.NODE, 0, t0 + 1, bag, opts)
        assertEquals(MeshMode.STANDBY, s.modeFor(input(bag, t0 + 30 * 60_000, battery = 50)))
    }

    @Test
    fun `aplikacja na ekranie - aktywny`() {
        assertEquals(MeshMode.ACTIVE, Scheduler().modeFor(input(MemoryBag(), t0, foreground = true)))
    }
}

class EndpointInfoTest {
    private val t0 = 1_765_004_440_000L
    private val keys = Vectors.keys
    private val node = keys.getValue("node")
    private val opts = IngestOptions(trustedNodes = setOf(node.publicKeyHex))

    @Test
    fun `W-J1_9 - 10 B, wersja, flagi, skrót torby, sesja bez klucza autora`() {
        val bag = MemoryBag()
        val sos = Codec.createEvent(keys.getValue("residentB"), "SOS", t0, emptyMap())
        Ingest.accept(sos.raw, Via.MESH, 1, t0, bag, opts)
        val session = SessionId(SecureRandom())
        val info = EndpointInfo(EndpointInfo.PROTO, EndpointInfo.flags(bag, hasNode = true), EndpointInfo.digest(bag, t0), session.at(t0))
        val b = info.encode()
        assertEquals(10, b.size)
        assertEquals(1, b[0].toInt())
        val back = EndpointInfo.decode(b)!!
        assertTrue(back.carriesSos && back.hasNode && !back.carriesReports)
        assertEquals(info.digestHex, back.digestHex)
        assertEquals(info.sessionHex, back.sessionHex)
        assertFalse(b.toHex().contains(keys.getValue("residentB").publicKeyHex.take(8)))
        assertNull("DEMO ogłasza nazwę tekstem", EndpointInfo.decode("iskra-1234".toByteArray()))
        assertNull(EndpointInfo.decode(byteArrayOf(2, 0, 0, 0, 0, 0, 0, 0, 0, 0)))
    }

    @Test
    fun `skrót torby - równy dla tej samej zawartości, inny po nowym zdarzeniu i nowej migawce`() {
        val a = MemoryBag()
        val b = MemoryBag()
        val h = Codec.createEvent(keys.getValue("residentB"), "HAZARD", t0, mapOf("category" to "fire"))
        Ingest.accept(h.raw, Via.MESH, 1, t0, a, opts)
        Ingest.accept(h.raw, Via.MESH, 4, t0, b, opts)
        assertArrayEquals(EndpointInfo.digest(a, t0), EndpointInfo.digest(b, t0))
        val d1 = EndpointInfo.digest(a, t0)
        Ingest.accept(Codec.createEvent(keys.getValue("residentC"), "SOS", t0, emptyMap()).raw, Via.MESH, 1, t0, a, opts)
        assertNotEquals(d1.toHex(), EndpointInfo.digest(a, t0).toHex())
        val d2 = EndpointInfo.digest(b, t0)
        b.acceptSnapshot(SignedSnapshot.sign(mapOf("view" to "resident", "points" to emptyList<Any>(), "incidents" to emptyList<Any>()), node, t0), setOf(node.publicKeyHex), t0)
        assertNotEquals(d2.toHex(), EndpointInfo.digest(b, t0).toHex())
    }

    @Test
    fun `identyfikator sesji jest inny po godzinie`() {
        val s = SessionId(SecureRandom())
        val a = s.at(t0)
        assertArrayEquals(a, s.at(t0 + 3_599_999))
        assertFalse(a.contentEquals(s.at(t0 + 3_600_000)))
    }
}

class LinkPolicyTest {
    private val t0 = 1_000_000L
    private fun info(session: Int, digest: Int = 0) =
        EndpointInfo(1, 0, byteArrayOf(0, 0, 0, digest.toByte()), byteArrayOf(0, 0, 0, session.toByte()))

    private val me = info(5, digest = 1)

    @Test
    fun `równy skrót torby - nie łączymy się, inny - inicjuje mniejsza sesja, druga po 3 s`() {
        val p = LinkPolicy()
        assertEquals(LinkPolicy.FALLBACK_MS, p.onFound("a", info(1, digest = 9), me, t0)) // mniejsza sesja u sąsiada
        assertEquals(0L, p.onFound("b", info(9, digest = 9), me, t0))
        assertEquals(0L, p.onFound("c", info(8, digest = 1), me, t0))
        assertNull("to my", p.onFound("self", info(5, digest = 1), me, t0))
        assertEquals(LinkPolicy.Decision.Skip, p.decide("c", me, t0))
        assertEquals(LinkPolicy.Decision.Connect, p.decide("b", me, t0))
    }

    @Test
    fun `W-J1_7 - piąty telefon czeka, jedna wychodząca prośba naraz`() {
        val p = LinkPolicy()
        for (i in 1..5) p.onFound("e$i", info(10 + i, digest = 9), me, t0 + i)
        var connected = 0
        for (round in 0 until 10) for (i in 5 downTo 1) {
            val id = "e$i"
            if (p.decide(id, me, t0 + 100) == LinkPolicy.Decision.Connect) {
                p.onRequested(id)
                assertTrue(p.decide("e${if (i == 1) 2 else 1}", me, t0 + 100) is LinkPolicy.Decision.Later)
                p.onResult(id, true, t0 + 100)
                connected++
            }
        }
        assertEquals(4, connected)
        val waiting = (1..5).map { "e$it" }.single { !p.isConnected(it) }
        assertEquals(LinkPolicy.Decision.Later(LinkPolicy.BUSY_RETRY_MS), p.decide(waiting, me, t0 + 100))
        assertFalse("przychodzące też czeka", p.acceptIncoming("x", info(77, 9), t0))
        p.onDisconnected("e5", me, t0 + 200)
        assertEquals(LinkPolicy.Decision.Connect, p.decide(waiting, me, t0 + 200))
    }

    @Test
    fun `po sesji 60 s ochłonięcia, chyba że zmienił się skrót torby`() {
        val p = LinkPolicy()
        p.onFound("a", info(9, digest = 7), me, t0)
        p.onRequested("a"); p.onResult("a", true, t0)
        p.onDisconnected("a", me, t0 + 1_000)
        val d = p.decide("a", me, t0 + 2_000)
        assertEquals(LinkPolicy.Decision.Later(59_000), d)
        assertEquals("nowe zdarzenie u nas", LinkPolicy.Decision.Connect, p.decide("a", info(5, digest = 2), t0 + 2_000))
        p.onFound("a", info(9, digest = 8), me, t0 + 3_000) // nowy skrót u sąsiada
        assertEquals(LinkPolicy.Decision.Connect, p.decide("a", me, t0 + 3_000))
        assertEquals(LinkPolicy.Decision.Connect, LinkPolicy().also { q ->
            q.onFound("a", info(9, digest = 7), me, t0); q.onRequested("a"); q.onResult("a", true, t0); q.onDisconnected("a", me, t0)
        }.decide("a", me, t0 + LinkPolicy.COOLDOWN_MS))
        assertEquals(listOf("a"), p.candidates())
    }

    @Test
    fun `15 s ciszy - do rozłączenia, ruch przedłuża`() {
        val p = LinkPolicy()
        p.onFound("a", info(9, 7), me, t0)
        p.onRequested("a"); p.onResult("a", true, t0)
        p.onActivity("a", t0 + 10_000)
        assertTrue(p.silent(t0 + 24_999).isEmpty())
        assertEquals(listOf("a"), p.silent(t0 + 25_000))
    }

    @Test
    fun `duchy - nieznany endpoint zapominany od razu, po 2 błędach zapominany, przychodzące od nieznalezionego`() {
        val p = LinkPolicy()
        p.onFound("ghost", info(9, 7), me, t0)
        p.onRequested("ghost")
        assertNull(p.onRequestFailed("ghost", LinkPolicy.Failure.UNKNOWN_ENDPOINT))
        assertEquals(LinkPolicy.Decision.Skip, p.decide("ghost", me, t0))
        p.onFound("flaky", info(8, 7), me, t0)
        p.onRequested("flaky")
        assertEquals(LinkPolicy.RETRY_MS, p.onRequestFailed("flaky", LinkPolicy.Failure.OTHER))
        p.onRequested("flaky")
        assertNull(p.onRequestFailed("flaky", LinkPolicy.Failure.OTHER))
        assertEquals(0, p.foundCount)
        assertTrue(p.acceptIncoming("in", info(3, 7), t0))
        assertNull(p.onResult("in", true, t0))
        assertTrue(p.isConnected("in"))
        assertFalse("bez endpointInfo ISKRY nie przyjmujemy", p.acceptIncoming("demo", null, t0))
    }
}
