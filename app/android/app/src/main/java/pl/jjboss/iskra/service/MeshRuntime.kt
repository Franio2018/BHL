// Jeden proces, jeden rdzeń (W-J2.2, W-J2.3): torba w Room, tożsamość z Keystore, MeshCore, NodeLink,
// Scheduler. Wszystko na jednym wątku `iskra-mesh` (torba nie jest wielowątkowa); HTTP do węzła na
// osobnym wątku `iskra-node`, żeby nie wstrzymywać plotki. Radio (Nearby, mDNS) włącza MeshService.
// Wtyczka `Mesh` woła [call] i słucha zmian przez [addListener]. WebView może zginąć: rdzeń żyje dalej.
package pl.jjboss.iskra.service

import android.content.Context
import android.content.SharedPreferences
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.random.Random
import pl.jjboss.iskra.mesh.BagEntry
import pl.jjboss.iskra.mesh.EndpointInfo
import pl.jjboss.iskra.mesh.Event
import pl.jjboss.iskra.mesh.LocationPolicy
import pl.jjboss.iskra.mesh.MeshCore
import pl.jjboss.iskra.mesh.MeshListener
import pl.jjboss.iskra.mesh.MeshMode
import pl.jjboss.iskra.mesh.NodeAddress
import pl.jjboss.iskra.mesh.NodeLink
import pl.jjboss.iskra.mesh.NodeSource
import pl.jjboss.iskra.mesh.PersistentBag
import pl.jjboss.iskra.mesh.Radio
import pl.jjboss.iskra.mesh.Scheduler
import pl.jjboss.iskra.mesh.SchedulerInput
import pl.jjboss.iskra.mesh.SeedSnapshot
import pl.jjboss.iskra.mesh.SessionId
import pl.jjboss.iskra.mesh.Signer
import pl.jjboss.iskra.mesh.UrlConnectionNodeHttp
import pl.jjboss.iskra.node.NodeDiscovery
import pl.jjboss.iskra.node.SeedAssets
import pl.jjboss.iskra.store.KeystoreIdentity
import pl.jjboss.iskra.store.MeshDatabase
import pl.jjboss.iskra.store.RoomBagStore

object MeshRuntime {
    const val TAG = "IskraMesh"
    private const val PREFS = "iskra-mesh"
    private const val EXPIRE_EVERY_MS = 5 * 60_000L
    private const val TICK_MS = 1_000L
    private const val HTTP_TIMEOUT_MS = 4_000

    private val thread = HandlerThread("iskra-mesh").also { it.start() }
    val handler = Handler(thread.looper)
    private val io: ExecutorService = Executors.newSingleThreadExecutor { Thread(it, "iskra-node") }
    private val http = UrlConnectionNodeHttp()

    // ── stan (tylko z wątku iskra-mesh) ──
    private lateinit var app: Context
    private lateinit var prefs: SharedPreferences
    var core: MeshCore? = null
        private set
    private lateinit var nodeLink: NodeLink
    private val scheduler = Scheduler(phase = Random.nextLong(Scheduler.CYCLE_MS))
    private val session = SessionId()
    private var nearby: NearbyLink? = null
    private var discovery: NodeDiscovery? = null
    private var fixes: FixSource? = null
    private var radio: Radio? = null
    private var nodeInFlight = false
    private var lastExpire = 0L
    private var onRadioChange: (() -> Unit)? = null

    /** Aplikacja na ekranie (wtyczka: onResume / onPause). */
    @Volatile var foreground = false

    /** Bateria w %, ustawiana przez MeshService z ACTION_BATTERY_CHANGED. */
    @Volatile var battery: Int? = null

    private val listeners = CopyOnWriteArraySet<MeshListener>()

    fun addListener(l: MeshListener) = listeners.add(l)
    fun removeListener(l: MeshListener) = listeners.remove(l)

    private val fanOut = object : MeshListener {
        override fun onBagChanged() = listeners.forEach { it.onBagChanged() }
        override fun onStatusChanged() = listeners.forEach { it.onStatusChanged() }
        override fun onNearbySos(event: Event) = listeners.forEach { it.onNearbySos(event) }
        override fun onAssignForMe(assign: Event, report: BagEntry) = listeners.forEach { it.onAssignForMe(assign, report) }
    }

    /** Zadanie na wątku rdzenia; wyjątek trafia do logu, nie zabija wątku. */
    fun post(block: () -> Unit) {
        handler.post {
            try {
                block()
            } catch (e: Exception) {
                Log.e(TAG, "błąd na wątku rdzenia", e)
            }
        }
    }

