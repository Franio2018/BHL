package pl.jjboss.iskra

import android.os.Bundle
import com.getcapacitor.BridgeActivity
import pl.jjboss.iskra.nearby.NearbyPlugin
import pl.jjboss.iskra.plugin.MeshPlugin

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Własne wtyczki rejestrujemy przed super.onCreate (Capacitor 6).
        registerPlugin(NearbyPlugin::class.java) // DEMO: sesje w TS (do przejścia UI na `Mesh`)
        registerPlugin(MeshPlugin::class.java) // MVP: MeshService w Kotlinie (W-J2.3)
        super.onCreate(savedInstanceState)
    }
}
