// Typy zdarzeń i kody na łączu (MODEL_DANYCH.md, pkt 2–3; odpowiednik core/src/events.ts).
// Kodów nie zmieniamy i nie używamy ponownie. Nieznany typ ma nazwę `UNKNOWN_<kod>`: telefon go niesie.
package pl.jjboss.iskra.mesh

object EventTypes {
    const val FORMAT_VERSION = 1

    val CODES: Map<String, Int> = linkedMapOf(
        "POINT" to 1,
        "SOS" to 2,
        "HAZARD" to 3,
        "SURVEY" to 4,
        "LOCATION_UPDATE" to 5,
        "CLOSE" to 6,
        "NODE_ACK" to 7,
        "STOCK_DELTA" to 8,
        "POINT_STATUS" to 9,
        "TEAM" to 10,
        "ASSIGN" to 11,
        "CONFIRM" to 12,
        "DENY" to 13,
        "HEARTBEAT" to 14,
        "TASK_STATUS" to 15,
        "NODE_CERT" to 16,
        "PROXIMITY_FIX" to 17,
    )
    private val NAMES: Map<Int, String> = CODES.entries.associate { (k, v) -> v to k }

    fun name(code: Int): String = NAMES[code] ?: "UNKNOWN_$code"

    fun code(type: String): Int =
        CODES[type] ?: Regex("^UNKNOWN_(\\d+)$").find(type)?.groupValues?.get(1)?.toInt()
            ?: throw IllegalArgumentException("nieznany typ: $type")

    /** Przyjmowane tylko od zaufanych węzłów (MODEL_DANYCH.md, pkt 4). */
    val TRUSTED_ONLY = setOf("NODE_ACK", "ASSIGN")

    /** Dane startowe (klucz „seed”): nie trafiają do torby telefonu. */
    val SEED_ONLY = setOf("POINT", "TEAM")
}

/** Widok zdekodowanego zdarzenia. Dalej wysyłamy tylko [raw], dokładnie te bajty, które przyszły. */
class Event(
    val id: String, // hex 64 = SHA-256(body)
    val v: Long,
    val t: Int,
    val type: String,
    val author: String, // hex 64
    val ts: Long,
    val data: Map<String, Any?>,
    val sig: String, // hex 128
    val raw: ByteArray,
) {
    val id8: String get() = id.substring(0, 16)

    /** `d.ref` (32 B) jako hex, jeśli jest. */
    val ref: String? get() = (data["ref"] as? ByteArray)?.takeIf { it.size == 32 }?.toHex()

    override fun toString(): String = "Event($type ${id8}, ts=$ts)"
}
