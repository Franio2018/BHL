// Rdzeń MeshService (N-07, N-08, N-10; W-J2.3): torba, tożsamość, sesje plotki z sąsiadami, „Cofnij”,
// plotka gorliwa, węzeł, liczniki i stan dla wtyczki `Mesh`. Czysta logika bez API Androida: NearbyLink,
// MeshService i MeshPlugin w :app tylko podają bajty, zegar i baterię. Testy: kilka rdzeni połączonych
// w pamięci (MeshCoreTest), także łańcuch A → B → C → D → węzeł.
//
// Wszystkie metody wołamy z jednego wątku (wykonawca MeshService); torba nie jest wielowątkowa.
package pl.jjboss.iskra.mesh

/** Kto podpisuje własne zdarzenia: [Identity] na telefonie, para kluczy w testach. */
interface Signer {
    val publicKeyHex: String
    fun createEvent(type: String, ts: Long, data: Map<String, Any?>): Event

    companion object {
        fun of(identity: Identity) = object : Signer {
            override val publicKeyHex = identity.publicKeyHex
            override fun createEvent(type: String, ts: Long, data: Map<String, Any?>) = identity.createEvent(type, ts, data)
        }

        fun of(key: KeyPair) = object : Signer {
            override val publicKeyHex = key.publicKeyHex
            override fun createEvent(type: String, ts: Long, data: Map<String, Any?>) = Codec.createEvent(key, type, ts, data)
        }
    }
}

class MeshCounters {
    var received = 0
    var sent = 0
    var rejected = 0
}

/** Słuchacz zmian dla wtyczki i powiadomień. Woływany na wątku rdzenia. */
interface MeshListener {
    fun onBagChanged() {}
    fun onStatusChanged() {}
    /** Przyszło cudze SOS (od sąsiada albo z węzła): alarm w UI (`nearbySos`). */
    fun onNearbySos(event: Event) {}
    /** Węzeł przydzielił ekipę do mojego zgłoszenia (W-15.4): powiadomienie „Ekipa w drodze”. */
    fun onAssignForMe(assign: Event, report: BagEntry) {}
}

