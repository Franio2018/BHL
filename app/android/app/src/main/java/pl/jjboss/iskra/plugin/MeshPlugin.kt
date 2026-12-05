// Wtyczka `Mesh` (PLAN.md, pkt 6; W-J2.3): UI w WebView rozmawia z MeshService zamiast prowadzić własną
// torbę i sesje. Podpis, zapis, plotka i sync z węzłem są w Kotlinie, więc zabicie WebView nie przerywa
// przekazywania zdarzeń. Kontrakt po stronie TS: app/src/mesh/kotlin-mesh-api.ts (`MeshApi`).
//
// Metody: start, stop, identity, publish, cancel, bag, snapshots, status, setRole, setNodeUrl,
//         checkPermissions, requestPermissions({kinds}), battery, lastFix
// Zdarzenia: bag, status, nearbySos ({raw: base64})
package pl.jjboss.iskra.plugin

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Base64
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import pl.jjboss.iskra.mesh.BagEntry
import pl.jjboss.iskra.mesh.Event
import pl.jjboss.iskra.mesh.MeshCore
import pl.jjboss.iskra.mesh.MeshListener
import pl.jjboss.iskra.nearby.NearbyPermissions
import pl.jjboss.iskra.service.MeshRuntime
import pl.jjboss.iskra.service.MeshService

@CapacitorPlugin(
    name = "Mesh",
    permissions = [
        Permission(alias = NearbyPermissions.ALIAS_LOCATION, strings = [NearbyPermissions.FINE_LOCATION, NearbyPermissions.COARSE_LOCATION]),
        Permission(
            alias = NearbyPermissions.ALIAS_BLUETOOTH,
            strings = [NearbyPermissions.BLUETOOTH_SCAN, NearbyPermissions.BLUETOOTH_ADVERTISE, NearbyPermissions.BLUETOOTH_CONNECT],
        ),
        Permission(alias = NearbyPermissions.ALIAS_WIFI, strings = [NearbyPermissions.NEARBY_WIFI_DEVICES]),
        Permission(alias = MeshPlugin.ALIAS_NOTIFICATIONS, strings = [MeshPlugin.POST_NOTIFICATIONS]),
    ],
)
class MeshPlugin : Plugin() {
    companion object {
        const val ALIAS_NOTIFICATIONS = "notifications"
        const val POST_NOTIFICATIONS = "android.permission.POST_NOTIFICATIONS"
        private val ROLES = setOf("resident", "operator", "team", "staff", "sms_gateway")
    }

    private val listener = object : MeshListener {
        override fun onBagChanged() = notifyListeners("bag", JSObject())
        override fun onStatusChanged() = notifyListeners("status", JSObject())
        override fun onNearbySos(event: Event) = notifyListeners("nearbySos", JSObject().put("raw", b64(event.raw)))
    }

    override fun load() {
        MeshRuntime.addListener(listener)
    }

    override fun handleOnResume() {
        MeshRuntime.foreground = true
        super.handleOnResume()
    }

    override fun handleOnPause() {
        MeshRuntime.foreground = false
        super.handleOnPause()
    }

    override fun handleOnDestroy() {
        MeshRuntime.removeListener(listener)
        super.handleOnDestroy()
    }

    /** Na wątku rdzenia; wyjątek → `reject` z komunikatem. */
    private fun <T> onCore(call: PluginCall, block: (MeshCore) -> T, ok: (T) -> JSObject?) {
        MeshRuntime.call(context, block) { r ->
            r.fold({ v -> ok(v)?.let { call.resolve(it) } ?: call.resolve() }, { e -> call.reject(e.message ?: e.javaClass.simpleName) })
        }
    }

    // ── cykl życia ──

    @PluginMethod
    fun start(call: PluginCall) {
        val missing = NearbyPermissions.missing(Build.VERSION.SDK_INT) { getPermissionState(aliasOf(it)) == PermissionState.GRANTED }
        if (missing.isNotEmpty()) return call.reject("brak zgód: ${missing.joinToString()}")
        if (!MeshService.start(context)) return call.reject("Android nie pozwolił uruchomić usługi")
        onCore(call, { it.self }) { null }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        MeshService.stop(context)
        call.resolve()
    }

