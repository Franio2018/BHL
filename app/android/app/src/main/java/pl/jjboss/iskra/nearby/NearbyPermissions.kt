package pl.jjboss.iskra.nearby

/**
 * Zgody w czasie działania potrzebne Nearby Connections, zależnie od wersji Androida (W-01.3).
 * Lista jak w spike'u S-1 (S24: Android 14+, A3: Android 7.0 / API 24).
 */
object NearbyPermissions {
    const val FINE_LOCATION = "android.permission.ACCESS_FINE_LOCATION"
    const val COARSE_LOCATION = "android.permission.ACCESS_COARSE_LOCATION"
    const val BLUETOOTH_SCAN = "android.permission.BLUETOOTH_SCAN"
    const val BLUETOOTH_ADVERTISE = "android.permission.BLUETOOTH_ADVERTISE"
    const val BLUETOOTH_CONNECT = "android.permission.BLUETOOTH_CONNECT"
    const val NEARBY_WIFI_DEVICES = "android.permission.NEARBY_WIFI_DEVICES"

    /** Aliasy zgód we wtyczce Capacitora (adnotacja `@CapacitorPlugin` w [NearbyPlugin]). */
    const val ALIAS_LOCATION = "location"
    const val ALIAS_BLUETOOTH = "bluetooth"
    const val ALIAS_WIFI = "wifi"

    /** Zgody do poproszenia na danym API. Na starszych Androidach nowych zgód nie ma i nie prosimy o nie. */
    fun required(sdk: Int): List<String> {
        val p = mutableListOf(FINE_LOCATION, COARSE_LOCATION)
        if (sdk >= 31) p += listOf(BLUETOOTH_SCAN, BLUETOOTH_ADVERTISE, BLUETOOTH_CONNECT)
        if (sdk >= 33) p += NEARBY_WIFI_DEVICES
        return p
    }

    fun aliases(sdk: Int): List<String> {
        val a = mutableListOf(ALIAS_LOCATION)
        if (sdk >= 31) a += ALIAS_BLUETOOTH
        if (sdk >= 33) a += ALIAS_WIFI
        return a
    }

    /** Brakujące zgody, gdy `granted(p)` mówi, czy zgoda jest dana. */
    fun missing(sdk: Int, granted: (String) -> Boolean): List<String> = required(sdk).filterNot(granted)
}
