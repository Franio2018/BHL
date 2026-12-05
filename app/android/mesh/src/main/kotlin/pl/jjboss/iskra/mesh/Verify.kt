// Weryfikacja zdarzenia (odpowiednik core/src/verify.ts). Zaufanie i limity autora robi Ingest.
package pl.jjboss.iskra.mesh

/** Powody odrzucenia: te same nazwy co w TS (testvectors/README.md). */
enum class RejectReason(val code: String, val label: String) {
    TOO_LARGE("too_large", "za duże"),
    MALFORMED("malformed", "nieczytelne"),
    UNKNOWN_VERSION("unknown_version", "nieznana wersja"),
    BAD_SIGNATURE("bad_signature", "zły podpis"),
    FUTURE_TS("future_ts", "czas z przyszłości"),
    UNTRUSTED_NODE("untrusted_node", "niezaufany węzeł"),
    RATE_LIMIT("rate_limit", "limit autora"),
    BAD_SCHEMA("bad_schema", "złe dane"),
}

sealed class VerifyResult {
    class Ok(val event: Event) : VerifyResult()
    class Rejected(val reason: RejectReason, val detail: String? = null, val event: Event? = null) : VerifyResult()
}

object Verify {
    /** Maks. przesunięcie `ts` w przyszłość względem zegara odbiorcy. */
    const val MAX_FUTURE_MS = 5 * 60_000L

    /** Rozmiar i dekodowanie (wymagane pola). */
    fun parseWire(raw: ByteArray): VerifyResult {
        if (raw.size > Codec.MAX_WIRE) return VerifyResult.Rejected(RejectReason.TOO_LARGE, "${raw.size} B")
        return try {
            VerifyResult.Ok(Codec.decodeWire(raw))
        } catch (e: DecodeException) {
            VerifyResult.Rejected(RejectReason.MALFORMED, e.message)
        }
    }

    /**
     * Wersja, podpis i czas zdekodowanego zdarzenia. Telefon nie sprawdza schematu `d` (`strict` ma tylko
     * węzeł w TS), więc przypadki `strict: true` z verify.json telefon pomija.
     */
    fun verifyEvent(event: Event, now: Long): VerifyResult {
        if (event.v != EventTypes.FORMAT_VERSION.toLong()) return VerifyResult.Rejected(RejectReason.UNKNOWN_VERSION, event = event)
        val (_, sig) = Codec.splitWire(event.raw)
        if (!Crypto.verify(sig, event.id.hexToBytes(), event.author.hexToBytes()))
            return VerifyResult.Rejected(RejectReason.BAD_SIGNATURE, event = event)
        if (event.ts > now + MAX_FUTURE_MS) return VerifyResult.Rejected(RejectReason.FUTURE_TS, event = event)
        return VerifyResult.Ok(event)
    }

    fun verify(raw: ByteArray, now: Long): VerifyResult = when (val p = parseWire(raw)) {
        is VerifyResult.Ok -> verifyEvent(p.event, now)
        else -> p
    }
}