    /** Wywołanie z wtyczki: tworzy rdzeń, jeśli trzeba, i oddaje wynik (na wątku rdzenia). */
    fun <T> call(context: Context, block: (MeshCore) -> T, done: (Result<T>) -> Unit) {
        handler.post { done(runCatching { block(ensure(context)) }) }
    }

    /** Rdzeń: tworzony raz na proces. Tylko na wątku rdzenia. */
    fun ensure(context: Context): MeshCore {
        core?.let { return it }
        check(Thread.currentThread() === thread) { "MeshRuntime.ensure poza wątkiem iskra-mesh" }
        app = context.applicationContext
        prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val bag = PersistentBag(RoomBagStore(MeshDatabase.open(app)), log = { Log.w(TAG, it) })
        val identity = KeystoreIdentity.loadOrCreate(app)
        val trusted = SeedAssets.trustedNodes(app)
        SeedAssets.snapshot(app)?.let { Log.i(TAG, "migawka startowa: ${SeedSnapshot.install(bag, it, trusted, System.currentTimeMillis()).code}") }
        val c = MeshCore(bag, Signer.of(identity), trusted, log = { Log.i(TAG, it) })
        c.listener = fanOut
        c.battery = { battery }
        nodeLink = NodeLink(bag, c.opts, http)
        core = c
        Log.i(TAG, "rdzeń gotowy: klucz ${identity.publicKeyHex.take(16)}${if (identity.created) " (nowy)" else ""}, torba ${bag.all().size}")
        return c
    }

    // ── ustawienia ──

    var enabled: Boolean
        get() = prefs.getBoolean("enabled", false)
        set(v) = prefs.edit().putBoolean("enabled", v).apply()

    var role: String
        get() = prefs.getString("role", "resident") ?: "resident"
        set(v) = prefs.edit().putString("role", v).apply()

    /** Adres węzła z ustawień albo z QR (zapas dla mDNS). */
    var nodeUrl: String?
        get() = prefs.getString("nodeUrl", null)
        set(v) = prefs.edit().putString("nodeUrl", v?.trim()?.takeIf { it.isNotEmpty() }).apply()

    /** Czy MeshService ma działać (uruchomiony start() i nie zatrzymany). */
    fun isEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("enabled", false)

    fun setEnabled(context: Context, on: Boolean) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("enabled", on).apply()

    // ── radio (MeshService) ──

    /** Włącza Nearby, mDNS i pętlę Schedulera. Woła MeshService.onCreate. */
    fun startRadio(context: Context, onChange: () -> Unit) = post {
        val c = ensure(context)
        onRadioChange = onChange
        if (nearby == null) nearby = NearbyLink(app, c, ::post)
        if (fixes == null) fixes = FixSource(app, handler.looper) { f -> post { c.onFix(f) } }
        if (discovery == null) discovery = NodeDiscovery(app) { post { nodeKick() } }.also { it.start() }
        handler.removeCallbacks(tickLoop)
        handler.post(tickLoop)
        handler.removeCallbacks(nodeLoop)
        handler.post(nodeLoop)
    }

    fun stopRadio() = post {
        handler.removeCallbacks(tickLoop)
        handler.removeCallbacks(nodeLoop)
        nearby?.stop()
        nearby = null
        discovery?.stop()
        discovery = null
        fixes?.want(false)
        fixes = null
        radio = null
        onRadioChange = null
    }

    val mode: MeshMode get() = scheduler.mode

    fun endpointInfo(c: MeshCore, now: Long = System.currentTimeMillis()) =
        EndpointInfo(EndpointInfo.PROTO, EndpointInfo.flags(c.bag, nodeLink.hasNode(now)), EndpointInfo.digest(c.bag, now), session.at(now))

    private val tickLoop = object : Runnable {
        override fun run() {
            val c = core ?: return
            try {
                val now = System.currentTimeMillis()
                c.tick()
                if (now - lastExpire > EXPIRE_EVERY_MS) {
                    lastExpire = now
                    c.expire()
                }
                // W-05.8: GPS tylko, gdy UI na wierzchu (SOS bierze ostatni fix) albo jest własne otwarte zgłoszenie
                fixes?.want(foreground || LocationPolicy.wanted(c.bag, c.self, now))
                val modeBefore = scheduler.mode
                val r = scheduler.update(SchedulerInput.from(c.bag, now, foreground, battery, c.lastPeerAt))
                nearby?.apply(r, endpointInfo(c, now), now)
                if (r.advertise != radio?.advertise || r.discover != radio?.discover || scheduler.mode != modeBefore) {
                    radio = r
                    onRadioChange?.invoke()
                    fanOut.onStatusChanged()
                }
            } catch (e: Exception) {
                Log.e(TAG, "tick", e)
            }
            handler.postDelayed(this, TICK_MS)
        }
    }

