// W-55.3, W-29.1, W-30.2, W-30.4: Ingest w Kotlinie na wspólnych wektorach (ack.json, prioritize.json)
// i na zdarzeniach tworzonych w teście (klucze z keys.json).
package pl.jjboss.iskra.mesh

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import pl.jjboss.iskra.mesh.Vectors.objects

class IngestTest {
    private val ack = Vectors.load("ack.json")
    private val now = 1_765_004_440_000L
    private val keys = Vectors.keys
    private val node = keys.getValue("node")
    private val opts = IngestOptions(trustedNodes = setOf(node.publicKeyHex))

    private fun ingest(bag: IngestStore, e: Event, via: Via = Via.MESH, hops: Int = 1, o: IngestOptions = opts, at: Long = now) =
        Ingest.accept(e.raw, via, hops, at, bag, o)

    private fun ev(key: String, type: String, ts: Long, data: Map<String, Any?>) = Codec.createEvent(keys.getValue(key), type, ts, data)
    private fun sos(key: String, ts: Long) = ev(key, "SOS", ts, mapOf("battery" to 50))
    private fun hazard(key: String, ts: Long) = ev(key, "HAZARD", ts, mapOf("category" to "fire"))

    private fun bagFromVector(): Pair<MemoryBag, IngestOptions> {
        val o = IngestOptions(
            trustedNodes = (0 until ack.getJSONArray("trustedNodes").length()).map { ack.getJSONArray("trustedNodes").getString(it) }.toSet(),
            self = ack.getString("self"),
        )
        val bag = MemoryBag()
        for (b in ack.getJSONArray("bagStart").objects())
            Ingest.accept(b.getString("wire").hexToBytes(), Via.valueOf(b.getString("via").uppercase()), b.getInt("hops"), b.getLong("now"), bag, o)
        return bag to o
    }

    @Test
    fun `ack json - wyniki, torba, nagrobki i forNode jak w TS`() {
        val cases = ack.getJSONArray("phone").objects()
        assertTrue(cases.size >= 5)
        for (c in cases) {
            val name = c.getString("name")
            val (bag, o) = bagFromVector()
            val results = c.getJSONArray("steps").objects().map { s ->
                Ingest.accept(s.getString("wire").hexToBytes(), Via.valueOf(s.getString("via").uppercase()), s.getInt("hops"), ack.getLong("now"), bag, o).code
            }
            val exp = c.getJSONObject("expect")
            assertEquals(name, exp.getJSONArray("results").toList(), results)
            val gotBag = bag.entries.values.sortedBy { it.id }.map { listOf(it.id, it.own, it.deliveredAt != null) }
            val expBag = exp.getJSONArray("bag").objects().map { listOf(it.getString("id"), it.getBoolean("own"), it.getBoolean("delivered")) }
            assertEquals(name, expBag, gotBag)
            assertEquals(name, exp.getJSONArray("tombstones").toList(), bag.tombstones.keys.sorted())
            assertEquals(name, exp.getJSONArray("forNode").toList(), bag.forNode().map { it.id })
            assertFalse(name, bag.forNode().any { it.type == "NODE_ACK" || it.type == "ASSIGN" }) // W-17.4
        }
    }

    @Test
    fun `prioritize json - kolejność wysyłki niezależna od kolejności napływu`() {
        val p = Vectors.load("prioritize.json")
        val events = p.getJSONArray("events").objects().map { Codec.decodeWire(it.getString("wire").hexToBytes()) }
        val expected = p.getJSONArray("expected").objects().map { it.getString("id") }
        assertEquals(expected, Prioritize.order(events).map { it.id })
        assertEquals(expected, Prioritize.order(events.reversed()).map { it.id })
        assertEquals(expected, Prioritize.order(events.shuffled(java.util.Random(7))).map { it.id })
    }

    @Test
    fun `W-55_3 - 100 ASSIGN od zaufanego węzła w godzinę są przyjęte`() {
        val bag = MemoryBag(maxEvents = 10_000)
        val ref = sos("residentA", now - 60_000)
        for (i in 0 until 100) {
            val a = Codec.createEvent(node, "ASSIGN", now - 3_000_000 + i * 1_000L, mapOf("ref" to ref.id.hexToBytes(), "team" to ByteArray(32) { i.toByte() }))
            assertEquals("ASSIGN $i", "accepted", ingest(bag, a).code)
        }
        assertTrue(bag.entries.values.all { it.trusted })
    }

