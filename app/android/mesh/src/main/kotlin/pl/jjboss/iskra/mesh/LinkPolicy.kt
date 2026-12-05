// Kiedy łączyć się z telefonem z Nearby (PROTOKOL_MESH.md, pkt 4; N-08, W-J1.7, W-J1.9). Czysta logika,
// `NearbyLink` w :app tylko ją wykonuje. Następca `PeerTable` z DEMO (te same lekcje z S-1 i S24 + A3):
//
//   - równe skróty torby → nie łączymy się (nic do wymiany);
//   - inicjuje strona o mniejszym identyfikatorze sesji; druga po [FALLBACK_MS], gdyby pierwsza nas nie widziała;
//   - najwyżej [MAX_CONNECTIONS] połączeń (z prośbami w toku), piąty czeka;
//   - po sesji z telefonem przez [COOLDOWN_MS] nie łączymy się ponownie, chyba że zmienił się skrót torby
//     którejkolwiek strony;
//   - [SILENCE_MS] bez ruchu w obie strony → `bye` i rozłączenie;
//   - „duchy” (stary endpoint po restarcie Bluetooth): `ENDPOINT_UNKNOWN` → zapominamy od razu, po
//     [MAX_FAILURES] błędach → zapominamy; jedna wychodząca prośba naraz, najświeżej znaleziony pierwszy.
package pl.jjboss.iskra.mesh

class LinkPolicy {
    companion object {
        const val MAX_CONNECTIONS = 4
        const val FALLBACK_MS = 3_000L
        const val COOLDOWN_MS = 60_000L
        const val SILENCE_MS = 15_000L
        const val RETRY_MS = 3_000L
        const val BUSY_RETRY_MS = 1_000L
        const val MAX_FAILURES = 2

        fun iInitiate(mySession: String, peerSession: String) = mySession < peerSession
    }

    enum class Failure { ALREADY_CONNECTED, UNKNOWN_ENDPOINT, OTHER }

    sealed class Decision {
        object Connect : Decision()
        object Skip : Decision()
        data class Later(val delayMs: Long) : Decision()
    }

    private class Peer(var info: EndpointInfo, var foundAt: Long) {
        var pending = false
        var connected = false
        var failures = 0
        var lastActivity = 0L
    }

    /** Koniec sesji z danym telefonem (po identyfikatorze sesji z `endpointInfo`): czas i skróty obu stron. */
    private class Ended(val at: Long, val peerDigest: String, val myDigest: String)

    private val peers = HashMap<String, Peer>() // endpointId → telefon
    private val ended = HashMap<String, Ended>() // sesja sąsiada → koniec ostatniej sesji
    private var outgoing: String? = null

    val connectedIds: List<String> get() = peers.filter { it.value.connected }.keys.toList()
    val foundCount: Int get() = peers.size
    val pendingCount: Int get() = peers.values.count { it.pending }
    private val busy: Int get() = peers.values.count { it.connected || it.pending }

    fun info(id: String): EndpointInfo? = peers[id]?.info
    fun isConnected(id: String) = peers[id]?.connected == true

    /** Znaleziono telefon. Zwraca opóźnienie pierwszej próby albo `null`, gdy to my sami albo nie ISKRA. */
    fun onFound(id: String, info: EndpointInfo, me: EndpointInfo, now: Long): Long? {
        if (info.sessionHex == me.sessionHex) return null
        val p = peers[id]
        if (p == null) peers[id] = Peer(info, now) else {
            p.info = info
            p.foundAt = now
            p.failures = 0
        }
        return if (iInitiate(me.sessionHex, info.sessionHex)) 0L else FALLBACK_MS
    }

    fun onLost(id: String) {
        val p = peers[id] ?: return
        if (!p.connected && !p.pending) peers.remove(id)
    }

    /** Czy łączyć się teraz z `id` (my wysyłamy `requestConnection`). */
    fun decide(id: String, me: EndpointInfo, now: Long): Decision {
        val p = peers[id] ?: return Decision.Skip
        if (p.connected || p.pending) return Decision.Skip
        if (p.info.digestHex == me.digestHex) return Decision.Skip
        cooldownLeft(p.info, me, now)?.let { return Decision.Later(it) }
        if (busy >= MAX_CONNECTIONS) return Decision.Later(BUSY_RETRY_MS)
        if (outgoing != null) return Decision.Later(BUSY_RETRY_MS)
        val newest = peers.entries
            .filter { (_, q) -> !q.connected && !q.pending && q.info.digestHex != me.digestHex && cooldownLeft(q.info, me, now) == null }
            .maxByOrNull { it.value.foundAt }?.key
        if (newest != null && newest != id && peers.getValue(newest).foundAt > p.foundAt) return Decision.Later(BUSY_RETRY_MS)
        return Decision.Connect
    }

