package pl.jjboss.iskra.nearby

/**
 * Stan sąsiadów Nearby i decyzje „kiedy łączyć” (W-J1.4, W-J1.5), bez API Androida: testy JUnit.
 *
 * - Inicjuje strona o mniejszej nazwie; druga dołącza po [FALLBACK_MS], gdyby pierwsza nas nie widziała.
 * - Błąd „już połączono” nie przerywa pracy; inny błąd → ponowienie po [RETRY_MS].
 * - Po rozłączeniu z telefonem, którego już nie widać, i co [REDISCOVER_MS] bez nikogo w zasięgu
 *   szukanie startuje od nowa (Nearby nie zgłasza drugi raz telefonu, który zniknął; lekcja z S-1, #28).
 * - „Duchy”: telefon, który zrestartował aplikację albo Bluetooth, ma nowy endpoint, a stary zostaje
 *   na liście znalezionych bez `onEndpointLost`. Prośba do ducha trwa do ~20 s (IO_ERROR) i blokuje
 *   radio, bo Nearby obsługuje prośby po kolei (test S24 + A3, 5.12). Dlatego: `ENDPOINT_UNKNOWN` →
 *   zapominamy od razu, [MAX_FAILURES] nieudanych prób → zapominamy (szukanie znajdzie go od nowa),
 *   najwyżej jedna wychodząca prośba naraz, najświeżej znaleziony pierwszy.
 */
class PeerTable(val myName: String) {

    companion object {
        const val RETRY_MS = 3_000L
        const val FALLBACK_MS = 8_000L
        const val REDISCOVER_MS = 15_000L
        /** Gdy trwa inna wychodząca prośba: spróbuj ponownie po tylu ms. */
        const val BUSY_RETRY_MS = 1_000L
        /** Tyle nieudanych prób (poza „już połączono” i „nieznany”) i zapominamy telefon. */
        const val MAX_FAILURES = 2

        fun iInitiate(myName: String, remoteName: String): Boolean = myName < remoteName
    }

    /** Co zrobić po rozłączeniu. */
    sealed class AfterDisconnect {
        data class Reconnect(val delayMs: Long) : AfterDisconnect()
        object Rediscover : AfterDisconnect()
    }

    /** Rodzaj błędu `requestConnection`. */
    enum class Failure { ALREADY_CONNECTED, UNKNOWN_ENDPOINT, OTHER }

    /** Decyzja przed `requestConnection`. */
    sealed class ConnectDecision {
        object Connect : ConnectDecision()
        object Skip : ConnectDecision()
        data class Later(val delayMs: Long) : ConnectDecision()
    }

    private val names = HashMap<String, String>()
    private val foundAt = HashMap<String, Long>()
    private val pending = HashSet<String>()
    private val connected = LinkedHashSet<String>()
    private val failures = HashMap<String, Int>()
    /** Nasza wychodząca prośba w toku (Nearby i tak obsługuje je po kolei). */
    private var outgoing: String? = null

    val foundCount get() = foundAt.size
    val pendingCount get() = pending.size
    val connectedIds: Set<String> get() = connected
    fun name(id: String): String = names[id] ?: id
    fun isConnected(id: String) = id in connected
    fun isFound(id: String) = id in foundAt

    /** Znaleziono telefon. Zwraca opóźnienie, po którym spróbować się połączyć. */
    fun onFound(id: String, name: String, now: Long): Long {
        names[id] = name
        foundAt[id] = now
        failures.remove(id)
        return if (iInitiate(myName, name)) 0L else FALLBACK_MS
    }

    fun onLost(id: String) {
        foundAt.remove(id)
        failures.remove(id)
    }

    /** Czy (nadal) warto wołać `requestConnection`. */
    fun shouldConnect(id: String): Boolean = id in foundAt && id !in connected && id !in pending

    /**
     * Czy łączyć teraz. Gdy trwa inna wychodząca prośba: później. Gdy czeka kilka telefonów,
     * pierwszeństwo ma najświeżej znaleziony (stare wpisy to częściej duchy).
     */
    fun decide(id: String): ConnectDecision {
        if (!shouldConnect(id)) return ConnectDecision.Skip
        if (outgoing != null) return ConnectDecision.Later(BUSY_RETRY_MS)
        val newest = foundAt.filterKeys { shouldConnect(it) }.maxByOrNull { it.value }?.key
        if (newest != null && newest != id && foundAt.getValue(newest) > foundAt.getValue(id)) return ConnectDecision.Later(BUSY_RETRY_MS)
        return ConnectDecision.Connect
    }

    fun onRequested(id: String) {
        pending += id
        outgoing = id
    }

    /** `requestConnection` się nie udało. Zwraca opóźnienie ponowienia albo `null` (nie ponawiać). */
    fun onRequestFailed(id: String, failure: Failure): Long? {
        pending -= id
        if (outgoing == id) outgoing = null
        return when (failure) {
            Failure.ALREADY_CONNECTED -> null
            Failure.UNKNOWN_ENDPOINT -> { forget(id); null }
            Failure.OTHER -> countFailure(id)
        }
    }

    /** Druga strona albo my zaczęliśmy połączenie (Nearby: `onConnectionInitiated`). */
    fun onInitiated(id: String, name: String) {
        names[id] = name
        pending += id
    }

    /** Wynik połączenia. Zwraca czas od znalezienia (sukces) albo opóźnienie ponowienia (porażka, `null` = nie ponawiać). */
    fun onResult(id: String, ok: Boolean, now: Long): Long? {
        pending -= id
        if (outgoing == id) outgoing = null
        return if (ok) {
            connected += id
            failures.remove(id)
            foundAt[id]?.let { now - it }
        } else countFailure(id)
    }

    fun onDisconnected(id: String): AfterDisconnect {
        connected -= id
        pending -= id
        if (outgoing == id) outgoing = null
        return if (id in foundAt) AfterDisconnect.Reconnect(RETRY_MS) else AfterDisconnect.Rediscover
    }

    /** Nikogo nie widać i nic się nie dzieje: czas zacząć szukanie od nowa. */
    fun idle(): Boolean = connected.isEmpty() && pending.isEmpty() && foundAt.isEmpty()

    /** Przed ponownym szukaniem zapominamy znalezione, z którymi nic nas nie łączy. */
    fun forgetFound() {
        foundAt.keys.retainAll(connected + pending)
    }

    fun clear() {
        foundAt.clear(); pending.clear(); connected.clear(); failures.clear(); outgoing = null
    }

    private fun forget(id: String) {
        foundAt.remove(id)
        failures.remove(id)
    }

    private fun countFailure(id: String): Long? {
        val n = (failures[id] ?: 0) + 1
        failures[id] = n
        if (n >= MAX_FAILURES) {
            forget(id)
            return null
        }
        return retryDelay(id)
    }

    private fun retryDelay(id: String): Long {
        val remote = names[id] ?: return RETRY_MS
        return if (iInitiate(myName, remote)) RETRY_MS else RETRY_MS + FALLBACK_MS
    }
}
