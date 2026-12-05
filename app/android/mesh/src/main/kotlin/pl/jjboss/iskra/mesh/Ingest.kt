// Jedna ścieżka przyjmowania zdarzeń (PROTOKOL_MESH.md, pkt 7; odpowiednik core/src/ingest.ts).
// Każde łącze telefonu (mesh, węzeł, LoRa, SMS, latarnia) przyjmuje zdarzenia tylko przez `Ingest.accept`.
//
//   rozmiar → dekodowanie → nagrobek (po cichu) → duplikat (hops = min) → wersja → podpis → ts
//   → NODE_ACK/ASSIGN tylko od zaufanych → POINT/TEAM nie do torby → limity autora → zapis
//
// Zaufanie sprawdzamy PRZED limitami (W-55.3): zaufany węzeł i własne zdarzenia nie mają limitów.
package pl.jjboss.iskra.mesh

enum class Via(val code: String) { SELF("self"), MESH("mesh"), NODE("node"), LORA("lora"), SMS("sms"), BEACON("beacon") }

/** Wpis w torbie. Pola lokalne (`hops`, `via`, czasy) są poza podpisem. */
class BagEntry(
    val event: Event,
    var prio: Int,
    var hops: Int,
    val via: Via,
    val receivedAt: Long,
    val expiresAt: Long?, // null = do potwierdzenia
    val own: Boolean,
    val trusted: Boolean, // od zaufanego węzła: nie wraca do węzła, nie jest „niepotwierdzone”
    var holdUntil: Long? = null, // własne: okno „Cofnij”
    var deliveredAt: Long? = null, // własne, potwierdzone przez węzeł
) {
    val id: String get() = event.id
    val id8: String get() = event.id8
    val raw: ByteArray get() = event.raw
    val type: String get() = event.type
    val author: String get() = event.author
    val ts: Long get() = event.ts
    val ref: String? get() = event.ref
}

/** Magazyn pod Ingestem: [MemoryBag] w testach, torba w Room na telefonie. */
interface IngestStore {
    fun hasTombstone(id8: String): Boolean
    fun get(id: String): BagEntry?
    fun updateHops(id: String, hops: Int)
    /** Ile zdarzeń (i ile SOS) autora przyjęto od `since` (po `receivedAt`). */
    fun countRecent(author: String, since: Long): Pair<Int, Int>
    fun put(entry: BagEntry)
    /** Czy jest `SURVEY {injured: true}` z `ref` do tego id. */
    fun hasInjuredSurveyFor(id: String): Boolean
    fun setPrio(id: String, prio: Int)
    /** Cudze potwierdzone → usuń i nagrobek 48 h; własne → `deliveredAt`. */
    fun applyNodeAck(ids8: List<String>, now: Long)
}

data class IngestLimits(val perHour: Int = 60, val sosPerHour: Int = 5)

class IngestOptions(
    /** Klucze publiczne (hex) zaufanych węzłów z `seed/nodes.json`. */
    trustedNodes: Set<String>,
    /** Mój klucz publiczny (hex): własne bez limitów, `own = true`. */
    val self: String? = null,
    /** `null` wyłącza limity autora. */
    val limits: IngestLimits? = IngestLimits(),
) {
    val trustedNodes: Set<String> = trustedNodes.map { it.lowercase() }.toSet()
}

sealed class IngestResult {
    /** Kod jak w ack.json: `accepted`, `duplicate`, `tombstone`, `ignored`, `rejected:<powód>`. */
    abstract val code: String

    class Accepted(val event: Event, val entry: BagEntry) : IngestResult() {
        override val code get() = "accepted"
    }
    class Duplicate(val id: String) : IngestResult() {
        override val code get() = "duplicate"
    }
    class Tombstone(val id: String) : IngestResult() {
        override val code get() = "tombstone"
    }
    class Ignored(val event: Event) : IngestResult() {
        override val code get() = "ignored"
    }
    class Rejected(val reason: RejectReason, val detail: String? = null, val event: Event? = null) : IngestResult() {
        override val code get() = "rejected:${reason.code}"
    }
}

