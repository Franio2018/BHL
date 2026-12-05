// Kolejność wysyłki (LOGIKA.md, pkt 1; W-21.1). Kopia core/src/prioritize.ts, sprawdzana wektorem prioritize.json.
//   0: SOS, SURVEY.injured, NODE_ACK, ASSIGN   1: HAZARD z rannymi, CLOSE   2: STOCK_DELTA, POINT_STATUS, SURVEY
//   3: HAZARD, LOCATION_UPDATE (dziedziczy klasę `ref`, jeśli wyższa)   4: reszta. W klasie: ts, potem id.
package pl.jjboss.iskra.mesh

object Prioritize {
    fun injuredRefs(events: Iterable<Event>): Set<String> =
        events.filter { it.type == "SURVEY" && it.data["injured"] == true }.mapNotNull { it.ref }.toSet()

    private fun baseClass(e: Event, injured: Set<String>): Int = when (e.type) {
        "SOS", "NODE_ACK", "ASSIGN" -> 0
        "SURVEY" -> if (e.data["injured"] == true) 0 else 2
        "HAZARD" -> if (e.id in injured) 1 else 3
        "CLOSE" -> 1
        "STOCK_DELTA", "POINT_STATUS" -> 2
        "LOCATION_UPDATE" -> 3
        else -> 4
    }

    /** Klasy dla `events`; `context` to dodatkowe zdarzenia (np. cała torba), z których bierzemy SURVEY i `ref`. */
    fun classes(events: List<Event>, context: List<Event> = emptyList()): Map<String, Int> {
        val all = events + context
        val injured = injuredRefs(all)
        val byId = all.associateBy { it.id }
        return events.associate { e ->
            var c = baseClass(e, injured)
            if (e.type == "LOCATION_UPDATE") {
                val ref = e.ref?.let { byId[it] }
                if (ref != null && ref.type != "LOCATION_UPDATE") c = minOf(c, baseClass(ref, injured))
            }
            e.id to c
        }
    }

    fun classOf(e: Event, context: List<Event> = emptyList()): Int = classes(listOf(e), context).getValue(e.id)

    fun order(events: List<Event>, context: List<Event> = emptyList()): List<Event> {
        val cls = classes(events, context)
        return events.sortedWith(compareBy<Event>({ cls.getValue(it.id) }, { it.ts }, { it.id }))
    }
}
