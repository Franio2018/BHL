// MeshService (W-J2.2, N-09): usługa pierwszoplanowa typu `connectedDevice` ze stałym powiadomieniem
// (tryb pracy, sąsiedzi, „niosę N”), start po BOOT_COMPLETED. Trzyma radio (MeshRuntime.startRadio),
// baterię dla Schedulera i powiadomienie „🚑 Ekipa w drodze” (W-15.4). Logika jest w MeshRuntime / :mesh.
//
// Blokada CPU (PARTIAL_WAKE_LOCK) tylko w trybie aktywnym i latarni: wtedy telefon ma coś pilnego. W czuwaniu
// ogłasza się Nearby (proces Usług Google Play), a okna szukania mogą się przesuwać w Doze (pomiar: T-BATT).
package pl.jjboss.iskra.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import pl.jjboss.iskra.MainActivity
import pl.jjboss.iskra.R
import pl.jjboss.iskra.mesh.BagEntry
import pl.jjboss.iskra.mesh.Event
import pl.jjboss.iskra.mesh.MeshListener
import pl.jjboss.iskra.mesh.MeshMode

class MeshService : Service() {
    companion object {
        private const val TAG = "IskraMeshService"
        private const val CHANNEL_STATUS = "mesh-status"
        private const val CHANNEL_ALERTS = "mesh-alerts"
        private const val ID_STATUS = 1
        private const val ID_ASSIGN = 2

        /** Uruchamia usługę (zgody muszą być dane; inaczej Android odmówi typu `connectedDevice`). */
        fun start(context: Context): Boolean = try {
            MeshRuntime.setEnabled(context, true)
            ContextCompat.startForegroundService(context, Intent(context, MeshService::class.java))
            true
        } catch (e: Exception) {
            Log.w(TAG, "start: ${e.message}")
            false
        }

        fun stop(context: Context) {
            MeshRuntime.setEnabled(context, false)
            context.stopService(Intent(context, MeshService::class.java))
        }
    }

    private lateinit var nm: NotificationManager
    private var wakeLock: PowerManager.WakeLock? = null
    private var lastText = ""

    private val batteryReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
            if (level >= 0 && scale > 0) MeshRuntime.battery = level * 100 / scale
        }
    }

    private val listener = object : MeshListener {
        override fun onStatusChanged() = refresh()
        override fun onAssignForMe(assign: Event, report: BagEntry) = notifyAssign(report)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        nm = getSystemService(NotificationManager::class.java)
        channels()
        // `location`: fix w tle dla LOCATION_UPDATE (W-05.8); Android 14 wymaga zgody na lokalizację przy starcie
        val loc = if (FixSource.granted(this)) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
        val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE or loc else 0
        ServiceCompat.startForeground(this, ID_STATUS, statusNotification("Uruchamiam…"), type)
        ContextCompat.registerReceiver(this, batteryReceiver, IntentFilter(Intent.ACTION_BATTERY_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED)
        MeshRuntime.addListener(listener)
        MeshRuntime.startRadio(this) { refresh() }
        Log.i(TAG, "start")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

    override fun onDestroy() {
        MeshRuntime.removeListener(listener)
        MeshRuntime.stopRadio()
        unregisterReceiver(batteryReceiver)
        wakeLock?.takeIf { it.isHeld }?.release()
        Log.i(TAG, "stop")
        super.onDestroy()
    }

    /** Powiadomienie stałe: tryb, sąsiedzi, „niosę N”, sztab. Na wątku rdzenia. */
    private fun refresh() = MeshRuntime.post {
        val c = MeshRuntime.core ?: return@post
        val s = MeshRuntime.status(c)
        holdCpu(s.mode == MeshMode.ACTIVE || s.mode == MeshMode.BEACON)
        val sos = if (s.carryingSos > 0) " (${s.carryingSos} SOS)" else ""
        val node = if (s.nodeReachable) " · sztab ✓" else ""
        val text = "Tryb: ${s.mode.label} · obok: ${s.peersNearby} · niosę ${s.carrying}$sos$node"
        if (text != lastText) {
            lastText = text
            nm.notify(ID_STATUS, statusNotification(text))
        }
    }

    private fun holdCpu(on: Boolean) {
        val wl = wakeLock ?: (getSystemService(Context.POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "iskra:mesh").also { it.setReferenceCounted(false); wakeLock = it }
        if (on && !wl.isHeld) wl.acquire(30 * 60_000L) // odnawiane przy każdym odświeżeniu stanu
        else if (!on && wl.isHeld) wl.release()
    }

    private fun openApp(): PendingIntent = PendingIntent.getActivity(
        this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun statusNotification(text: String): Notification = NotificationCompat.Builder(this, CHANNEL_STATUS)
        .setSmallIcon(R.drawable.ic_stat_iskra)
        .setContentTitle("ISKRA przekazuje zgłoszenia")
        .setContentText(text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .setContentIntent(openApp())
        .build()

    /** W-15.4: „Ekipa w drodze” także przy zgaszonym ekranie. */
    private fun notifyAssign(report: BagEntry) {
        val what = if (report.type == "SOS") "Twoje SOS" else "Twoje zgłoszenie"
        nm.notify(
            ID_ASSIGN,
            NotificationCompat.Builder(this, CHANNEL_ALERTS)
                .setSmallIcon(R.drawable.ic_stat_iskra)
                .setContentTitle("🚑 Ekipa w drodze")
                .setContentText("$what: sztab wysłał pomoc.")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setAutoCancel(true)
                .setContentIntent(openApp())
                .build(),
        )
    }

    private fun channels() {
        if (Build.VERSION.SDK_INT < 26) return
        nm.createNotificationChannel(NotificationChannel(CHANNEL_STATUS, "Działanie ISKRY", NotificationManager.IMPORTANCE_LOW).apply {
            description = "Stałe powiadomienie: tryb pracy i liczba telefonów obok"
        })
        nm.createNotificationChannel(NotificationChannel(CHANNEL_ALERTS, "Pomoc w drodze", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Sztab wysłał ekipę do twojego zgłoszenia"
        })
    }
}

/** Start po restarcie telefonu i po aktualizacji aplikacji (W-J2.2), jeśli ISKRA była włączona. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val ok = intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        if (ok && MeshRuntime.isEnabled(context)) MeshService.start(context)
    }
}
