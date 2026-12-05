package pl.jjboss.iskra.nearby

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NearbyPermissionsTest {

    @Test
    fun `Galaxy A3 (API 24) - tylko lokalizacja, bez zgod z nowszych Androidow`() {
        assertEquals(listOf(NearbyPermissions.FINE_LOCATION, NearbyPermissions.COARSE_LOCATION), NearbyPermissions.required(24))
        assertEquals(listOf("location"), NearbyPermissions.aliases(24))
    }

    @Test
    fun `Android 12 (API 31) - dochodza zgody Bluetooth`() {
        val p = NearbyPermissions.required(31)
        assertTrue(p.containsAll(listOf(NearbyPermissions.BLUETOOTH_SCAN, NearbyPermissions.BLUETOOTH_ADVERTISE, NearbyPermissions.BLUETOOTH_CONNECT)))
        assertTrue(NearbyPermissions.NEARBY_WIFI_DEVICES !in p)
    }

    @Test
    fun `Galaxy S24 (API 34) - takze urzadzenia Wi-Fi w poblizu`() {
        assertEquals(6, NearbyPermissions.required(34).size)
        assertEquals(listOf("location", "bluetooth", "wifi"), NearbyPermissions.aliases(34))
    }

    @Test
    fun `missing zwraca tylko niedane`() {
        val granted = setOf(NearbyPermissions.FINE_LOCATION, NearbyPermissions.COARSE_LOCATION)
        assertEquals(emptyList<String>(), NearbyPermissions.missing(24) { it in granted })
        assertEquals(4, NearbyPermissions.missing(34) { it in granted }.size)
    }
}
