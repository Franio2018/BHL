// N-03, W-05.3, W-20.3, W-24.1: PersistentBag ma te same reguły co MemoryBag (kontrakt torby) i po
// „restarcie” (nowa torba na tym samym magazynie) ma ten sam stan: wpisy, „Cofnij”, potwierdzenia,
// nagrobki, „przekazano N”, migawki.
package pl.jjboss.iskra.mesh

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PersistentBagContractTest : BagContractTest() {
    override fun newBag(maxEvents: Int, maxBytes: Int, maxTombstones: Int): Bag = PersistentBag(MemoryBagStore(), maxEvents, maxBytes, maxTombstones)
}

/** Kontrakt także po każdej zmianie przeładowanej z magazynu: reguły nie mogą zależeć od stanu tylko w pamięci. */
class ReloadingBagContractTest : BagContractTest() {
    override fun newBag(maxEvents: Int, maxBytes: Int, maxTombstones: Int): Bag {
        return ReloadEveryRead(MemoryBagStore(), maxEvents, maxBytes, maxTombstones)
    }

    /** Każdy odczyt idzie przez świeżo wczytaną torbę, a zapis przez ostatnią. */
    private class ReloadEveryRead(val store: MemoryBagStore, val a: Int, val b: Int, val c: Int) : Bag {
        private fun fresh() = PersistentBag(store, a, b, c)
        override fun hasTombstone(id8: String) = fresh().hasTombstone(id8)
        override fun get(id: String) = fresh().get(id)
        override fun updateHops(id: String, hops: Int) = fresh().updateHops(id, hops)
        override fun countRecent(author: String, since: Long) = fresh().countRecent(author, since)
        override fun put(entry: BagEntry) = fresh().put(entry)
        override fun hasInjuredSurveyFor(id: String) = fresh().hasInjuredSurveyFor(id)
        override fun setPrio(id: String, prio: Int) = fresh().setPrio(id, prio)
        override fun applyNodeAck(ids8: List<String>, now: Long) = fresh().applyNodeAck(ids8, now)
        override fun all() = fresh().all()
        override fun knows(id8: String) = fresh().knows(id8)
        override fun byId8(id8: String) = fresh().byId8(id8)
        override fun withHold(holdUntil: Long): IngestStore = fresh().withHold(holdUntil)
        override fun undo(id: String, now: Long) = fresh().undo(id, now)
        override fun expire(now: Long) = fresh().expire(now)
        override fun tombstoneCount() = fresh().tombstoneCount()
        override fun markForwarded(id: String, peer: String) = fresh().markForwarded(id, peer)
        override fun forwardedCount(id: String) = fresh().forwardedCount(id)
        override fun acceptSnapshot(raw: ByteArray, trustedNodes: Set<String>, now: Long) = fresh().acceptSnapshot(raw, trustedNodes, now)
        override fun snapshots() = fresh().snapshots()
    }
}

class PersistentBagTest {
    private val t0 = 1_765_004_440_000L
    private val keys = Vectors.keys
    private val node = keys.getValue("node")
    private val me = keys.getValue("residentA")
    private val opts = IngestOptions(trustedNodes = setOf(node.publicKeyHex), self = me.publicKeyHex, limits = null)
    private fun ev(key: KeyPair, type: String, data: Map<String, Any?> = emptyMap(), ts: Long = t0) = Codec.createEvent(key, type, ts, data)