    private fun cooldownLeft(info: EndpointInfo, me: EndpointInfo, now: Long): Long? {
        val e = ended[info.sessionHex] ?: return null
        val left = e.at + COOLDOWN_MS - now
        if (left <= 0) return null
        if (e.peerDigest != info.digestHex || e.myDigest != me.digestHex) return null // ktoś ma coś nowego
        return left
    }

    fun onRequested(id: String) {
        peers[id]?.pending = true
        outgoing = id
    }

    /** `requestConnection` się nie udało. Zwraca opóźnienie ponowienia albo `null`. */
    fun onRequestFailed(id: String, failure: Failure): Long? {
        if (outgoing == id) outgoing = null
        val p = peers[id] ?: return null
        p.pending = false
        return when (failure) {
            Failure.ALREADY_CONNECTED -> null
            Failure.UNKNOWN_ENDPOINT -> {
                peers.remove(id)
                null
            }
            Failure.OTHER -> countFailure(id, p)
        }
    }

    /**
     * Druga strona (albo my) zaczęła połączenie. Przyjmujemy, póki jest miejsce; nasza własna prośba
     * zawsze (miejsce zajęła już w [decide]). `info` jest w `ConnectionInfo` także dla nieznalezionych.
     */
    fun acceptIncoming(id: String, info: EndpointInfo?, now: Long): Boolean {
        val p = peers[id]
        if (p != null && p.pending && outgoing == id) return true
        if (busy >= MAX_CONNECTIONS) return false
        if (p == null) {
            if (info == null) return false
            peers[id] = Peer(info, now).also { it.pending = true }
        } else {
            if (info != null) p.info = info
            p.pending = true
        }
        return true
    }

    /** Wynik połączenia. Sukces → `null`; porażka → opóźnienie ponowienia albo `null`. */
    fun onResult(id: String, ok: Boolean, now: Long): Long? {
        if (outgoing == id) outgoing = null
        val p = peers[id] ?: return null
        p.pending = false
        if (ok) {
            p.connected = true
            p.failures = 0
            p.lastActivity = now
            return null
        }
        return countFailure(id, p)
    }

    /** Ramka w którąkolwiek stronę. */
    fun onActivity(id: String, now: Long) {
        peers[id]?.lastActivity = now
    }

    /** Połączenia bez ruchu od [SILENCE_MS]: `bye` i rozłączenie. */
    fun silent(now: Long): List<String> = peers.filter { (_, p) -> p.connected && now - p.lastActivity >= SILENCE_MS }.keys.toList()

    /**
     * Rozłączono: zapamiętaj koniec sesji (ochłonięcie 60 s). Telefon zostaje na liście znalezionych, żeby
     * po zmianie naszej torby połączyć się od razu ([candidates]); jeśli zniknął, zapomni go [countFailure].
     */
    fun onDisconnected(id: String, me: EndpointInfo, now: Long) {
        if (outgoing == id) outgoing = null
        val p = peers[id] ?: return
        if (p.connected) ended[p.info.sessionHex] = Ended(now, p.info.digestHex, me.digestHex)
        p.connected = false
        p.pending = false
        ended.values.removeIf { now - it.at > COOLDOWN_MS }
    }

    /** Znalezione, z którymi teraz nie ma połączenia: do ponownej decyzji po zmianie torby albo po ochłonięciu. */
    fun candidates(): List<String> = peers.filter { (_, p) -> !p.connected && !p.pending }.keys.toList()

    /** Przed nowym oknem szukania: zapominamy znalezione, z którymi nic nas nie łączy. */
    fun forgetFound() {
        peers.values.removeIf { !it.connected && !it.pending }
    }

    fun clear() {
        peers.clear()
        outgoing = null
    }

    private fun countFailure(id: String, p: Peer): Long? {
        p.failures++
        if (p.failures >= MAX_FAILURES) {
            peers.remove(id)
            return null
        }
        return RETRY_MS
    }
}
