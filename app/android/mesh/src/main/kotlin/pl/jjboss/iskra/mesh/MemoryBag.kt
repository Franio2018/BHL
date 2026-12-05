// Torba w pamięci: wzorcowa implementacja [IngestStore] (kopia core/src/memory-bag.ts), testy i atrapy.
// Torba w Room na telefonie trzyma się tych samych reguł (MODEL_DANYCH.md, pkt 4 i 6).
package pl.jjboss.iskra.mesh

class MemoryBag(private val maxEvents: Int = BAG_MAX_EVENTS, private val maxBytes: Int = BAG_MAX_BYTES) : IngestStore {
    companion object {
        const val BAG_MAX_EVENTS = 500
        const val BAG_MAX_BYTES = 1_000_000
    }

    val entries = LinkedHashMap<String, BagEntry>()
    val tombstones = LinkedHashMap<String, Long>() // id8 → until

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
                tombstones[e.id8] = now + Ingest.TOMBSTONE_MS
            }
        }
    }

    /** Usuwa przeterminowane wpisy i nagrobki. */
    fun expire(now: Long) {
        entries.values.removeIf { !it.own && it.expiresAt != null && it.expiresAt <= now }
        tombstones.values.removeIf { it <= now }
    }

    /** Limity torby: najpierw cudze o najniższym priorytecie, potem najstarsze. SOS i własne zostają. */
    private fun evict() {
        var bytes = entries.values.sumOf { it.raw.size }
        if (entries.size <= maxEvents && bytes <= maxBytes) return
        val victims = entries.values.filter { !it.own && it.type != "SOS" }
            .sortedWith(compareBy<BagEntry>({ -it.prio }, { it.ts }, { it.id }))
        for (v in victims) {
            if (entries.size <= maxEvents && bytes <= maxBytes) break
            entries.remove(v.id)
            bytes -= v.raw.size
        }
    }

    /** Do rozsyłania, w kolejności wysyłki (bez wstrzymanych przez „Cofnij”, jeśli podano `now`). */
    fun ordered(now: Long? = null): List<BagEntry> {
        val list = entries.values.filter { now == null || it.holdUntil == null || it.holdUntil!! <= now }
        return Prioritize.order(list.map { it.event }).map { entries.getValue(it.id) }
    }

    /** Co oddać węzłowi: bez zdarzeń zaufanych węzłów (MODEL_DANYCH.md, pkt 4, reguła 1). */
    fun forNode(now: Long? = null): List<BagEntry> = ordered(now).filter { !it.trusted }
}
