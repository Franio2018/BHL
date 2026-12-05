// Kontrakt torby (W-20.3, W-24.1, W-06.7, W-J1.8, W-05.2). Każda implementacja `Bag` (MemoryBag, Room)
// dziedziczy tę klasę i podaje `newBag`. Zdarzenia przechodzą przez prawdziwy Ingest.
package pl.jjboss.iskra.mesh

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

abstract class BagContractTest {
    abstract fun newBag(maxEvents: Int = Bag.MAX_EVENTS, maxBytes: Int = Bag.MAX_BYTES, maxTombstones: Int = Bag.MAX_TOMBSTONES): Bag

    private val t0 = 1_765_004_440_000L
    private val keys = Vectors.keys
    private val node = keys.getValue("node")
    private val me = keys.getValue("residentA")
    private val opts = IngestOptions(trustedNodes = setOf(node.publicKeyHex), self = me.publicKeyHex, limits = null)

    private fun ev(key: KeyPair, type: String, ts: Long, data: Map<String, Any?> = emptyMap()) = Codec.createEvent(key, type, ts, data)
    private fun put(bag: IngestStore, e: Event, now: Long = t0, hops: Int = 1, via: Via = Via.MESH) =
        Ingest.accept(e.raw, via, hops, now, bag, opts).also { assertEquals("${e.type}", "accepted", it.code) }

    /** Cudzy autor nr i (żeby limity autora nie przeszkadzały). */
    private fun other(i: Int) = Crypto.keyPairFromSecret(ByteArray(32) { (i * 7 + it).toByte() })

    @Test
    fun `W-20_3 - przy 501 zdarzeniu wypada cudze o najniższym priorytecie i najstarsze, nigdy SOS ani własne`() {
        val bag = newBag()
        val mineSos = ev(me, "SOS", t0 - 1)
        put(bag, mineSos, via = Via.SELF, hops = 0)
        val mineLow = ev(me, "STOCK_DELTA", t0 - 999_000, mapOf("delta" to -1)) // własne, klasa 2, najstarsze
        put(bag, mineLow, via = Via.SELF, hops = 0)
        val foreignSos = (0 until 100).map { ev(other(it), "SOS", t0 - 500_000 + it) }.onEach { put(bag, it) }
        val hazards = (0 until 300).map { ev(other(1000 + it), "HAZARD", t0 - 400_000 + it, mapOf("category" to "fire")) }.onEach { put(bag, it) }
        val oldestLowest = ev(other(5000), "CONFIRM", t0 - 900_000) // klasa 4, najstarsze cudze
        val newerLowest = ev(other(5001), "CONFIRM", t0 - 100_000)
        put(bag, oldestLowest)
        put(bag, newerLowest)
        val rest = (0 until 96).map { ev(other(6000 + it), "HAZARD", t0 - 300_000 + it, mapOf("category" to "gas")) }.onEach { put(bag, it) }
        assertEquals(500, bag.all().size)

        put(bag, ev(other(9000), "HAZARD", t0, mapOf("category" to "flood"))) // 501.
        assertEquals(500, bag.all().size)
        assertNull("najniższy priorytet i najstarsze wypada", bag.get(oldestLowest.id))
        assertNotNull(bag.get(newerLowest.id))
        assertNotNull(bag.get(mineSos.id))
        assertNotNull(bag.get(mineLow.id))
        assertTrue(foreignSos.all { bag.get(it.id) != null })
        assertTrue(hazards.all { bag.get(it.id) != null } && rest.all { bag.get(it.id) != null })
    }

    @Test
    fun `W-20_3 - sama torba SOS i własnych nie wyrzuca niczego ponad limit`() {
        val bag = newBag(maxEvents = 5)
        repeat(7) { put(bag, ev(other(it), "SOS", t0 - 100 + it)) }
        assertEquals(7, bag.all().size)
    }

    @Test
    fun `W-20_3 - limit 1 MB też wyrzuca cudze`() {
        val bag = newBag(maxBytes = 2_000)
        val big = (0 until 10).map { ev(other(it), "HAZARD", t0 - 1000 + it, mapOf("category" to "fire", "note" to "x".repeat(300))) }
        big.forEach { put(bag, it) }
        assertTrue(bag.all().sumOf { it.raw.size } <= 2_000)
        assertNotNull("najnowsze zostaje", bag.get(big.last().id))
        assertNull("najstarsze wypada", bag.get(big.first().id))
    }

    @Test
    fun `W-20_3 - cudze HAZARD znika po 24 h, SOS czeka na potwierdzenie, własne 7 dni po potwierdzeniu`() {
        val bag = newBag()
        val h = ev(other(1), "HAZARD", t0, mapOf("category" to "fire"))
        val s = ev(other(2), "SOS", t0)
        val mine = ev(me, "HAZARD", t0, mapOf("category" to "gas"))
        put(bag, h); put(bag, s); put(bag, mine, via = Via.SELF, hops = 0)
        bag.expire(t0 + 24 * Ingest.HOUR_MS - 1)
        assertNotNull(bag.get(h.id))
        bag.expire(t0 + 24 * Ingest.HOUR_MS)
        assertNull(bag.get(h.id))
        assertNotNull(bag.get(s.id))
        assertNotNull("własne bez potwierdzenia nie wygasa", bag.get(mine.id))

        val ackAt = t0 + 30 * Ingest.HOUR_MS
        put(bag, ev(node, "NODE_ACK", ackAt, mapOf("ids" to listOf(mine.id8.hexToBytes()))), now = ackAt)
        assertEquals(ackAt, bag.get(mine.id)!!.deliveredAt)
        bag.expire(ackAt + Bag.OWN_DELIVERED_KEEP_MS - 1)
        assertNotNull(bag.get(mine.id))
        bag.expire(ackAt + Bag.OWN_DELIVERED_KEEP_MS)
        assertNull(bag.get(mine.id))
    }