class MeshCore(
    val bag: Bag,
    private val signer: Signer,
    trustedNodes: Set<String>,
    private val clock: () -> Long = System::currentTimeMillis,
    private val log: (String) -> Unit = {},
    limits: IngestLimits? = IngestLimits(),
) {
    companion object {
        /** „Cofnij” dla SOS i zgłoszeń (W-05.2, W-06.3). */
        const val HOLD_MS = 5_000L

        /** Typy, które telefon może wydać sam (zdarzenia węzła i dane startowe nie). */
        val PUBLISHABLE = setOf("SOS", "HAZARD", "SURVEY", "LOCATION_UPDATE", "CLOSE", "STOCK_DELTA", "POINT_STATUS", "DENY", "CONFIRM")
        private val HELD = setOf("SOS", "HAZARD")
    }

    val opts = IngestOptions(trustedNodes = trustedNodes, self = signer.publicKeyHex, limits = limits)
    val self: String get() = signer.publicKeyHex
    val counters = MeshCounters()
    var listener: MeshListener = object : MeshListener {}

    /** Bateria w procentach z `BatteryManager` (W-50.1); null = nie wiadomo. */
    var battery: () -> Int? = { null }

    /** Ostatni fix GPS (W-05.8); wtyczka oddaje go UI do SOS i zgłoszeń. */
    var lastFix: Fix? = null
        private set

    private class Peer(val session: GossipSession, val peerSession: String)

    private val peers = LinkedHashMap<String, Peer>() // endpointId → sesja

    /** Własne zdarzenia w oknie „Cofnij”: po jego upływie [tick] wysyła je plotką. */
    private val held = HashMap<String, Long>()

    /** Ostatnia chwila, gdy był połączony sąsiad (Scheduler: latarnia po 2 min samotności). */
    var lastPeerAt: Long? = null
        private set

    val peersNearby: Int get() = peers.size

    // ── własne zdarzenia ──────────────────────────────────────────────────

    /**
     * Podpis i zapis w torbie (zapis przed powrotem: W-05.3). SOS i `HAZARD` czekają 5 s na „Cofnij”;
     * dopisek do mojego wstrzymanego zgłoszenia (np. `SURVEY` „Są ranni”) czeka tyle samo, żeby po „Cofnij”
     * nie wyszedł sam. Rzuca [IllegalArgumentException], gdy typu nie wolno wydać albo Ingest odrzucił.
     */
    fun publish(type: String, data: Map<String, Any?>, holdMs: Long? = null): BagEntry {
        require(type in PUBLISHABLE) { "telefon nie wydaje zdarzeń $type" }
        val now = clock()
        val event = signer.createEvent(type, now, withBattery(type, data))
        var hold = holdMs ?: if (type in HELD) HOLD_MS else 0L
        event.ref?.let { ref ->
            val r = bag.get(ref)
            val h = r?.holdUntil
            if (r != null && r.own && h != null && h > now) hold = maxOf(hold, h - now)
        }
        val store = if (hold > 0) bag.withHold(now + hold) else bag
        val r = Ingest.accept(event.raw, Via.SELF, 0, now, store, opts)
        require(r is IngestResult.Accepted) { "własne zdarzenie odrzucone: ${r.code}" }
        if (hold > 0) held[event.id] = now + hold else pushAll()
        listener.onBagChanged()
        listener.onStatusChanged()
        return r.entry
    }

    /** W-50.1: SOS i `HAZARD` dostają `battery` z systemu (świeższe niż to, co podało UI). */
    private fun withBattery(type: String, data: Map<String, Any?>): Map<String, Any?> {
        if (type !in HELD) return data
        val b = battery()?.coerceIn(0, 100) ?: return data
        return data + ("battery" to b.toLong())
    }

    /**
     * Nowy fix GPS (W-05.8): zapamiętuje go i dosyła `LOCATION_UPDATE` do własnych zgłoszeń, dla których
     * jest wyraźnie lepszy ([LocationPolicy]). Zwraca nowe uzupełnienia.
     */
    fun onFix(fix: Fix): List<BagEntry> {
        if (lastFix.let { it == null || fix.fixTs >= it.fixTs }) lastFix = fix
        val now = clock()
        return LocationPolicy.targets(bag, self, fix, now).mapNotNull { ref ->
            try {
                publish("LOCATION_UPDATE", mapOf("ref" to ref.hexToBytes(), "pos" to fix.toPos()))
            } catch (e: IllegalArgumentException) {
                log("LOCATION_UPDATE do ${ref.take(16)}: ${e.message}") // np. limit autora w Ingest
                null
            }
        }
    }

    /** „Cofnij”: usuwa własne zdarzenie, póki trwa okno; nic nie wyszło z telefonu. */
    fun cancel(id: String): Boolean {
        val ok = bag.undo(id, clock())
        if (ok) {
            held.remove(id)
            listener.onBagChanged()
            listener.onStatusChanged()
        }
        return ok
    }

    // ── sąsiedzi (NearbyLink) ─────────────────────────────────────────────

    /** Połączono z sąsiadem: sesja plotki (`hello`, `have`). `send` = `false`, gdy ramka nie wyszła. */
    fun connected(endpointId: String, peerSession: String, send: (ByteArray) -> Boolean) {
        peers.remove(endpointId)?.session?.close()
        val s = GossipSession(
            bag = bag, opts = opts, send = { b -> send(b).also { if (it) counters.sent++ } }, peer = peerSession, now = clock,
            log = { log("[$peerSession] $it") },
            onAccepted = { accepted(it.event, it.entry) },
            onRejected = { counters.rejected++ },
        )
        peers[endpointId] = Peer(s, peerSession)
        lastPeerAt = clock()
        s.start()
        listener.onStatusChanged()
    }

    /** Ramka od sąsiada. Nowe zdarzenia idą od razu do pozostałych sąsiadów (plotka gorliwa). */
    fun frame(endpointId: String, bytes: ByteArray) {
        val p = peers[endpointId] ?: return
        lastPeerAt = clock()
        val before = changes
        val snapsBefore = bag.snapshots().map { it.node to it.gen }
        p.session.onFrame(bytes)
        if (changes != before || bag.snapshots().map { it.node to it.gen } != snapsBefore) {
            pushAll()
            listener.onBagChanged()
            listener.onStatusChanged()
        }
    }

    /** Kończymy sesję z sąsiadem (15 s ciszy): `bye`. Rozłączenie robi łącze. */
    fun bye(endpointId: String) {
        peers[endpointId]?.session?.bye()
    }

    fun disconnected(endpointId: String) {
        peers.remove(endpointId)?.session?.close() ?: return
        lastPeerAt = clock()
        listener.onStatusChanged()
    }

    /** Licznik zmian torby z zewnątrz (przyjęte zdarzenia, migawki), do wykrycia „coś nowego”. */
    private var changes = 0

    private fun accepted(e: Event, entry: BagEntry) {
        counters.received++
        changes++
        if (e.type == "SOS" && !entry.own) listener.onNearbySos(e)
        if (e.type == "ASSIGN" && entry.trusted) e.ref?.let { ref -> bag.get(ref)?.takeIf { it.own }?.let { listener.onAssignForMe(e, it) } }
    }

    /** Plotka gorliwa do wszystkich połączonych (każda sesja pomija to, co sąsiad ma). */
    fun pushAll() {
        for (p in peers.values) p.session.push()
    }

    // ── węzeł (NodeLink) ──────────────────────────────────────────────────

    /** Po odpowiedzi węzła (NodeLink.handle już przyjął NODE_ACK i `out`): rozsyłamy i odświeżamy UI. */
    fun afterNodeSync(report: NodeSyncReport, newEvents: List<BagEntry> = emptyList()) {
        for (e in newEvents) accepted(e.event, e)
        if (report.accepted > 0 || report.snap) pushAll()
        listener.onBagChanged()
        listener.onStatusChanged()
    }

    /** Sync z węzłem na wątku rdzenia (testy, symulator): NodeLink.tick + rozsyłanie. */
    fun syncNode(link: NodeLink, candidates: List<NodeAddress>): NodeSyncReport? {
        val before = bag.all().map { it.id }.toSet()
        val r = link.tick(candidates) ?: return null.also { listener.onStatusChanged() }
        afterNodeSync(r, bag.all().filter { it.id !in before })
        return r
    }

    // ── zegar ─────────────────────────────────────────────────────────────

    /** Co sekundę: koniec okien „Cofnij” → wysyłka; wygasanie torby. */
    fun tick() {
        val now = clock()
        val released = held.filterValues { it <= now }.keys
        if (released.isNotEmpty()) {
            released.forEach { held.remove(it) }
            pushAll()
            listener.onBagChanged()
            listener.onStatusChanged()
        }
    }

    /** Raz na kilka minut: TTL cudzych, nagrobki. */
    fun expire() {
        val n = bag.all().size
        bag.expire(clock())
        if (bag.all().size != n) listener.onBagChanged()
    }

    fun connectedSessions(): List<String> = peers.values.map { it.peerSession }
}
