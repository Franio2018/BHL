// Trwała torba telefonu (N-03, W-20.3, W-24.1, W-05.3): reguły liczy [MemoryBag] (ten sam kontrakt,
// `BagContractTest`), a każda zmiana stanu trafia do [BagStore] w jednej transakcji, zanim metoda wróci.
// Dzięki temu „zapis do torby przed pokazaniem sukcesu” (CLAUDE.md) i Room nie ma własnych reguł.
// Na telefonie [BagStore] to Room (`:app`, `RoomBagStore`); w testach [MemoryBagStore].
//
// Torba jest mała (≤ 500 zdarzeń, ≤ 1 MB, ≤ 20 000 nagrobków), więc po każdej zmianie porównujemy cały stan
// z ostatnio zapisanym i wysyłamy tylko różnice. Wywołania z jednego wątku (wykonawca MeshService).
package pl.jjboss.iskra.mesh

/** Wiersz torby: `raw` i pola lokalne. `Event` liczymy z `raw` przy wczytaniu (bez ponownego kodowania). */
class StoredEntry(
    val id: String,
    val raw: ByteArray,
    val prio: Int,
    val hops: Int,
    val via: String,
    val receivedAt: Long,
    val expiresAt: Long?,
    val own: Boolean,
    val trusted: Boolean,
    val holdUntil: Long?,
    val deliveredAt: Long?,
)

class StoredSnapshot(val node: String, val gen: Long, val raw: ByteArray)

/** Cały stan torby z magazynu. */
class StoredBag(
    val entries: List<StoredEntry> = emptyList(),
    val tombstones: Map<String, Long> = emptyMap(),
    val forwarded: List<Pair<String, String>> = emptyList(), // (id, telefon)
    val snapshots: List<StoredSnapshot> = emptyList(),
)

/** Różnice do zapisania w jednej transakcji. */
class BagChanges(
    val upserts: List<StoredEntry>,
    val deletes: List<String>,
    val tombstoneUpserts: Map<String, Long>,
    val tombstoneDeletes: List<String>,
    val forwardedAdds: List<Pair<String, String>>,
    /** Usuwa wszystkie wiersze „przekazano” dla tych id. */
    val forwardedDeletes: List<String>,
    val snapshotUpserts: List<StoredSnapshot>,
    val snapshotDeletes: List<String>,
) {
    val isEmpty: Boolean
        get() = upserts.isEmpty() && deletes.isEmpty() && tombstoneUpserts.isEmpty() && tombstoneDeletes.isEmpty() &&
            forwardedAdds.isEmpty() && forwardedDeletes.isEmpty() && snapshotUpserts.isEmpty() && snapshotDeletes.isEmpty()
}

/** Trwały magazyn torby. [apply] musi być atomowe (transakcja). */
interface BagStore {
    fun load(): StoredBag
    fun apply(changes: BagChanges)
}

/** Magazyn w pamięci: testy i symulator. Liczy zapisy, żeby test widział, że zmiana poszła do magazynu. */
class MemoryBagStore : BagStore {
    val entries = LinkedHashMap<String, StoredEntry>()
    val tombstones = LinkedHashMap<String, Long>()
    val forwarded = LinkedHashSet<Pair<String, String>>()
    val snapshots = LinkedHashMap<String, StoredSnapshot>()
    var transactions = 0
        private set

    override fun load() = StoredBag(entries.values.toList(), LinkedHashMap(tombstones), forwarded.toList(), snapshots.values.toList())

    override fun apply(changes: BagChanges) {
        transactions++
        changes.deletes.forEach { entries.remove(it) }
        changes.upserts.forEach { entries[it.id] = it }
        changes.tombstoneDeletes.forEach { tombstones.remove(it) }
        tombstones.putAll(changes.tombstoneUpserts)
        forwarded.removeAll { it.first in changes.forwardedDeletes }
        forwarded.addAll(changes.forwardedAdds)
        changes.snapshotDeletes.forEach { snapshots.remove(it) }
        changes.snapshotUpserts.forEach { snapshots[it.node] = it }
    }
}