    @Test
    fun `W-29_1 - 61 zdarzenie i 6 SOS od cudzego autora w oknie 1 h odrzucone, własne bez limitu`() {
        val bag = MemoryBag(maxEvents = 10_000)
        for (i in 0 until 60) assertEquals("accepted", ingest(bag, hazard("residentB", now - 1_000_000 + i), at = now).code)
        assertEquals("rejected:rate_limit", ingest(bag, hazard("residentB", now - 500)).code)
        // po godzinie okno się przesuwa
        assertEquals("accepted", ingest(bag, hazard("residentB", now + 1), at = now + Ingest.HOUR_MS + 1).code)

        val bag2 = MemoryBag()
        for (i in 0 until 5) assertEquals("accepted", ingest(bag2, sos("residentC", now - 10_000 + i)).code)
        assertEquals("rejected:rate_limit", ingest(bag2, sos("residentC", now - 1)).code)
        assertEquals("accepted", ingest(bag2, hazard("residentC", now - 1)).code) // limit SOS nie blokuje zgłoszeń

        val me = keys.getValue("residentD")
        val mine = IngestOptions(trustedNodes = setOf(node.publicKeyHex), self = me.publicKeyHex)
        val bag3 = MemoryBag(maxEvents = 10_000)
        for (i in 0 until 80) assertEquals("accepted", ingest(bag3, sos("residentD", now - 100_000 + i), Via.SELF, 0, mine).code)
        assertTrue(bag3.entries.values.all { it.own && it.via == Via.SELF && it.hops == 0 })
    }

    @Test
    fun `W-30_4 - zmienione zdarzenie, fałszywy NODE_ACK i fałszywy ASSIGN odrzucone`() {
        val bag = MemoryBag()
        val s = sos("residentA", now)
        val tampered = s.raw.copyOf().also { it[it.size - 70] = (it[it.size - 70] + 1).toByte() } // bajt w treści
        assertEquals("rejected:bad_signature", Ingest.accept(tampered, Via.MESH, 1, now, bag, opts).code)

        assertEquals("accepted", ingest(bag, s).code)
        val fakeAck = ev("rogue", "NODE_ACK", now, mapOf("ids" to listOf(s.id8.hexToBytes())))
        assertEquals("rejected:untrusted_node", ingest(bag, fakeAck).code)
        val fakeAssign = ev("rogue", "ASSIGN", now, mapOf("ref" to s.id.hexToBytes(), "team" to ByteArray(32)))
        assertEquals("rejected:untrusted_node", ingest(bag, fakeAssign).code)
        // SOS nie został uciszony
        assertTrue(bag.entries.containsKey(s.id))
        assertTrue(bag.tombstones.isEmpty())
        // limit autora nie liczy odrzuconych podróbek, a zaufany NODE_ACK działa
        val realAck = Codec.createEvent(node, "NODE_ACK", now, mapOf("ids" to listOf(s.id8.hexToBytes())))
        assertEquals("accepted", ingest(bag, realAck).code)
        assertNull(bag.entries[s.id])
        assertEquals(setOf(s.id8), bag.tombstones.keys)
    }

    @Test
    fun `duplikat zapisuje najmniejszą liczbę przeskoków, raw bez zmian po 3 przeskokach`() {
        val original = sos("residentA", now)
        var raw = original.raw
        var hops = 0
        repeat(3) {
            val bag = MemoryBag()
            assertEquals("accepted", Ingest.accept(raw.copyOf(), Via.MESH, hops + 1, now, bag, opts).code)
            val e = bag.get(original.id)!!
            raw = e.raw
            hops = e.hops
        }
        assertEquals(3, hops)
        assertArrayEquals(original.raw, raw)

        val bag = MemoryBag()
        ingest(bag, original, hops = 5)
        assertEquals("duplicate", ingest(bag, original, hops = 2).code)
        assertEquals(2, bag.get(original.id)!!.hops)
        assertEquals("duplicate", ingest(bag, original, hops = 9).code)
        assertEquals(2, bag.get(original.id)!!.hops)
    }

    @Test
    fun `POINT i TEAM nie trafiają do torby telefonu, SURVEY z rannymi podnosi HAZARD`() {
        val bag = MemoryBag()
        assertEquals("ignored", ingest(bag, ev("residentA", "TEAM", now, mapOf("name" to "OSP"))).code)
        val h = hazard("residentA", now - 10)
        ingest(bag, h)
        assertEquals(3, bag.get(h.id)!!.prio)
        ingest(bag, ev("residentB", "SURVEY", now, mapOf("ref" to h.id.hexToBytes(), "injured" to true)))
        assertEquals(1, bag.get(h.id)!!.prio)
    }

    private fun org.json.JSONArray.toList(): List<String> = (0 until length()).map { getString(it) }
}
