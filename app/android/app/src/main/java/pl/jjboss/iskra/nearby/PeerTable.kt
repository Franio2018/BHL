package pl.jjboss.iskra.nearby

/**
 * Stan sąsiadów Nearby i decyzje „kiedy łączyć” (W-J1.4, W-J1.5), bez API Androida: testy JUnit.
 *
 * - Inicjuje strona o mniejszej nazwie; druga dołącza po [FALLBACK_MS], gdyby pierwsza nas nie widziała.
 * - Błąd „już połączono” nie przerywa pracy; inny błąd → ponowienie po [RETRY_MS].
 * - Po rozłączeniu z telefonem, którego już nie widać, i co [REDISCOVER_MS] bez nikogo w zasięgu
 *   szukanie startuje od nowa (Nearby nie zgłasza drugi raz telefonu, który zniknął; lekcja z S-1, #28).
 */
class PeerTable(val myName: String) {

    companion object {
        const val RETRY_MS = 3_000L
        const val FALLBACK_MS = 8_000L
        const val REDISCOVER_MS = 15_000L

        fun iInitiate(myName: String, remoteName: String): Boolean = myName < remoteName
    }

    /** Co zrobić po rozłączeniu. */
    sealed class AfterDisconnect {
        data class Reconnect(val delayMs: Long) : AfterDisconnect()
        object Rediscover : AfterDisconnect()
    }

    private val names = HashMap<String, String>()
    private val foundAt = HashMap<String, Long>()
    private val pending = HashSet<String>()
    private val connected = LinkedHashSet<String>()

    val foundCount get() = foundAt.size
    val pendingCount get() = pending.size
    val connectedIds: Set<String> get() = connected
    fun name(id: String): String = names[id] ?: id
    fun isConnected(id: String) = id in connected

    /** Znaleziono telefon. Zwraca opóźnienie, po którym spróbować się połączyć. */
    fun onFound(id: String, name: String, now: Long): Long {
        names[id] = name
        foundAt[id] = now
        return if (iInitiate(myName, name)) 0L else FALLBACK_MS
    }

    fun onLost(id: String) {
        foundAt.remove(id)
    }

    /** Czy (nadal) warto wołać `requestConnection`. */
    fun shouldConnect(id: String): Boolean = id in foundAt && id !in connected && id !in pending

    fun onRequested(id: String) {
        pending += id
    }

    /** `requestConnection` się nie udało. Zwraca opóźnienie ponowienia albo `null` (już połączeni). */
    fun onRequestFailed(id: String, alreadyConnected: Boolean): Long? {
        pending -= id
        return if (alreadyConnected) null else retryDelay(id)
    }

    /** Druga strona albo my zaczęliśmy połączenie (Nearby: `onConnectionInitiated`). */
    fun onInitiated(id: String, name: String) {
        names[id] = name
        pending += id
    }

    /** Wynik połączenia. Zwraca czas od znalezienia (sukces) albo opóźnienie ponowienia (porażka). */
    fun onResult(id: String, ok: Boolean, now: Long): Long? {
        pending -= id
        return if (ok) {
            connected += id
            foundAt[id]?.let { now - it }
        } else retryDelay(id)
    }

    fun onDisconnected(id: String): AfterDisconnect {
        connected -= id
        pending -= id
        return if (id in foundAt) AfterDisconnect.Reconnect(RETRY_MS) else AfterDisconnect.Rediscover
    }

    /** Nikogo nie widać i nic się nie dzieje: czas zacząć szukanie od nowa. */
    fun idle(): Boolean = connected.isEmpty() && pending.isEmpty() && foundAt.isEmpty()

    /** Przed ponownym szukaniem zapominamy znalezione, z którymi nic nas nie łączy. */
    fun forgetFound() {
        foundAt.keys.retainAll(connected + pending)
    }

    fun clear() {
        foundAt.clear(); pending.clear(); connected.clear()
    }

    private fun retryDelay(id: String): Long {
        val remote = names[id] ?: return RETRY_MS
        return if (iInitiate(myName, remote)) RETRY_MS else RETRY_MS + FALLBACK_MS
    }
}
