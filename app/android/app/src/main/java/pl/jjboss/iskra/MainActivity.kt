package pl.jjboss.iskra

import android.os.Bundle
import com.getcapacitor.BridgeActivity
import pl.jjboss.iskra.nearby.NearbyPlugin

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Własne wtyczki rejestrujemy przed super.onCreate (Capacitor 6).
        registerPlugin(NearbyPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
