package pl.jjboss.iskra.s1

import android.Manifest
import android.app.Activity
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.location.LocationManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.util.TypedValue
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.ConnectionsStatusCodes
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Spike S-1: dwa telefony same się znajdują, łączą (bez kliknięcia) i wymieniają 1 KB w obie strony.
 * Kod wyrzucalny. Nie jest częścią ISKRY, nie kopiować do app/.
 */
class MainActivity : Activity() {

    companion object {
        const val SERVICE_ID = "pl.jjboss.iskra.s1"
        const val TAG = "IskraS1"
        const val PAYLOAD_SIZE = 1024
        const val PING_EVERY_MS = 5_000L
        const val RETRY_MS = 3_000L
        const val FALLBACK_MS = 8_000L // po tym czasie inicjuje także strona o większej nazwie
        const val REDISCOVER_MS = 15_000L // bez połączenia: co tyle restartujemy szukanie
        const val PERM_REQ = 1
    }

    private val client by lazy { Nearby.getConnectionsClient(this) }
    private val handler = Handler(Looper.getMainLooper())
    private val t0 = SystemClock.elapsedRealtime()
    private val myName = Build.MODEL.replace(' ', '_').take(16) + "-" +
        (1..4).map { "0123456789abcdef".random() }.joinToString("")

    private val names = HashMap<String, String>()   // endpointId -> nazwa drugiej strony
    private val foundAt = HashMap<String, Long>()   // endpointId -> kiedy znaleziony (ms od startu)
    private val pending = HashSet<String>()         // połączenie w toku
    private val connected = LinkedHashSet<String>()
    private var running = false
    private var seq = 0

    private lateinit var statusView: TextView
    private lateinit var logView: TextView
    private lateinit var scroll: ScrollView
    private lateinit var startBtn: Button
    private lateinit var screenBtn: Button
    private var keepScreenOn = true
    private val logBuf = StringBuilder()
    private val clock = SimpleDateFormat("HH:mm:ss", Locale.ROOT)

