package pl.jjboss.iskra.nearby

import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import android.view.WindowManager
import androidx.core.content.ContextCompat
import android.content.pm.PackageManager
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.ConnectionsClient
import com.google.android.gms.nearby.connection.ConnectionsStatusCodes
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy

/**
 * Cienka wtyczka `Nearby` (wersja DEMO, PLAN.md, pkt 0.2): ogłasza i szuka stale (`P2P_CLUSTER`),
 * akceptuje połączenia bez kliknięcia i przenosi bajty. Logika sesji plotki jest w TS (app/src/mesh/).
 * Kod na bazie spike'a S-1 (spikes/s1-nearby); decyzje o łączeniu w [PeerTable] (testy JUnit).
 *
 * Zdarzenia do JS: found, lost, connected, disconnected ({endpointId, name}), bytes ({endpointId, data: base64}),
 * state ({advertising, discovering, found, pending, connected}), log ({msg}).
 */
@CapacitorPlugin(
    name = "Nearby",
    permissions = [
        Permission(alias = NearbyPermissions.ALIAS_LOCATION, strings = [NearbyPermissions.FINE_LOCATION, NearbyPermissions.COARSE_LOCATION]),
        Permission(
            alias = NearbyPermissions.ALIAS_BLUETOOTH,
            strings = [NearbyPermissions.BLUETOOTH_SCAN, NearbyPermissions.BLUETOOTH_ADVERTISE, NearbyPermissions.BLUETOOTH_CONNECT],
        ),
        Permission(alias = NearbyPermissions.ALIAS_WIFI, strings = [NearbyPermissions.NEARBY_WIFI_DEVICES]),
    ],
)
class NearbyPlugin : Plugin() {

    companion object {
        const val TAG = "IskraNearby"
    }

    private val client: ConnectionsClient by lazy { Nearby.getConnectionsClient(context) }
    private val main = Handler(Looper.getMainLooper())
    private val t0 = SystemClock.elapsedRealtime()

    private var peers = PeerTable("")
    private var serviceId = ""
    private var running = false
    private var advertising = false
    private var discovering = false

    // ── metody dla JS ────────────────────────────────────────────────────────