    @Test
    fun `restart - ten sam stan z magazynu, zapis przed powrotem z metody (W-05_3)`() {
        val store = MemoryBagStore()
        val bag = PersistentBag(store)
        val mineSos = ev(me, "SOS", mapOf("battery" to 40L))
        val held = ev(me, "HAZARD", mapOf("category" to "fire"), ts = t0 + 1)
        val foreign = ev(keys.getValue("residentB"), "HAZARD", mapOf("category" to "flood"))
        val acked = ev(keys.getValue("residentC"), "SOS")
        Ingest.accept(mineSos.raw, Via.SELF, 0, t0, bag, opts)
        assertTrue("SOS w magazynie zaraz po accept", mineSos.id in store.entries)
        Ingest.accept(held.raw, Via.SELF, 0, t0, bag.withHold(t0 + 5_000), opts)
        Ingest.accept(foreign.raw, Via.MESH, 3, t0, bag, opts)
        Ingest.accept(foreign.raw, Via.MESH, 1, t0, bag, opts) // mniej przeskoków
        Ingest.accept(acked.raw, Via.MESH, 2, t0, bag, opts)
        Ingest.accept(ev(node, "NODE_ACK", mapOf("ids" to listOf(acked.id8.hexToBytes(), mineSos.id8.hexToBytes()))).raw, Via.NODE, 0, t0, bag, opts)
        bag.markForwarded(mineSos.id, "aa11")
        bag.markForwarded(mineSos.id, "bb22")
        val snap = SignedSnapshot.sign(mapOf("view" to "resident", "points" to emptyList<Any>(), "incidents" to emptyList<Any>()), node, t0)
        assertTrue(bag.acceptSnapshot(snap, setOf(node.publicKeyHex), t0) is SnapshotResult.Ok)

        val again = PersistentBag(store)
        assertEquals(bag.all().map { it.id }, again.all().map { it.id })
        assertEquals(t0 + 5_000, again.get(held.id)!!.holdUntil)
        assertEquals(1, again.get(foreign.id)!!.hops)
        assertEquals(Via.MESH, again.get(foreign.id)!!.via)
        assertEquals(t0, again.get(mineSos.id)!!.deliveredAt)
        assertTrue(again.get(mineSos.id)!!.own)
        assertNull(again.get(acked.id))
        assertTrue("nagrobek po restarcie", again.hasTombstone(acked.id8))
        assertEquals(2, again.forwardedCount(mineSos.id))
        assertEquals(t0, again.snapshots().single().gen)
        assertEquals("stale", again.acceptSnapshot(snap, setOf(node.publicKeyHex), t0).let { (it as SnapshotResult.Rejected).reason })
        // „Cofnij” działa też po restarcie, póki trwa okno
        assertTrue(again.undo(held.id, t0 + 4_000))
        assertFalse(held.id in store.entries)
    }

    @Test
    fun `bez zmian - bez transakcji, wygaśnięcie usuwa z magazynu`() {
        val store = MemoryBagStore()
        val bag = PersistentBag(store)
        val foreign = ev(keys.getValue("residentB"), "HAZARD", mapOf("category" to "flood"))
        Ingest.accept(foreign.raw, Via.MESH, 1, t0, bag, opts)
        val n = store.transactions
        bag.all(); bag.forMesh(t0); bag.knows(foreign.id8); bag.updateHops(foreign.id, 5)
        assertEquals("odczyt i hops większe niż znane nic nie zapisują", n, store.transactions)
        bag.expire(t0 + 24 * Ingest.HOUR_MS)
        assertTrue(store.entries.isEmpty())
    }

    @Test
    fun `uszkodzony wiersz w magazynie jest pomijany i usuwany`() {
        val store = MemoryBagStore()
        store.entries["zly"] = StoredEntry("zly", byteArrayOf(1, 2, 3), 3, 0, "mesh", t0, null, false, false, null, null)
        val bag = PersistentBag(store)
        assertTrue(bag.all().isEmpty())
        assertTrue(store.entries.isEmpty())
    }

    @Test
    fun `błąd zapisu - zmiana pójdzie przy następnym zapisie`() {
        val inner = MemoryBagStore()
        var fail = false
        val store = object : BagStore {
            override fun load() = inner.load()
            override fun apply(changes: BagChanges) {
                if (fail) throw IllegalStateException("dysk pełny")
                inner.apply(changes)
            }
        }
        val bag = PersistentBag(store)
        val a = ev(keys.getValue("residentB"), "HAZARD", mapOf("category" to "flood"))
        val b = ev(keys.getValue("residentC"), "HAZARD", mapOf("category" to "fire"))
        fail = true
        try {
            Ingest.accept(a.raw, Via.MESH, 1, t0, bag, opts)
            throw AssertionError("powinno rzucić")
        } catch (_: IllegalStateException) {
        }
        fail = false
        Ingest.accept(b.raw, Via.MESH, 1, t0, bag, opts)
        assertEquals(setOf(a.id, b.id), inner.entries.keys)
    }
}
