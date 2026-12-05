// Sesja plotki z jednym sąsiadem (PROTOKOL_MESH.md, pkt 3, 4 i 6; W-J1.2). Odpowiednik
// app/src/mesh/gossip.ts z DEMO. Niezależna od Nearby: dostaje funkcję „wyślij ramkę” i karmi się
// odebranymi ramkami. `NearbyLink` w `:app` tylko przekazuje bajty.
//
//   hello → have → want → events → snap, potem plotka gorliwa: nowe zdarzenie w torbie idzie od razu
//   do połączonego sąsiada, który go nie ogłosił w `have` i od którego go nie dostaliśmy.
//
// Wywołania są synchroniczne i z jednego wątku (`MeshService` ma jeden wykonawca dla torby i sesji).
package pl.jjboss.iskra.mesh

class SessionStats {
    var sentEvents = 0
    var receivedEvents = 0
    var accepted = 0
    var rejected = 0
    var sentSnaps = 0
    var acceptedSnaps = 0
    var sendFailures = 0
}

class GossipSession(
    private val bag: Bag,
    private val opts: IngestOptions,
    /** Wysyła ramkę do sąsiada; `false` = nie wyszła (radio), spróbujemy przy następnym `push`. */
    private val send: (ByteArray) -> Boolean,
    /** Identyfikator sąsiada do licznika „przekazano N telefonom” (sesja z `endpointInfo`). */
    private val peer: String,
    private val now: () -> Long = System::currentTimeMillis,
    private val log: (String) -> Unit = {},
    private val onAccepted: (IngestResult.Accepted) -> Unit = {},
    private val onRejected: (IngestResult.Rejected) -> Unit = {},
) {
    /** Krótkie id, które sąsiad ma: ogłosił w `have`, przysłał albo dostał od nas (po udanym wysłaniu). */
    private val peerHas = HashSet<String>()

    /** Krótkie id, które ogłosiliśmy w `have` (na te sąsiad odpowiada `want`). */
    private val offered = HashSet<String>()

    /** Najnowsza `gen` migawki od węzła (node8), którą sąsiad ma. */
    private val peerSnaps = HashMap<String, Long>()

    /** Sąsiad przysłał `have`: od teraz działa plotka gorliwa. */
    private var ready = false
    var closed = false
        private set
    var peerBag = 0
        private set
    val stats = SessionStats()

    private fun sendFrame(f: Frame): Boolean {
        if (closed) return false
        val ok = try {
            send(Frames.encode(f))
        } catch (e: Exception) {
            log("błąd wysyłki: ${e.message}")
            false
        }
        if (!ok) stats.sendFailures++
        return ok
    }

    /** Po połączeniu: `hello` i `have`. */
    fun start() {
        val list = bag.forMesh(now())
        val snaps = bag.snapshots().map { it.node8 to it.gen }
        if (!sendFrame(Frame.Hello(Frames.PROTO, 0, list.size, snaps))) return
        val ids = list.take(Frames.MAX_HAVE).map { it.id8 }
        offered.addAll(ids)
        sendFrame(Frame.Have(ids))
    }

    fun onFrame(bytes: ByteArray) {
        if (closed) return
        val f = try {
            Frames.decode(bytes)
        } catch (e: FrameException) {
            log("zła ramka: ${e.message}")
            return
        }
        when (f) {
            is Frame.Hello -> {
                peerBag = f.bag
                for ((n, g) in f.snaps) notePeerSnap(n, g)
            }
            is Frame.Have -> {
                val want = ArrayList<String>()
                for (id8 in f.ids) {
                    peerHas.add(id8)
                    if (!bag.knows(id8)) want.add(id8)
                }
                if (want.isNotEmpty()) sendFrame(Frame.Want(want))
                ready = true
                push()
            }
            is Frame.Want -> {
                val t = now()
                val entries = f.ids.mapNotNull { bag.byId8(it) }.filter {
                    // wstrzymane przez „Cofnij” nie wychodzą z telefonu (W-05.2); po 32 przeskokach nie rozsyłamy (W-J1.8)
                    (it.holdUntil == null || it.holdUntil!! <= t) && it.hops < Bag.MAX_FORWARD_HOPS
                }
                sendEvents(entries)
            }
            is Frame.Events -> for ((raw, hops) in f.items) {
                stats.receivedEvents++
                runCatching { Codec.decodeWire(raw).id8 }.getOrNull()?.let { peerHas.add(it) }
                when (val r = Ingest.accept(raw, Via.MESH, hops, now(), bag, opts)) {
                    is IngestResult.Accepted -> {
                        stats.accepted++
                        onAccepted(r)
                    }
                    is IngestResult.Rejected -> {
                        stats.rejected++
                        log("odrzucone od sąsiada: ${r.reason.code}")
                        onRejected(r)
                    }
                    else -> Unit
                }
            }
            is Frame.Snap -> when (val r = bag.acceptSnapshot(f.raw, opts.trustedNodes, now())) {
                is SnapshotResult.Ok -> {
                    stats.acceptedSnaps++
                    notePeerSnap(r.snapshot.node8, r.snapshot.gen)
                    log("przyjęto migawkę węzła ${r.snapshot.node8}, gen ${r.snapshot.gen}")
                }
                is SnapshotResult.Rejected -> if (r.reason != "stale") log("odrzucona migawka od sąsiada: ${r.reason}")
            }
            Frame.Bye -> close()
        }
    }

    /** Plotka gorliwa: wyślij sąsiadowi nowe zdarzenia z torby i nowsze migawki (PROTOKOL_MESH.md, pkt 6). */
    fun push() {
        if (!ready || closed) return
        sendEvents(bag.forMesh(now()).filter { it.id8 !in peerHas && it.id8 !in offered })
        sendSnaps()
    }

    private fun sendEvents(entries: List<BagEntry>) {
        for (chunk in Frames.chunk(entries) { it.raw.size }) {
            // reszta pójdzie przy następnym push; sąsiad „ma” zdarzenie dopiero po udanym wysłaniu
            if (!sendFrame(Frame.Events(chunk.map { it.raw to it.hops + 1 }))) return
            for (e in chunk) {
                peerHas.add(e.id8)
                bag.markForwarded(e.id, peer)
            }
            stats.sentEvents += chunk.size
        }
    }

    /** `snap` dla każdego węzła, od którego mamy nowszą migawkę niż sąsiad. */
    private fun sendSnaps() {
        for (s in bag.snapshots()) {
            val peerGen = peerSnaps[s.node8]
            if (peerGen != null && peerGen >= s.gen) continue
            if (!sendFrame(Frame.Snap(s.raw))) return
            peerSnaps[s.node8] = s.gen
            stats.sentSnaps++
        }
    }

    private fun notePeerSnap(node8: String, gen: Long) {
        val cur = peerSnaps[node8]
        if (cur == null || gen > cur) peerSnaps[node8] = gen
    }

    /** Czy sąsiad ma (albo dostał od nas) zdarzenie o tym krótkim id. */
    fun peerKnows(id8: String) = id8 in peerHas

    /** Kończymy sesję: `bye` (jeśli jeszcze można) i nic więcej nie wysyłamy. */
    fun bye() {
        sendFrame(Frame.Bye)
        close()
    }

    fun close() {
        closed = true
    }
}