    @Test
    fun `W-24_1 - nagrobki 48 h i limit 20 000`() {
        val bag = newBag(maxEvents = 100_000, maxTombstones = 50)
        val list = (0 until 60).map { ev(other(it), "HAZARD", t0 + it, mapOf("category" to "fire")) }
        list.forEach { put(bag, it) }
        // potwierdzenia w kolejnych chwilach: starsze nagrobki wygasną wcześniej
        list.chunked(10).forEachIndexed { i, chunk ->
            val at = t0 + i * 1000L
            put(bag, ev(node, "NODE_ACK", at, mapOf("ids" to chunk.map { it.id8.hexToBytes() })), now = at)
        }
        assertEquals(50, bag.tombstoneCount())
        assertFalse("najwcześniej wygasające wypadły", bag.knows(list.first().id8))
        assertTrue(bag.knows(list.last().id8))
        assertEquals("tombstone", Ingest.accept(list.last().raw, Via.MESH, 1, t0 + 10_000, bag, opts).code)
        bag.expire(t0 + 5_000 + Ingest.TOMBSTONE_MS)
        assertEquals(0, bag.tombstoneCount())
        assertEquals("accepted", Ingest.accept(list.last().raw, Via.MESH, 1, t0 + 5_000 + Ingest.TOMBSTONE_MS, bag, opts).code)
    }

    @Test
    fun `W-06_7 - przekazano 2 telefonom liczy różne telefony i tylko własne`() {
        val bag = newBag()
        val mine = ev(me, "SOS", t0)
        val foreign = ev(other(1), "SOS", t0)
        put(bag, mine, via = Via.SELF, hops = 0); put(bag, foreign)
        bag.markForwarded(mine.id, "peer-1")
        bag.markForwarded(mine.id, "peer-1")
        assertEquals(1, bag.forwardedCount(mine.id))
        bag.markForwarded(mine.id, "peer-2")
        assertEquals(2, bag.forwardedCount(mine.id))
        bag.markForwarded(foreign.id, "peer-1")
        assertEquals(0, bag.forwardedCount(foreign.id))
    }

    @Test
    fun `W-J1_8 - po 32 przeskokach przechowujemy i oddajemy węzłowi, ale nie rozsyłamy`() {
        val bag = newBag()
        val far = ev(other(1), "SOS", t0)
        val near = ev(other(2), "SOS", t0)
        put(bag, far, hops = 32); put(bag, near, hops = 31)
        assertEquals(listOf(near.id), bag.forMesh(t0).map { it.id })
        assertEquals(setOf(far.id, near.id), bag.forNode(t0).map { it.id }.toSet())
    }

    @Test
    fun `W-05_2 - wstrzymane przez Cofnij nie wychodzą, cofnięcie po czasie nie działa`() {
        val bag = newBag()
        val a = ev(me, "SOS", t0)
        val b = ev(me, "HAZARD", t0, mapOf("category" to "fire"))
        Ingest.accept(a.raw, Via.SELF, 0, t0, bag.withHold(t0 + 5_000), opts)
        Ingest.accept(b.raw, Via.SELF, 0, t0, bag.withHold(t0 + 5_000), opts)
        assertEquals(t0 + 5_000, bag.get(a.id)!!.holdUntil)
        assertTrue(bag.forMesh(t0 + 4_999).isEmpty())
        assertTrue(bag.forNode(t0 + 4_999).isEmpty())
        assertTrue(bag.undo(a.id, t0 + 4_999))
        assertNull(bag.get(a.id))
        assertFalse(bag.undo(b.id, t0 + 5_000))
        assertEquals(listOf(b.id), bag.forMesh(t0 + 5_000).map { it.id })
    }

    @Test
    fun `niosę N - bez zaufanych i bez potwierdzonych`() {
        val bag = newBag()
        val s = ev(other(1), "SOS", t0)
        val h = ev(other(2), "HAZARD", t0, mapOf("category" to "fire"))
        val mine = ev(me, "HAZARD", t0, mapOf("category" to "gas"))
        put(bag, s); put(bag, h); put(bag, mine, via = Via.SELF, hops = 0)
        put(bag, ev(node, "ASSIGN", t0, mapOf("ref" to s.id.hexToBytes(), "team" to ByteArray(32))))
        assertEquals(3 to 1, bag.carrying())
        put(bag, ev(node, "NODE_ACK", t0, mapOf("ids" to listOf(h.id8.hexToBytes(), mine.id8.hexToBytes()))))
        assertEquals(1 to 1, bag.carrying())
        assertTrue(bag.knows(h.id8))
        assertNull(bag.byId8(h.id8))
        assertEquals(s.id, bag.byId8(s.id8)!!.id)
    }
}

class MemoryBagContractTest : BagContractTest() {
    override fun newBag(maxEvents: Int, maxBytes: Int, maxTombstones: Int): Bag = MemoryBag(maxEvents, maxBytes, maxTombstones)
}
