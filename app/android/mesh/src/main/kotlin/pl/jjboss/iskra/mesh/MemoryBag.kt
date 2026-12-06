// Torba w pamięci: wzorcowa implementacja [Bag] (reguły jak core/src/memory-bag.ts + MODEL_DANYCH.md, pkt 6).
// Testy, atrapy, symulator. Na telefonie te same reguły ma torba w Room (`BagContractTest`).
package pl.jjboss.iskra.mesh

class MemoryBag(
    private val maxEvents: Int = Bag.MAX_EVENTS,
    private val maxBytes: Int = Bag.MAX_BYTES,
    private val maxTombstones: Int = Bag.MAX_TOMBSTONES,
) : Bag {
    val entries = LinkedHashMap<String, BagEntry>()
    val tombstones = LinkedHashMap<String, Long>() // id8 → until
    private val forwarded = HashMap<String, MutableSet<String>>() // id → telefony
    private val snaps = LinkedHashMap<String, SnapshotInfo>() // węzeł → najnowsza migawka

    override fun hasTombstone(id8: String) = tombstones.containsKey(id8)
    override fun get(id: String) = entries[id]
    override fun updateHops(id: String, hops: Int) {
        entries[id]?.let { it.hops = minOf(it.hops, hops) }
    }
    override fun countRecent(author: String, since: Long): Pair<Int, Int> {
        var total = 0
        var sos = 0
        for (e in entries.values) if (e.author == author && e.receivedAt >= since) {
            total++
            if (e.type == "SOS") sos++
        }
        return total to sos
    }
    override fun hasInjuredSurveyFor(id: String) =
        entries.values.any { it.type == "SURVEY" && it.ref == id && it.event.data["injured"] == true }
    override fun setPrio(id: String, prio: Int) {
        entries[id]?.prio = prio
    }
    override fun put(entry: BagEntry) {
        entries[entry.id] = entry
        evict()
    }

    override fun applyNodeAck(ids8: List<String>, now: Long) {
        val set = ids8.toSet()
        for (e in entries.values.toList()) {
            if (e.id8 !in set || e.trusted) continue
            if (e.own) {
                if (e.deliveredAt == null) e.deliveredAt = now
            } else {
                entries.remove(e.id)
                forwarded.remove(e.id)
                addTombstone(e.id8, now + Ingest.TOMBSTONE_MS)
            }
        }
    }

    private fun addTombstone(id8: String, until: Long) {
        tombstones[id8] = until
        if (tombstones.size > maxTombstones) {
            // najpierw te, które i tak wygasną najwcześniej
            val drop = tombstones.entries.sortedBy { it.value }.take(tombstones.size - maxTombstones).map { it.key }
            drop.forEach { tombstones.remove(it) }
        }
    }

    override fun expire(now: Long) {
        entries.values.removeIf {
            if (it.own) it.deliveredAt != null && it.deliveredAt!! + Bag.OWN_DELIVERED_KEEP_MS <= now
            else it.expiresAt != null && it.expiresAt <= now
        }
        forwarded.keys.retainAll(entries.keys)
        tombstones.values.removeIf { it <= now }
    }

    /** Limity torby: najpierw cudze o najniższym priorytecie, potem najstarsze. SOS i własne zostają (W-20.3). */
    private fun evict() {
        var bytes = entries.values.sumOf { it.raw.size }
        if (entries.size <= maxEvents && bytes <= maxBytes) return
        val victims = entries.values.filter { !it.own && it.type != "SOS" }
            .sortedWith(compareBy<BagEntry>({ -it.prio }, { it.ts }, { it.id }))
        for (v in victims) {
            if (entries.size <= maxEvents && bytes <= maxBytes) break
            entries.remove(v.id)
            forwarded.remove(v.id)
            bytes -= v.raw.size
        }
    }

    override fun all(): List<BagEntry> = Prioritize.order(entries.values.map { it.event }).map { entries.getValue(it.id) }

    override fun knows(id8: String) = hasTombstone(id8) || entries.values.any { it.id8 == id8 }
    override fun byId8(id8: String) = entries.values.firstOrNull { it.id8 == id8 }

    override fun withHold(holdUntil: Long): IngestStore = object : IngestStore by this {
        override fun put(entry: BagEntry) {
            entry.holdUntil = holdUntil
            this@MemoryBag.put(entry)
        }
    }

    override fun undo(id: String, now: Long): Boolean {
        val e = entries[id] ?: return false
        val h = e.holdUntil
        if (!e.own || h == null || h <= now) return false
        entries.remove(id)
        forwarded.remove(id)
        return true
    }

    override fun tombstoneCount() = tombstones.size

    override fun markForwarded(id: String, peer: String) {
        val e = entries[id] ?: return
        if (e.own) forwarded.getOrPut(id) { HashSet() }.add(peer)
    }

    override fun forwardedCount(id: String) = forwarded[id]?.size ?: 0

    override fun acceptSnapshot(raw: ByteArray, trustedNodes: Set<String>, now: Long): SnapshotResult {
        val peek = SignedSnapshot.verify(raw, trustedNodes, now)
        if (peek !is SnapshotResult.Ok) return peek
        val s = peek.snapshot
        val cur = snaps[s.node]
        if (cur != null && s.gen <= cur.gen) return SnapshotResult.Rejected("stale")
        snaps[s.node] = s
        if (s.acked.isNotEmpty()) applyNodeAck(s.acked, now)
        return peek
    }

    override fun snapshots(): List<SnapshotInfo> = snaps.values.sortedByDescending { it.gen }

    /** Komu przekazano własne zdarzenia (id → telefony): do zapisu przez [PersistentBag]. */
    fun forwardedMap(): Map<String, Set<String>> = forwarded

    /**
     * Stan wczytany z trwałego magazynu ([PersistentBag]): bez Ingestu i bez limitów, bo te zdarzenia
     * już raz przez nie przeszły. Zastępuje cały obecny stan.
     */
    fun restore(entries: List<BagEntry>, tombstones: Map<String, Long>, forwarded: Map<String, Set<String>>, snapshots: List<SnapshotInfo>) {
        this.entries.clear()
        for (e in entries) this.entries[e.id] = e
        this.tombstones.clear()
        this.tombstones.putAll(tombstones)
        this.forwarded.clear()
        for ((id, peers) in forwarded) if (id in this.entries) this.forwarded[id] = peers.toHashSet()
        snaps.clear()
        for (s in snapshots) {
            val cur = snaps[s.node]
            if (cur == null || s.gen > cur.gen) snaps[s.node] = s
        }
    }

    /** Zgodność z testami Ingest: kolejność bez okna „Cofnij”. */
    fun ordered(): List<BagEntry> = all()
    fun forNode(): List<BagEntry> = all().filter { !it.trusted }
}