    // ---------- cykl życia ----------

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        applyScreenFlag()
        logEnvironment()
        val missing = requiredPermissions().filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) start() else requestPermissions(missing.toTypedArray(), PERM_REQ)
    }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        perms.forEachIndexed { i, p ->
            val ok = results.getOrNull(i) == PackageManager.PERMISSION_GRANTED
            log("Zgoda ${p.substringAfterLast('.')}: ${if (ok) "TAK" else "NIE"}")
        }
        start() // startujemy także bez zgód: błąd Nearby trafi do logu, a o to chodzi w spike'u
    }

    override fun onDestroy() {
        stop()
        super.onDestroy()
    }

    private fun requiredPermissions(): List<String> {
        val p = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        if (Build.VERSION.SDK_INT >= 31) {
            p += Manifest.permission.BLUETOOTH_SCAN
            p += Manifest.permission.BLUETOOTH_ADVERTISE
            p += Manifest.permission.BLUETOOTH_CONNECT
        }
        if (Build.VERSION.SDK_INT >= 33) p += Manifest.permission.NEARBY_WIFI_DEVICES
        return p
    }

    // ---------- Nearby ----------

    private fun start() {
        if (running) return
        running = true
        log("START jako $myName, strategia P2P_CLUSTER")
        client.startAdvertising(myName, SERVICE_ID, lifecycle,
            AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build())
            .addOnSuccessListener { log("Ogłaszanie: OK") }
            .addOnFailureListener { log("Ogłaszanie: BŁĄD ${err(it)}") }
        beginDiscovery()
        handler.postDelayed(watchdog, REDISCOVER_MS)
        updateUi()
    }

    private fun beginDiscovery() {
        client.startDiscovery(SERVICE_ID, discovery,
            DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build())
            .addOnSuccessListener { log("Szukanie: OK") }
            .addOnFailureListener { log("Szukanie: BŁĄD ${err(it)}") }
    }

    /**
     * Nearby nie zgłasza drugi raz telefonu, który zniknął w trakcie trwającego szukania.
     * Po rozłączeniu (i co REDISCOVER_MS bez połączenia) zaczynamy szukanie od nowa.
     */
    private fun restartDiscovery(why: String) {
        if (!running) return
        log("Szukam od nowa: $why")
        client.stopDiscovery()
        foundAt.keys.retainAll(connected + pending)
        beginDiscovery()
        updateUi()
    }

    private val watchdog = object : Runnable {
        override fun run() {
            if (!running) return
            if (connected.isEmpty() && pending.isEmpty() && foundAt.isEmpty()) {
                restartDiscovery("nikogo nie widać od ${REDISCOVER_MS / 1000} s")
            }
            handler.postDelayed(this, REDISCOVER_MS)
        }
    }

    private fun stop() {
        if (!running) return
        running = false
        handler.removeCallbacksAndMessages(null)
        client.stopAdvertising()
        client.stopDiscovery()
        client.stopAllEndpoints()
        pending.clear(); connected.clear(); foundAt.clear()
        log("STOP")
        updateUi()
    }

    /** Inicjuje strona o mniejszej nazwie; druga dołącza po FALLBACK_MS, gdyby pierwsza nas nie widziała. */
    private fun scheduleConnect(id: String, delayMs: Long) {
        val remote = names[id] ?: return
        val iInitiate = myName < remote
        val delay = if (iInitiate) delayMs else delayMs + FALLBACK_MS
        handler.postDelayed({
            if (running && foundAt.containsKey(id) && id !in connected && id !in pending) {
                connectTo(id, if (iInitiate) "inicjuję (mniejsza nazwa)" else "zapas: druga strona nie zainicjowała")
            }
        }, delay)
    }

    private fun connectTo(id: String, why: String) {
        pending += id
        log("ŁĄCZĘ z ${nm(id)}: $why")
        client.requestConnection(myName, id, lifecycle)
            .addOnFailureListener { e ->
                pending -= id
                if ((e as? ApiException)?.statusCode == ConnectionsStatusCodes.STATUS_ALREADY_CONNECTED_TO_ENDPOINT) {
                    log("Już połączono z ${nm(id)}")
                } else {
                    log("requestConnection BŁĄD ${err(e)}, ponowię")
                    scheduleConnect(id, RETRY_MS)
                }
                updateUi()
            }
        updateUi()
    }

    private val discovery = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(id: String, info: DiscoveredEndpointInfo) {
            names[id] = info.endpointName
            foundAt[id] = now()
            log("ZNALEZIONO ${info.endpointName} [$id]")
            scheduleConnect(id, 0)
            updateUi()
        }

        override fun onEndpointLost(id: String) {
            foundAt.remove(id)
            log("ZNIKNĄŁ ${nm(id)}")
            updateUi()
        }
    }

    private val lifecycle = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(id: String, info: ConnectionInfo) {
            names[id] = info.endpointName
            pending += id
            val dir = if (info.isIncomingConnection) "przychodzące" else "wychodzące"
            log("INICJACJA z ${info.endpointName} ($dir), akceptuję bez kliknięcia")
            client.acceptConnection(id, payloads)
                .addOnFailureListener { log("acceptConnection BŁĄD ${err(it)}") }
        }

        override fun onConnectionResult(id: String, res: ConnectionResolution) {
            pending -= id
            if (res.status.isSuccess) {
                connected += id
                val since = foundAt[id]?.let { ", ${now() - it} ms od znalezienia" } ?: ""
                log("POŁĄCZONO z ${nm(id)}$since")
                sendPing(id)
            } else {
                log("Połączenie z ${nm(id)} nieudane: ${res.status.statusCode} ${res.status.statusMessage ?: ""}")
                scheduleConnect(id, RETRY_MS)
            }
            updateUi()
        }

        override fun onDisconnected(id: String) {
            connected -= id
            log("ROZŁĄCZONO z ${nm(id)}")
            if (foundAt.containsKey(id)) scheduleConnect(id, RETRY_MS)
            else restartDiscovery("rozłączono z telefonem, którego już nie widać")
            updateUi()
        }
    }

    // Pakiet ma zawsze 1 KB: nagłówek tekstowy w pierwszej linii, reszta to wypełnienie.
    private fun packet(header: String): ByteArray {
        val out = ByteArray(PAYLOAD_SIZE) { '.'.code.toByte() }
        val h = (header + "\n").toByteArray(Charsets.UTF_8)
        System.arraycopy(h, 0, out, 0, minOf(h.size, PAYLOAD_SIZE))
        return out
    }

    private fun sendPing(id: String) {
        if (id !in connected) return
        val s = ++seq
        client.sendPayload(id, Payload.fromBytes(packet("PING $s ${SystemClock.elapsedRealtime()}")))
            .addOnFailureListener { log("sendPayload BŁĄD ${err(it)}") }
        log("→ PING #$s do ${nm(id)} ($PAYLOAD_SIZE B)")
    }

    private val payloads = object : PayloadCallback() {
        override fun onPayloadReceived(id: String, p: Payload) {
            val bytes = p.asBytes() ?: return
            val parts = String(bytes, Charsets.UTF_8).substringBefore('\n').split(' ')
            try {
                when (parts[0]) {
                    "PING" -> {
                        log("← PING #${parts[1]} od ${nm(id)} (${bytes.size} B), odsyłam PONG")
                        client.sendPayload(id, Payload.fromBytes(packet("PONG ${parts[1]} ${parts[2]}")))
                            .addOnFailureListener { log("sendPayload BŁĄD ${err(it)}") }
                    }
                    "PONG" -> {
                        val rtt = SystemClock.elapsedRealtime() - parts[2].toLong()
                        log("← PONG #${parts[1]} od ${nm(id)} (${bytes.size} B), w obie strony $rtt ms")
                        handler.postDelayed({ sendPing(id) }, PING_EVERY_MS)
                    }
                    else -> log("← nieznany pakiet ${bytes.size} B od ${nm(id)}")
                }
            } catch (e: Exception) {
                log("← uszkodzony pakiet od ${nm(id)}: $e")
            }
        }

        override fun onPayloadTransferUpdate(id: String, update: PayloadTransferUpdate) {}
    }

    // ---------- diagnostyka ----------

    @Suppress("DEPRECATION")
    private fun logEnvironment() {
        log("Telefon: ${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
        val gms = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this)
        val gmsVer = try {
            packageManager.getPackageInfo("com.google.android.gms", 0).versionName
        } catch (e: Exception) { "brak" }
        log("Usługi Google Play: ${if (gms == ConnectionResult.SUCCESS) "OK" else "PROBLEM (kod $gms)"}, wersja $gmsVer")
        val bt = try {
            (getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter?.isEnabled
        } catch (e: Exception) { null }
        log("Bluetooth: ${when (bt) { true -> "włączony"; false -> "WYŁĄCZONY"; else -> "nie wiadomo" }}")
        val wifi = try {
            (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager).isWifiEnabled
        } catch (e: Exception) { null }
        log("Wi-Fi: ${when (wifi) { true -> "włączone"; false -> "WYŁĄCZONE"; else -> "nie wiadomo" }}")
        val loc = try {
            if (Build.VERSION.SDK_INT >= 28) (getSystemService(Context.LOCATION_SERVICE) as LocationManager).isLocationEnabled
            else Settings.Secure.getInt(contentResolver, Settings.Secure.LOCATION_MODE) != 0
        } catch (e: Exception) { null }
        log("Lokalizacja: ${when (loc) { true -> "włączona"; false -> "wyłączona"; else -> "nie wiadomo" }}")
        val airplane = Settings.Global.getInt(contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) != 0
        log("Tryb samolotowy: ${if (airplane) "TAK" else "nie"}")
    }

    private fun err(e: Exception): String =
        if (e is ApiException) "${e.statusCode} (${e.message})" else e.toString()

    private fun nm(id: String) = names[id] ?: id
    private fun now() = SystemClock.elapsedRealtime() - t0

    private fun log(msg: String) {
        val line = "${clock.format(Date())} +${"%.1f".format(Locale.ROOT, now() / 1000.0)}s  $msg"
        Log.i(TAG, line)
        logBuf.append(line).append('\n')
        if (::logView.isInitialized) {
            logView.append(line + "\n")
            scroll.post { scroll.fullScroll(ScrollView.FOCUS_DOWN) }
        }
    }

    // ---------- interfejs ----------

    private fun buildUi() {
        val dp = resources.displayMetrics.density
        fun button(label: String, onClick: () -> Unit) = Button(this).apply {
            text = label
            textSize = 16f
            minimumHeight = (56 * dp).toInt()
            setOnClickListener { onClick() }
        }

        statusView = TextView(this).apply {
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
            setTypeface(typeface, Typeface.BOLD)
            setPadding(0, 0, 0, (8 * dp).toInt())
        }
        startBtn = button("Stop") { if (running) stop() else start() }
        screenBtn = button("") { keepScreenOn = !keepScreenOn; applyScreenFlag() }
        val shareBtn = button("Udostępnij log") {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, "ISKRA S-1 $myName")
                .putExtra(Intent.EXTRA_TEXT, logBuf.toString())
            startActivity(Intent.createChooser(send, "Wyślij log S-1"))
        }
        logView = TextView(this).apply {
            setTextColor(Color.rgb(220, 220, 220))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = Typeface.MONOSPACE
            setTextIsSelectable(true)
            text = logBuf.toString()
        }
        scroll = ScrollView(this).apply { addView(logView) }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.BLACK)
            val pad = (16 * dp).toInt()
            setPadding(pad, pad, pad, pad)
            addView(statusView, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(startBtn, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(screenBtn, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(shareBtn, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        }
        setContentView(root)
        updateUi()
    }

    private fun applyScreenFlag() {
        if (keepScreenOn) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (::screenBtn.isInitialized) {
            screenBtn.text = if (keepScreenOn) "Ekran: nie gaśnie (zmień)" else "Ekran: może zgasnąć (zmień)"
        }
        log(if (keepScreenOn) "Ekran nie gaśnie" else "Ekran może zgasnąć (test przy zgaszonym ekranie)")
    }

    private fun updateUi() {
        if (!::statusView.isInitialized) return
        val peers = connected.joinToString { nm(it) }
        statusView.text = when {
            !running -> "Zatrzymane · $myName"
            connected.isNotEmpty() -> "Połączono (${connected.size}): $peers\nJa: $myName"
            pending.isNotEmpty() -> "Łączę… (widzę ${foundAt.size})\nJa: $myName"
            foundAt.isNotEmpty() -> "Widzę ${foundAt.size}, czekam na połączenie\nJa: $myName"
            else -> "Szukam telefonów…\nJa: $myName"
        }
        startBtn.text = if (running) "Stop" else "Start"
    }
}