    @PluginMethod
    fun identity(call: PluginCall) = onCore(call, { it.self }) { JSObject().put("publicKey", it) }

    // ── zdarzenia ──

    @PluginMethod
    fun publish(call: PluginCall) {
        val type = call.getString("type") ?: return call.reject("brak type")
        val data = try {
            JsData.toEventData(call.getObject("data") ?: JSObject())
        } catch (e: IllegalArgumentException) {
            return call.reject(e.message)
        }
        val hold = call.getLong("holdMs")
        onCore(call, { it.publish(type, data, hold) }) { e ->
            JSObject().put("id", e.id).apply { e.holdUntil?.let { put("holdUntil", it) } }
        }
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("brak id")
        onCore(call, { it.cancel(id) }) { JSObject().put("ok", it) }
    }

    @PluginMethod
    fun bag(call: PluginCall) = onCore(call, { c -> c.bag.all().map { item(c, it) } }) { items ->
        JSObject().put("items", JSArray(items))
    }

    @PluginMethod
    fun snapshots(call: PluginCall) = onCore(call, { c -> c.bag.snapshots().map { b64(it.raw) } }) {
        JSObject().put("items", JSArray(it))
    }

    private fun item(c: MeshCore, e: BagEntry): JSObject = JSObject()
        .put("raw", b64(e.raw))
        .put("hops", e.hops)
        .put("via", e.via.code)
        .put("own", e.own)
        .put("relayedTo", c.bag.forwardedCount(e.id))
        .apply {
            e.deliveredAt?.let { put("deliveredAt", it) }
            e.holdUntil?.let { put("holdUntil", it) }
        }

    // ── stan i ustawienia ──

    @PluginMethod
    fun status(call: PluginCall) = onCore(call, { MeshRuntime.status(it) }) { s ->
        val meshState = when {
            !s.radioOn -> "off"
            s.peersNearby > 0 -> "working"
            s.advertising || s.discovering -> "idle"
            else -> "error"
        }
        val nodeState = when {
            !s.radioOn -> "off"
            s.nodeReachable -> "working"
            s.nodeError != null -> "error"
            else -> "idle"
        }
        val links = JSArray()
            .put(JSObject().put("name", "mesh").put("state", meshState).put("detail", "${s.peersNearby} połączonych, widzę ${s.found}"))
            .put(JSObject().put("name", "node").put("state", nodeState).apply { (s.nodeError ?: s.nodeUrl)?.let { put("detail", it) } })
        JSObject()
            .put("mode", s.mode.code)
            .put("peersNearby", s.peersNearby)
            .put("carrying", s.carrying)
            .put("carryingSos", s.carryingSos)
            .put("node", JSObject().put("reachable", s.nodeReachable).apply { s.lastAckAt?.let { put("lastAckAt", it) } })
            .put("links", links)
            .put("counters", JSObject().put("received", s.received).put("sent", s.sent).put("rejected", s.rejected))
    }

    @PluginMethod
    fun setRole(call: PluginCall) {
        val role = call.getString("role")
        if (role !in ROLES) return call.reject("nieznana rola: $role")
        MeshRuntime.call(context, { MeshRuntime.role = role!! }) { call.resolve() }
    }

    /** Adres węzła z ustawień albo QR (zapas dla mDNS). Pusty = tylko mDNS. */
    @PluginMethod
    fun setNodeUrl(call: PluginCall) {
        val url = call.getString("url")
        MeshRuntime.call(context, { MeshRuntime.nodeUrl = url }) {
            MeshRuntime.nodeKick()
            call.resolve()
        }
    }

    @PluginMethod
    fun battery(call: PluginCall) = call.resolve(JSObject().apply { MeshRuntime.battery?.let { put("level", it) } })

    /** Ostatni fix z MeshService w stopniach (`Fix` w app/src/api/mesh.ts); `{}`, gdy jeszcze go nie ma. */
    @PluginMethod
    fun lastFix(call: PluginCall) = onCore(call, { it.lastFix }) { f ->
        JSObject().apply {
            if (f != null) put("lat", f.lat / 1e6).put("lon", f.lon / 1e6).put("accuracy", f.acc).put("ts", f.fixTs)
        }
    }

