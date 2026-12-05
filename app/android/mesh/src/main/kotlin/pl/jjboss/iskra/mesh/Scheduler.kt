// Tryby pracy radia (PROTOKOL_MESH.md, pkt 5; N-09, W-46.1). Czysta logika: dostaje zegar, baterię i stan
// torby, zwraca tryb i to, czy teraz ogłaszać i szukać. MeshService woła [Scheduler.update] co sekundę
// (i po każdej zmianie torby) i przełącza Nearby tylko wtedy, gdy zmieni się [Radio].
//
//   Aktywny   ogłasza i szuka stale         nowe niepotwierdzone zdarzenie (≤ 10 min), własne SOS, ekran
//   Czuwanie  ogłasza stale, szuka 10 s / 60 s   domyślnie
//   Oszczędny ogłasza 10 s / 60 s, nie szuka     bateria < 15% i brak własnego niepotwierdzonego SOS
//   Latarnia  jak aktywny (+ latarnia BLE w P1)  własne niepotwierdzone SOS i nikogo obok od 2 min
//
// Decyzja (do potwierdzenia w zespole): własne niepotwierdzone SOS trzyma telefon w trybie aktywnym aż do
// `NODE_ACK`, nie tylko przez 10 min; bez tego SOS z rana czekałby na sąsiada w czuwaniu.
package pl.jjboss.iskra.mesh

enum class MeshMode(val code: String, val label: String) {
    ACTIVE("active", "aktywny"),
    STANDBY("standby", "czuwanie"),
    SAVER("saver", "oszczędny"),
    BEACON("beacon", "latarnia"),
}

/** Co robi radio teraz i kiedy najpóźniej sprawdzić ponownie. */
data class Radio(val advertise: Boolean, val discover: Boolean, val nextChangeAt: Long)

/** Stan potrzebny do wyboru trybu. [SchedulerInput.from] liczy go z torby. */
data class SchedulerInput(
    val now: Long,
    /** Aplikacja na ekranie. */
    val foreground: Boolean,
    /** Bateria w %, `null` = nie wiadomo (jak pełna). */
    val battery: Int?,
    /** Własne SOS bez `NODE_ACK`. */
    val ownUnackedSos: Boolean,
    /** Najnowszy `receivedAt` niepotwierdzonego zdarzenia albo dowolnego nowego zdarzenia w torbie. */
    val lastNewEventAt: Long?,
    /** Ostatnia chwila, gdy mieliśmy połączonego sąsiada albo ktoś był w zasięgu. */
    val lastPeerAt: Long?,
) {
    companion object {
        fun from(bag: Bag, now: Long, foreground: Boolean, battery: Int?, lastPeerAt: Long?): SchedulerInput {
            val all = bag.all()
            val ownSos = all.any { it.own && it.type == "SOS" && it.deliveredAt == null }
            // „nowe”: niepotwierdzone (własne i cudze) oraz świeże od węzła (ASSIGN, NODE_ACK) — te ostatnie
            // też włączają tryb aktywny na 10 min (PROTOKOL_MESH.md, pkt 5), ale nie dłużej
            val last = all.filter { it.trusted || it.deliveredAt == null }.maxOfOrNull { it.receivedAt }
            return SchedulerInput(now, foreground, battery, ownSos, last, lastPeerAt)
        }
    }
}

class Scheduler(
    /** Losowe przesunięcie cyklu (ms), żeby telefony w pokoju nie szukały w tej samej chwili. */
    private val phase: Long = 0,
) {
    companion object {
        const val ACTIVE_AFTER_NEW_MS = 10 * 60_000L
        const val CYCLE_MS = 60_000L
        const val WINDOW_MS = 10_000L
        const val BEACON_AFTER_ALONE_MS = 2 * 60_000L
        const val BEACON_LOW_CYCLE_MS = 30_000L
        const val SAVER_BATTERY = 15
        const val BEACON_LOW_BATTERY = 30
    }

    var mode: MeshMode = MeshMode.STANDBY
        private set

    fun modeFor(i: SchedulerInput): MeshMode {
        val battery = i.battery ?: 100
        if (i.ownUnackedSos) {
            val alone = i.lastPeerAt == null || i.now - i.lastPeerAt >= BEACON_AFTER_ALONE_MS
            return if (alone) MeshMode.BEACON else MeshMode.ACTIVE
        }
        if (i.foreground) return MeshMode.ACTIVE
        if (battery < SAVER_BATTERY) return MeshMode.SAVER
        if (i.lastNewEventAt != null && i.now - i.lastNewEventAt < ACTIVE_AFTER_NEW_MS) return MeshMode.ACTIVE
        return MeshMode.STANDBY
    }

    /** Okno „włączone” cyklu: `on` ms co `cycle` ms. Zwraca (czy włączone, kiedy zmiana). */
    private fun window(now: Long, on: Long, cycle: Long): Pair<Boolean, Long> {
        val t = Math.floorMod(now - phase, cycle)
        return if (t < on) true to now + (on - t) else false to now + (cycle - t)
    }

    fun radio(mode: MeshMode, i: SchedulerInput): Radio {
        val now = i.now
        val far = now + CYCLE_MS
        return when (mode) {
            MeshMode.ACTIVE -> Radio(true, true, far)
            MeshMode.STANDBY -> window(now, WINDOW_MS, CYCLE_MS).let { (on, next) -> Radio(true, on, next) }
            MeshMode.SAVER -> window(now, WINDOW_MS, CYCLE_MS).let { (on, next) -> Radio(on, false, next) }
            MeshMode.BEACON ->
                if ((i.battery ?: 100) < BEACON_LOW_BATTERY) window(now, WINDOW_MS, BEACON_LOW_CYCLE_MS).let { (on, next) -> Radio(true, on, next) }
                else Radio(true, true, far)
        }
    }

    /** Wybiera tryb i stan radia. */
    fun update(i: SchedulerInput): Radio {
        mode = modeFor(i)
        return radio(mode, i)
    }
}