class PersistentBag(
    private val store: BagStore,
    maxEvents: Int = Bag.MAX_EVENTS,
    maxBytes: Int = Bag.MAX_BYTES,
    maxTombstones: Int = Bag.MAX_TOMBSTONES,
    private val log: (String) -> Unit = {},
) : Bag {
    private val mem = MemoryBag(maxEvents, maxBytes, maxTombstones)

    /** Ostatnio zapisany stan: odcisk wpisu (pola zmienne) i reszta. */
    private val savedEntries = HashMap<String, List<Any?>>()
    private val savedTombstones = HashMap<String, Long>()
    private val savedForwarded = HashMap<String, Set<String>>()
    private val savedSnaps = HashMap<String, Long>() // węzeł → gen

    init {
        val s = store.load()
        val entries = s.entries.mapNotNull { r ->
            val event = try {
                Codec.decodeWire(r.raw)
            } catch (e: DecodeException) {
                log("pomijam uszkodzony wpis torby ${r.id.take(16)}: ${e.message}")
                return@mapNotNull null
            }
            if (event.id != r.id) return@mapNotNull null
            BagEntry(
                event = event, prio = r.prio, hops = r.hops,
                via = Via.entries.firstOrNull { it.code == r.via } ?: Via.MESH,
                receivedAt = r.receivedAt, expiresAt = r.expiresAt, own = r.own, trusted = r.trusted,
                holdUntil = r.holdUntil, deliveredAt = r.deliveredAt,
            )
        }
        val snaps = s.snapshots.mapNotNull { runCatching { SignedSnapshot.decode(it.raw).first }.getOrNull() }
        val fwd = HashMap<String, MutableSet<String>>()
        for ((id, peer) in s.forwarded) fwd.getOrPut(id) { HashSet() }.add(peer)
        mem.restore(entries, s.tombstones, fwd, snaps)
        // stan po wczytaniu = zapisany (wiersze, których nie dało się odczytać, usunie pierwszy flush)
        for (r in s.entries) savedEntries[r.id] = listOf(r.prio, r.hops, r.holdUntil, r.deliveredAt)
        savedTombstones.putAll(s.tombstones)
        for ((id, peers) in fwd) savedForwarded[id] = HashSet(peers)
        for (sn in s.snapshots) savedSnaps[sn.node] = sn.gen
        flush()
    }

    private fun fingerprint(e: BagEntry): List<Any?> = listOf(e.prio, e.hops, e.holdUntil, e.deliveredAt)

    private fun stored(e: BagEntry) = StoredEntry(
        e.id, e.raw, e.prio, e.hops, e.via.code, e.receivedAt, e.expiresAt, e.own, e.trusted, e.holdUntil, e.deliveredAt,
    )

    /** Zapisuje różnice między torbą w pamięci a magazynem. Wołane po każdej zmianie. */
    private fun flush() {
        val upserts = ArrayList<StoredEntry>()
        for (e in mem.entries.values) {
            val fp = fingerprint(e)
            if (savedEntries[e.id] != fp) upserts += stored(e)
        }
        val deletes = savedEntries.keys.filter { it !in mem.entries }

        val tUp = HashMap<String, Long>()
        for ((k, v) in mem.tombstones) if (savedTombstones[k] != v) tUp[k] = v
        val tDel = savedTombstones.keys.filter { it !in mem.tombstones }

        val fwdNow = mem.forwardedMap()
        val fAdd = ArrayList<Pair<String, String>>()
        for ((id, peers) in fwdNow) {
            val before = savedForwarded[id].orEmpty()
            for (p in peers) if (p !in before) fAdd += id to p
        }
        val fDel = savedForwarded.keys.filter { it !in fwdNow }

        val snapsNow = mem.snapshots().associateBy { it.node }
        val sUp = snapsNow.values.filter { savedSnaps[it.node] != it.gen }.map { StoredSnapshot(it.node, it.gen, it.raw) }
        val sDel = savedSnaps.keys.filter { it !in snapsNow }

        val ch = BagChanges(upserts, deletes, tUp, tDel, fAdd, fDel, sUp, sDel)
        if (ch.isEmpty) return
        store.apply(ch) // wyjątek → stan w pamięci zostaje „niezapisany” i pójdzie przy następnej zmianie

        for (u in upserts) savedEntries[u.id] = listOf(u.prio, u.hops, u.holdUntil, u.deliveredAt)
        deletes.forEach { savedEntries.remove(it) }
        savedTombstones.putAll(tUp)
        tDel.forEach { savedTombstones.remove(it) }
        fDel.forEach { savedForwarded.remove(it) }
        for ((id, p) in fAdd) savedForwarded[id] = savedForwarded[id].orEmpty() + p
        for (s in sUp) savedSnaps[s.node] = s.gen
        sDel.forEach { savedSnaps.remove(it) }
    }

    private inline fun <T> write(block: () -> T): T = block().also { flush() }

    // ── IngestStore ──
    override fun hasTombstone(id8: String) = mem.hasTombstone(id8)
    override fun get(id: String) = mem.get(id)
    override fun updateHops(id: String, hops: Int) = write { mem.updateHops(id, hops) }
    override fun countRecent(author: String, since: Long) = mem.countRecent(author, since)
    override fun put(entry: BagEntry) = write { mem.put(entry) }
    override fun hasInjuredSurveyFor(id: String) = mem.hasInjuredSurveyFor(id)
    override fun setPrio(id: String, prio: Int) = write { mem.setPrio(id, prio) }
    override fun applyNodeAck(ids8: List<String>, now: Long) = write { mem.applyNodeAck(ids8, now) }

    // ── Bag ──
    override fun all() = mem.all()
    override fun knows(id8: String) = mem.knows(id8)
    override fun byId8(id8: String) = mem.byId8(id8)
    override fun withHold(holdUntil: Long): IngestStore = object : IngestStore by this {
        override fun put(entry: BagEntry) {
            entry.holdUntil = holdUntil
            this@PersistentBag.put(entry)
        }
    }
    override fun undo(id: String, now: Long) = write { mem.undo(id, now) }
    override fun expire(now: Long) = write { mem.expire(now) }
    override fun tombstoneCount() = mem.tombstoneCount()
    override fun markForwarded(id: String, peer: String) = write { mem.markForwarded(id, peer) }
    override fun forwardedCount(id: String) = mem.forwardedCount(id)
    override fun acceptSnapshot(raw: ByteArray, trustedNodes: Set<String>, now: Long) = write { mem.acceptSnapshot(raw, trustedNodes, now) }
    override fun snapshots() = mem.snapshots()
}