    // ── zgody (W-01.4) ──

    private fun aliasOf(permission: String) = when (permission) {
        NearbyPermissions.FINE_LOCATION, NearbyPermissions.COARSE_LOCATION -> NearbyPermissions.ALIAS_LOCATION
        NearbyPermissions.NEARBY_WIFI_DEVICES -> NearbyPermissions.ALIAS_WIFI
        else -> NearbyPermissions.ALIAS_BLUETOOTH
    }

    private fun stateOf(alias: String): String = when (getPermissionState(alias)) {
        PermissionState.GRANTED -> "granted"
        PermissionState.DENIED -> "denied"
        else -> "prompt"
    }

    private fun batteryExempt(): Boolean =
        (context.getSystemService(android.content.Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(context.packageName)

    private fun permissionsResult(): JSObject {
        val sdk = Build.VERSION.SDK_INT
        val nearby = NearbyPermissions.aliases(sdk).filter { it != NearbyPermissions.ALIAS_LOCATION }.map(::stateOf)
        val nearbyState = when {
            nearby.isEmpty() || nearby.all { it == "granted" } -> "granted"
            nearby.any { it == "denied" } -> "denied"
            else -> "prompt"
        }
        return JSObject()
            .put("nearby", nearbyState)
            .put("location", stateOf(NearbyPermissions.ALIAS_LOCATION))
            .put("notifications", if (sdk >= 33) stateOf(ALIAS_NOTIFICATIONS) else "granted")
            .put("battery", if (batteryExempt()) "granted" else "prompt")
    }

    @PluginMethod
    override fun checkPermissions(call: PluginCall) = call.resolve(permissionsResult())

    /**
     * `kinds`: nearby, location, notifications, battery (domyślnie nearby + location jak w DEMO).
     * `battery`: systemowe okno wyjątku z optymalizacji to osobna aktywność; odpowiadamy dopiero
     * po jej zamknięciu ([batteryDone]), inaczej UI uznałby „jeszcze nie” za odmowę.
     */
    @SuppressLint("BatteryLife") // wyjątek z optymalizacji: PROTOKOL_MESH.md, pkt 10 (Samsung usypia aplikacje)
    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val kinds = kindsOf(call)
        if ("battery" in kinds && !batteryExempt()) {
            val ask = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
            val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            val intent = if (ask.resolveActivity(context.packageManager) != null) ask else fallback
            try {
                return startActivityForResult(call, intent, "batteryDone")
            } catch (_: Exception) {
                // brak ekranu w systemie: idź dalej bez wyjątku z optymalizacji
            }
        }
        requestRuntime(call, kinds)
    }

    @ActivityCallback
    private fun batteryDone(call: PluginCall, @Suppress("UNUSED_PARAMETER") result: ActivityResult) = requestRuntime(call, kindsOf(call))

    private fun kindsOf(call: PluginCall): List<String> = call.getArray("kinds")?.toList<String>() ?: listOf("nearby", "location")

    /** Zgody czasu działania (okno systemu przez Capacitora). */
    private fun requestRuntime(call: PluginCall, kinds: List<String>) {
        val sdk = Build.VERSION.SDK_INT
        val aliases = ArrayList<String>()
        if ("location" in kinds || "nearby" in kinds) aliases += NearbyPermissions.ALIAS_LOCATION
        if ("nearby" in kinds) aliases += NearbyPermissions.aliases(sdk).filter { it != NearbyPermissions.ALIAS_LOCATION }
        if ("notifications" in kinds && sdk >= 33) aliases += ALIAS_NOTIFICATIONS
        val todo = aliases.distinct().filter { getPermissionState(it) != PermissionState.GRANTED }
        if (todo.isEmpty()) return call.resolve(permissionsResult())
        requestPermissionForAliases(todo.toTypedArray(), call, "permissionsDone")
    }

    @PermissionCallback
    private fun permissionsDone(call: PluginCall) = call.resolve(permissionsResult())

    private fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.NO_WRAP)
}
