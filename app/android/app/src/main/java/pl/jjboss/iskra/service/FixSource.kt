// Fix GPS dla MeshService (W-05.8): LocationManager (GPS i sieć), bez Usług Google, więc działa offline
// w trybie samolotowym z GPS. Nasłuch tylko, gdy jest po co (UI na wierzchu albo własne otwarte
// zgłoszenie): GPS to największy pobór prądu po ekranie. Decyzję, czy fix jest lepszy, podejmuje
// LocationPolicy w :mesh.
package pl.jjboss.iskra.service

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import android.util.Log
import androidx.core.content.ContextCompat
import pl.jjboss.iskra.mesh.Fix

class FixSource(private val context: Context, private val looper: Looper, private val onFix: (Fix) -> Unit) {
    companion object {
        private const val TAG = "IskraFix"
        private const val MIN_TIME_MS = 10_000L
        private val PROVIDERS = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)

        fun granted(context: Context): Boolean =
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    }

    private val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private var on = false

    private val listener = object : LocationListener {
        override fun onLocationChanged(l: Location) = deliver(l)
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
        @Deprecated("API < 29") override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) {}
    }

    private fun deliver(l: Location) {
        if (!l.hasAccuracy()) return
        onFix(Fix.of(l.latitude, l.longitude, l.accuracy.toDouble(), l.time))
    }

    /** Włącza albo wyłącza nasłuch. Woła wątek rdzenia (ten sam [looper]). */
    @SuppressLint("MissingPermission") // sprawdzone w granted()
    fun want(yes: Boolean) {
        if (yes == on) return
        if (yes) {
            if (!granted(context)) return
            val providers = PROVIDERS.filter { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) }
            if (providers.isEmpty()) return
            providers.forEach { p ->
                runCatching { lm.getLastKnownLocation(p) }.getOrNull()?.let(::deliver)
                runCatching { lm.requestLocationUpdates(p, MIN_TIME_MS, 0f, listener, looper) }
                    .onFailure { Log.w(TAG, "$p: ${it.message}") }
            }
            on = true
            Log.i(TAG, "nasłuch: ${providers.joinToString()}")
        } else {
            lm.removeUpdates(listener)
            on = false
            Log.i(TAG, "nasłuch wyłączony")
        }
    }
}
