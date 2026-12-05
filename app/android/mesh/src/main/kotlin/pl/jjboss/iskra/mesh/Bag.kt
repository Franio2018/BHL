// Torba telefonu (MODEL_DANYCH.md, pkt 4 i 6). Interfejs dla `GossipSession`, łączy i wtyczki `Mesh`;
// implementacje: [MemoryBag] (testy, atrapy) i torba w Room w `:app`. Obie przechodzą ten sam zestaw
// testów kontraktu (`BagContractTest`), żeby Room nie miał innych reguł niż logika.
package pl.jjboss.iskra.mesh

interface Bag : IngestStore {
    companion object {
        const val MAX_EVENTS = 500
        const val MAX_BYTES = 1_000_000

        /** Zdarzeń z tyloma przeskokami nie rozsyłamy dalej (PROTOKOL_MESH.md, pkt 4; W-J1.8). */
        const val MAX_FORWARD_HOPS = 32

        /** Limit nagrobków (W-24.1): 8 B każdy, razem ~160 KB. */
        const val MAX_TOMBSTONES = 20_000

        /** Własne potwierdzone zostają tyle dla UI, potem znikają (MODEL_DANYCH.md, pkt 6). */
        const val OWN_DELIVERED_KEEP_MS = 7 * 24 * Ingest.HOUR_MS
    }

    /** Wszystkie wpisy (także wstrzymane przez „Cofnij”), w kolejności wysyłki. */
    fun all(): List<BagEntry>

    /** Do rozsyłania teraz: bez wstrzymanych (`holdUntil` > now), w kolejności `prioritize`. */
    fun ordered(now: Long): List<BagEntry> = all().filter { it.holdUntil.let { h -> h == null || h <= now } }

    /** Do plotki: jak [ordered], bez zdarzeń po ≥ 32 przeskokach (przechowujemy je i oddajemy węzłowi). */
    fun forMesh(now: Long): List<BagEntry> = ordered(now).filter { it.hops < MAX_FORWARD_HOPS }

    /** Co oddać węzłowi: bez zdarzeń zaufanych węzłów (MODEL_DANYCH.md, pkt 4, reguła 1; W-17.4). */
    fun forNode(now: Long): List<BagEntry> = ordered(now).filter { !it.trusted }

    /** Znamy to krótkie id (w torbie albo w nagrobkach): nie prosimy o nie w `want`. */
    fun knows(id8: String): Boolean

    fun byId8(id8: String): BagEntry?

    /** Widok, który zapisuje własne zdarzenie od razu z oknem „Cofnij” (jeden zapis: plotka nie zobaczy go wcześniej). */
    fun withHold(holdUntil: Long): IngestStore

    /** „Cofnij”: usuwa własne zdarzenie, póki trwa `holdUntil`. Po czasie `false`. */
    fun undo(id: String, now: Long): Boolean

    /** Cudze po TTL, własne 7 dni po potwierdzeniu, nagrobki po 48 h. */
    fun expire(now: Long)

    fun tombstoneCount(): Int

    /**
     * Własne zdarzenie wysłane telefonowi `peer` (W-06.7). `peer` to identyfikator sesji z `endpointInfo`
     * (PROTOKOL_MESH.md, pkt 2), nie `endpointId` Nearby, który zmienia się przy każdym połączeniu.
     */
    fun markForwarded(id: String, peer: String)

    /** „Przekazano N telefonom”: ilu różnym telefonom wysłaliśmy to własne zdarzenie. */
    fun forwardedCount(id: String): Int

    /**
     * Migawka z węzła albo od sąsiada (W-J1.6): zaufany węzeł, podpis, tylko nowsza `gen` niż znana od tego
     * węzła. `acked` czyści torbę jak `NODE_ACK`. Trzymamy najnowszą migawkę każdego węzła.
     */
    fun acceptSnapshot(raw: ByteArray, trustedNodes: Set<String>, now: Long): SnapshotResult

    /** Najnowsze migawki (po jednej od węzła): do `hello.snaps`, ramek `snap` i UI. */
    fun snapshots(): List<SnapshotInfo>

    /** „Niosę N (k SOS)”: niepotwierdzone, bez zdarzeń zaufanych węzłów (MODEL_DANYCH.md, pkt 4, reguła 2). */
    fun carrying(): Pair<Int, Int> {
        val list = all().filter { !it.trusted && it.deliveredAt == null }
        return list.size to list.count { it.type == "SOS" }
    }
}