    @PluginMethod
    fun start(call: PluginCall) {
        val sid = call.getString("serviceId")
        val name = call.getString("name")
        if (sid.isNullOrEmpty() || name.isNullOrEmpty()) return call.reject("brak serviceId albo name")
        main.post {
            if (running) stopAll()
            serviceId = sid
            peers = PeerTable(name)
            running = true
            log("START jako $name, ${Build.MODEL}, Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
            client.startAdvertising(name, serviceId, lifecycle, AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build())
                .addOnSuccessListener { advertising = true; log("Ogłaszanie: OK"); emitState() }
                .addOnFailureListener { advertising = false; log("Ogłaszanie: BŁĄD ${err(it)}"); emitState() }
            beginDiscovery()
            main.postDelayed(watchdog, PeerTable.REDISCOVER_MS)
            emitState()
            call.resolve()
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        main.post { stopAll(); call.resolve() }
    }

    @PluginMethod
    fun send(call: PluginCall) {
        val id = call.getString("endpointId") ?: return call.reject("brak endpointId")
        val data = call.getString("data") ?: return call.reject("brak data")
        val bytes = try { Base64.decode(data, Base64.DEFAULT) } catch (e: IllegalArgumentException) { return call.reject("zły base64") }
        if (bytes.size > ConnectionsClient.MAX_BYTES_DATA_SIZE) return call.reject("ramka za duża: ${bytes.size} B")
        client.sendPayload(id, Payload.fromBytes(bytes))
            .addOnSuccessListener { call.resolve() }
            .addOnFailureListener { e -> log("sendPayload do ${peers.name(id)} BŁĄD ${err(e)}"); call.reject(err(e)) }
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        val id = call.getString("endpointId") ?: return call.reject("brak endpointId")
        main.post { client.disconnectFromEndpoint(id); call.resolve() }
    }

    /** W-J2.1: ekran nie gaśnie, póki aplikacja jest na wierzchu. */
    @PluginMethod
    fun setKeepAwake(call: PluginCall) {
        val on = call.getBoolean("on", true) ?: true
        val act = activity ?: return call.reject("brak aktywności")
        act.runOnUiThread {
            if (on) act.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else act.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            call.resolve()
        }
    }

    @PluginMethod
    override fun checkPermissions(call: PluginCall) {
        call.resolve(permissionResult())
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val missing = NearbyPermissions.missing(Build.VERSION.SDK_INT, ::granted)
        if (missing.isEmpty()) return call.resolve(permissionResult())
        requestPermissionForAliases(NearbyPermissions.aliases(Build.VERSION.SDK_INT).toTypedArray(), call, "permissionsDone")
    }

    @PermissionCallback
    private fun permissionsDone(call: PluginCall) {
        val r = permissionResult()
        log("Zgody: ${if (r.getBoolean("granted")) "wszystkie" else "brak " + r.getJSONArray("missing")}")
        call.resolve(r)
    }

    private fun granted(p: String) = ContextCompat.checkSelfPermission(context, p) == PackageManager.PERMISSION_GRANTED

    private fun permissionResult(): JSObject {
        val missing = NearbyPermissions.missing(Build.VERSION.SDK_INT, ::granted)
        return JSObject().put("granted", missing.isEmpty()).put("missing", JSArray(missing))
    }

    override fun handleOnDestroy() {
        main.post { stopAll() }
        super.handleOnDestroy()
    }

    // ── Nearby ───────────────────────────────────────────────────────────────

    private fun stopAll() {
        if (!running) return
        running = false
        main.removeCallbacksAndMessages(null)
        client.stopAdvertising()
        client.stopDiscovery()
        client.stopAllEndpoints()
        advertising = false
        discovering = false
        peers.clear()
        log("STOP")
        emitState()
    }

    private fun beginDiscovery() {
        client.startDiscovery(serviceId, discovery, DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build())
            .addOnSuccessListener { discovering = true; log("Szukanie: OK"); emitState() }
            .addOnFailureListener { discovering = false; log("Szukanie: BŁĄD ${err(it)}"); emitState() }
    }

    private fun restartDiscovery(why: String) {
        if (!running) return
        log("Szukam od nowa: $why")
        client.stopDiscovery()
        discovering = false
        peers.forgetFound()
        beginDiscovery()
        emitState()
    }

    private val watchdog = object : Runnable {
        override fun run() {
            if (!running) return
            if (peers.idle()) restartDiscovery("nikogo nie widać od ${PeerTable.REDISCOVER_MS / 1000} s")
            main.postDelayed(this, PeerTable.REDISCOVER_MS)
        }
    }

    private fun scheduleConnect(id: String, delayMs: Long) {
        val table = peers
        main.postDelayed({
            if (!running || table !== peers) return@postDelayed
            when (val d = peers.decide(id)) {
                PeerTable.ConnectDecision.Connect -> connectTo(id)
                is PeerTable.ConnectDecision.Later -> scheduleConnect(id, d.delayMs)
                PeerTable.ConnectDecision.Skip -> Unit
            }
        }, delayMs)
    }

    private fun connectTo(id: String) {
        peers.onRequested(id)
        log("ŁĄCZĘ z ${peers.name(id)}")
        client.requestConnection(peers.myName, id, lifecycle)
            .addOnFailureListener { e ->
                val failure = when ((e as? ApiException)?.statusCode) {
                    ConnectionsStatusCodes.STATUS_ALREADY_CONNECTED_TO_ENDPOINT -> PeerTable.Failure.ALREADY_CONNECTED
                    ConnectionsStatusCodes.STATUS_ENDPOINT_UNKNOWN -> PeerTable.Failure.UNKNOWN_ENDPOINT
                    else -> PeerTable.Failure.OTHER
                }
                val retry = peers.onRequestFailed(id, failure)
                when {
                    failure == PeerTable.Failure.ALREADY_CONNECTED -> log("Już połączono z ${peers.name(id)}")
                    retry == null -> log("requestConnection BŁĄD ${err(e)}, zapominam ${peers.name(id)} (znajdzie się przy szukaniu)")
                    else -> {
                        log("requestConnection BŁĄD ${err(e)}, ponowię za ${retry / 1000} s")
                        scheduleConnect(id, retry)
                    }
                }
                emitState()
            }
        emitState()
    }

    private val discovery = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(id: String, info: DiscoveredEndpointInfo) {
            if (!running) return
            val delay = peers.onFound(id, info.endpointName, now())
            log("ZNALEZIONO ${info.endpointName} [$id]")
            emit("found", id)
            scheduleConnect(id, delay)
            emitState()
        }

        override fun onEndpointLost(id: String) {
            peers.onLost(id)
            log("ZNIKNĄŁ ${peers.name(id)}")
            emit("lost", id)
            emitState()
        }
    }

    private val lifecycle = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(id: String, info: ConnectionInfo) {
            peers.onInitiated(id, info.endpointName)
            val dir = if (info.isIncomingConnection) "przychodzące" else "wychodzące"
            log("INICJACJA z ${info.endpointName} ($dir), akceptuję bez kliknięcia")
            client.acceptConnection(id, payloads).addOnFailureListener { log("acceptConnection BŁĄD ${err(it)}") }
        }

        override fun onConnectionResult(id: String, res: ConnectionResolution) {
            if (res.status.isSuccess) {
                val since = peers.onResult(id, true, now())
                log("POŁĄCZONO z ${peers.name(id)}${since?.let { ", $it ms od znalezienia" } ?: ""}")
                emit("connected", id)
            } else {
                val retry = peers.onResult(id, false, now())
                if (retry == null) log("Połączenie z ${peers.name(id)} nieudane: ${res.status.statusCode}, zapominam (znajdzie się przy szukaniu)")
                else {
                    log("Połączenie z ${peers.name(id)} nieudane: ${res.status.statusCode}, ponowię za ${retry / 1000} s")
                    scheduleConnect(id, retry)
                }
            }
            emitState()
        }

        override fun onDisconnected(id: String) {
            log("ROZŁĄCZONO z ${peers.name(id)}")
            emit("disconnected", id)
            when (val next = peers.onDisconnected(id)) {
                is PeerTable.AfterDisconnect.Reconnect -> scheduleConnect(id, next.delayMs)
                PeerTable.AfterDisconnect.Rediscover -> restartDiscovery("rozłączono z telefonem, którego już nie widać")
            }
            emitState()
        }
    }

