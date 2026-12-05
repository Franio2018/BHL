// W-05.8: po lepszym fixie telefon dosyła `LOCATION_UPDATE {ref, pos}` do swoich otwartych SOS i HAZARD
// (MODEL_DANYCH.md, pkt 3). „Lepszy” liczymy promieniem na mapie z LOGIKA.md, pkt 2:
// r = acc + (teraz − fixTs) / 1000 × 1,4 m/s, więc świeży fix 30 m jest lepszy od godzinnego 10 m.
//
// Żeby nie zalać łączy (LoRa, SMS, limit 60 zdarzeń na godzinę od autora w Ingest): nowy fix musi być
// wyraźnie lepszy (o połowę albo o ≥ 50 m), najwyżej jedno uzupełnienie na zgłoszenie na minutę
// i najwyżej 10 na zgłoszenie. Zgłoszenie w oknie „Cofnij” czeka: inaczej po „Cofnij” wyszłoby samo
// uzupełnienie bez zgłoszenia.
package pl.jjboss.iskra.mesh

import kotlin.math.ceil
import kotlin.math.roundToLong

/** Fix GPS w jednostkach z treści zdarzenia: mikrostopnie, metry (w górę), ms. */
data class Fix(val lat: Long, val lon: Long, val acc: Long, val fixTs: Long) {
    fun toPos(): Map<String, Any?> = mapOf("lat" to lat, "lon" to lon, "acc" to acc, "fixTs" to fixTs)

    companion object {
        /** Z wartości z `Location` (stopnie, metry, ms). */
        fun of(latDeg: Double, lonDeg: Double, accM: Double, fixTs: Long) =
            Fix((latDeg * 1e6).roundToLong(), (lonDeg * 1e6).roundToLong(), ceil(accM).toLong().coerceAtLeast(0), fixTs)

        /** `pos` z treści zdarzenia albo null, gdy brak lub zły kształt. */
        fun fromPos(pos: Any?): Fix? {
            val m = pos as? Map<*, *> ?: return null
            val lat = m["lat"] as? Long ?: return null
            val lon = m["lon"] as? Long ?: return null
            val acc = m["acc"] as? Long ?: return null
            val fixTs = m["fixTs"] as? Long ?: return null
            return Fix(lat, lon, acc, fixTs)
        }
    }
}

object LocationPolicy {
    const val SPEED_MM_PER_S = 1_400L // 1,4 m/s: pieszy
    const val MIN_INTERVAL_MS = 60_000L
    const val MAX_UPDATES = 10
    const val MIN_GAIN_M = 50L
    const val MAX_AGE_MS = 24 * 3_600_000L // jak TTL `LOCATION_UPDATE`
    /** Fix gorszy niż to nie mówi nic przydatnego o miejscu (sieć komórkowa z daleka). */
    const val MAX_USEFUL_ACC_M = 2_000L

    private val TYPES = setOf("SOS", "HAZARD")

    /** Promień na mapie w metrach (LOGIKA.md, pkt 2). */
    fun radius(f: Fix, now: Long): Long = f.acc + maxOf(0L, now - f.fixTs) * SPEED_MM_PER_S / 1_000_000L

    /** Czy jest własne otwarte zgłoszenie, któremu lepszy fix może pomóc (wtedy włączamy GPS). */
    fun wanted(bag: Bag, self: String, now: Long): Boolean = open(bag, self, now).isNotEmpty()

    private fun open(bag: Bag, self: String, now: Long): List<BagEntry> {
        val all = bag.all()
        val closed = all.filter { it.author == self && it.type == "CLOSE" }.mapNotNull { it.ref }.toSet()
        val updates = all.filter { it.author == self && it.type == "LOCATION_UPDATE" }.groupingBy { it.ref }.eachCount()
        return all.filter { e ->
            e.own && e.author == self && e.type in TYPES && e.id !in closed && now - e.ts <= MAX_AGE_MS &&
                (updates[e.id] ?: 0) < MAX_UPDATES
        }
    }

    /** Id własnych zgłoszeń, do których trzeba teraz dosłać `LOCATION_UPDATE` z tym fixem. */
    fun targets(bag: Bag, self: String, fix: Fix, now: Long): List<String> {
        if (fix.acc > MAX_USEFUL_ACC_M || fix.fixTs > now + 60_000L) return emptyList()
        val updates = bag.all().filter { it.author == self && it.type == "LOCATION_UPDATE" }.groupBy { it.ref }
        val rNew = radius(fix, now)
        return open(bag, self, now).filter { e ->
            (e.holdUntil ?: 0L) <= now
        }.filter { e ->
            val ups = updates[e.id].orEmpty()
            if (ups.any { now - it.ts < MIN_INTERVAL_MS }) return@filter false
            val known = (listOf(e.event.data["pos"]) + ups.map { it.event.data["pos"] }).mapNotNull(Fix::fromPos)
            val best = known.minOfOrNull { radius(it, now) } ?: return@filter true // bez pozycji: każdy fix pomaga
            rNew * 2 <= best || best - rNew >= MIN_GAIN_M
        }.sortedBy { it.ts }.map { it.id }
    }
}
