package pl.jjboss.iskra

import android.os.Bundle
import android.view.KeyEvent
import com.getcapacitor.BridgeActivity
import pl.jjboss.iskra.alarm.AlarmPlugin
import pl.jjboss.iskra.nearby.NearbyPlugin

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Własne wtyczki rejestrujemy przed super.onCreate (Capacitor 6).
        registerPlugin(NearbyPlugin::class.java)
        registerPlugin(AlarmPlugin::class.java)
        super.onCreate(savedInstanceState)
    }

    /** Przycisk głośności = „jestem przytomny” w czuwaniu po SOS (N-24). W czasie alarmu nie ścisza. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val volume = event.keyCode == KeyEvent.KEYCODE_VOLUME_UP || event.keyCode == KeyEvent.KEYCODE_VOLUME_DOWN
        val plugin = AlarmPlugin.instance
        if (volume && plugin != null) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0 && plugin.onVolumeKey()) return true
            if (plugin.isRunning()) return true
        }
        return super.dispatchKeyEvent(event)
    }
}