    private val payloads = object : PayloadCallback() {
        override fun onPayloadReceived(id: String, p: Payload) {
            val bytes = p.asBytes() ?: return
            notifyListeners("bytes", JSObject().put("endpointId", id).put("data", Base64.encodeToString(bytes, Base64.NO_WRAP)))
        }

        override fun onPayloadTransferUpdate(id: String, update: PayloadTransferUpdate) {}
    }

    // ── zdarzenia do JS ──────────────────────────────────────────────────────

    private fun emit(event: String, id: String) {
        notifyListeners(event, JSObject().put("endpointId", id).put("name", peers.name(id)))
    }

    private fun emitState() {
        notifyListeners(
            "state",
            JSObject()
                .put("advertising", advertising)
                .put("discovering", discovering)
                .put("found", peers.foundCount)
                .put("pending", peers.pendingCount)
                .put("connected", peers.connectedIds.size),
        )
    }

    private fun log(msg: String) {
        val line = "+${"%.1f".format(java.util.Locale.ROOT, now() / 1000.0)}s $msg"
        Log.i(TAG, line)
        notifyListeners("log", JSObject().put("msg", line))
    }

    private fun err(e: Exception): String = if (e is ApiException) "${e.statusCode} (${e.message})" else e.toString()
    private fun now() = SystemClock.elapsedRealtime() - t0
}