object Ingest {
    const val HOUR_MS = 3_600_000L
    const val TOMBSTONE_MS = 48 * HOUR_MS

    /** TTL w torbie telefonu; null = do potwierdzenia (MODEL_DANYCH.md, pkt 6). */
    fun bagTtl(type: String): Long? = when (type) {
        "SOS", "SURVEY" -> null
        "NODE_ACK" -> 48 * HOUR_MS
        else -> 24 * HOUR_MS
    }

    /** Krótkie id (hex 16) potwierdzone przez `NODE_ACK`. */
    fun ackedIds(ack: Event): List<String> =
        (ack.data["ids"] as? List<*>).orEmpty().filterIsInstance<ByteArray>().filter { it.size == 8 }.map { it.toHex() }

    fun accept(raw: ByteArray, via: Via, hops: Int, now: Long, store: IngestStore, opts: IngestOptions): IngestResult {
        // 1. rozmiar, dekodowanie, wymagane pola
        val event = when (val p = Verify.parseWire(raw)) {
            is VerifyResult.Ok -> p.event
            is VerifyResult.Rejected -> return IngestResult.Rejected(p.reason, p.detail)
        }

        // 2. nagrobek: już dostarczone, pomiń po cichu
        if (store.hasTombstone(event.id8)) return IngestResult.Tombstone(event.id)

        // 3. już mam: tylko najmniejsza liczba przeskoków
        store.get(event.id)?.let { existing ->
            if (hops < existing.hops) store.updateHops(event.id, hops)
            return IngestResult.Duplicate(event.id)
        }

        // 4. wersja, podpis, czas
        val v = Verify.verifyEvent(event, now)
        if (v is VerifyResult.Rejected) return IngestResult.Rejected(v.reason, v.detail, event)

        // 5. zaufanie przed limitami (W-55.3)
        val trusted = event.author in opts.trustedNodes
        if (event.type in EventTypes.TRUSTED_ONLY && !trusted) return IngestResult.Rejected(RejectReason.UNTRUSTED_NODE, event = event)
        if (event.type in EventTypes.SEED_ONLY) return IngestResult.Ignored(event)

        // 6. limity autora (okno 1 h, tylko cudzy niezaufany autor; W-29.1)
        val own = opts.self != null && event.author == opts.self
        val limits = opts.limits
        if (!trusted && !own && limits != null) {
            val (total, sos) = store.countRecent(event.author, now - HOUR_MS)
            if (total >= limits.perHour || (event.type == "SOS" && sos >= limits.sosPerHour))
                return IngestResult.Rejected(RejectReason.RATE_LIMIT, event = event)
        }

        // 7. zapis (prio, TTL, via, hops)
        val ref = event.ref
        var prio = Prioritize.classOf(event)
        if (event.type == "HAZARD" && store.hasInjuredSurveyFor(event.id)) prio = 1
        if (event.type == "LOCATION_UPDATE" && ref != null) store.get(ref)?.let { if (it.prio < prio) prio = it.prio }
        val entry = BagEntry(
            event = event,
            prio = prio,
            hops = if (own) 0 else hops,
            via = if (own) Via.SELF else via,
            receivedAt = now,
            expiresAt = bagTtl(event.type)?.let { now + it },
            own = own,
            trusted = trusted,
        )
        store.put(entry)

        // 8. SURVEY.injured podnosi priorytet zgłoszenia, którego dotyczy
        if (event.type == "SURVEY" && event.data["injured"] == true && ref != null) {
            val r = store.get(ref)
            if (r != null && r.type == "HAZARD" && r.prio > 1) store.setPrio(ref, 1)
        }

        // potwierdzenie od zaufanego węzła czyści torbę
        if (event.type == "NODE_ACK" && trusted) store.applyNodeAck(ackedIds(event), now)

        return IngestResult.Accepted(event, entry)
    }
}