    // ── węzeł ──

    private fun candidates(): List<NodeAddress> {
        val list = ArrayList<NodeAddress>()
        discovery?.addresses()?.let { list += it }
        nodeUrl?.let { list += NodeAddress(it, if (it.startsWith("https")) NodeSource.INTERNET else NodeSource.SETTINGS) }
        return list
    }

    private val nodeLoop = Runnable { nodeTick() }

    /** Nowy adres z mDNS albo zmiana sieci: od razu. */
    fun nodeKick() = post {
        if (nodeInFlight) return@post
        handler.removeCallbacks(nodeLoop)
        nodeTick()
    }

    private fun nodeTick() {
        val c = core ?: return
        if (nodeInFlight) return
        val list = nodeLink.order(candidates())
        if (list.isEmpty()) {
            nodeLink.failed("nie znam adresu węzła")
            handler.postDelayed(nodeLoop, nodeLink.nextDelayMs())
            return
        }
        val (body, sent) = nodeLink.prepare()
        nodeInFlight = true
        val t0 = SystemClock.elapsedRealtime()
        io.execute {
            var err = "?"
            for (a in list) {
                try {
                    val res = http.post(a.syncUrl, body, HTTP_TIMEOUT_MS)
                    post { nodeDone(c) { handleNode(c, a, res, sent, SystemClock.elapsedRealtime() - t0) } }
                    return@execute
                } catch (e: Exception) {
                    err = "${a.baseUrl}: ${e.message ?: e.javaClass.simpleName}"
                }
            }
            post { nodeDone(c) { nodeLink.failed(err) } }
        }
    }

    private fun handleNode(c: MeshCore, a: NodeAddress, res: ByteArray, sent: Int, ms: Long) {
        val before = c.bag.all().map { it.id }.toHashSet()
        try {
            val r = nodeLink.handle(a, res, sent)
            Log.i(TAG, "węzeł ${a.baseUrl}: wysłano $sent, NODE_ACK ${r.acks}, out ${r.out}, nowe ${r.accepted}, migawka ${r.snap}, $ms ms")
            c.afterNodeSync(r, c.bag.all().filter { it.id !in before })
        } catch (e: Exception) {
            nodeLink.failed("${a.baseUrl}: ${e.message}")
        }
    }

    private fun nodeDone(c: MeshCore, block: () -> Unit) {
        nodeInFlight = false
        block()
        fanOut.onStatusChanged()
        if (nearby != null) {
            handler.removeCallbacks(nodeLoop)
            handler.postDelayed(nodeLoop, nodeLink.nextDelayMs())
        }
    }

    // ── stan dla wtyczki i powiadomienia ──

    class Status(
        val mode: MeshMode,
        val peersNearby: Int,
        val found: Int,
        val carrying: Int,
        val carryingSos: Int,
        val nodeReachable: Boolean,
        val lastAckAt: Long?,
        val nodeError: String?,
        val nodeUrl: String?,
        val radioOn: Boolean,
        val advertising: Boolean,
        val discovering: Boolean,
        val received: Int,
        val sent: Int,
        val rejected: Int,
    )

    /** Tylko na wątku rdzenia. */
    fun status(c: MeshCore): Status {
        val (carrying, sos) = c.bag.carrying()
        val n = nearby
        val ok = nodeLink.lastOk
        return Status(
            mode = scheduler.mode,
            peersNearby = c.peersNearby,
            found = n?.foundCount ?: 0,
            carrying = carrying,
            carryingSos = sos,
            nodeReachable = nodeLink.hasNode(),
            lastAckAt = ok?.at,
            nodeError = nodeLink.lastError,
            nodeUrl = nodeLink.current?.baseUrl ?: nodeUrl,
            radioOn = n != null,
            advertising = n?.advertising == true,
            discovering = n?.discovering == true,
            received = c.counters.received,
            sent = c.counters.sent,
            rejected = c.counters.rejected,
        )
    }
}
