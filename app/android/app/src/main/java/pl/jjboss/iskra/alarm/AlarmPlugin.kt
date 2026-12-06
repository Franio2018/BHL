package pl.jjboss.iskra.alarm

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.view.WindowManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Cienka wtyczka `Alarm` do czuwania po własnym SOS (N-24, UC-13). Kiedy włączyć alarm, liczy TS
 * (app/src/vigil.ts); tu tylko dźwięk, latarka i jasny ekran. Funkcja lokalna: nic nie wysyła.
 *
 * - dźwięk: `ToneGenerator` na `STREAM_ALARM` z maksymalną głośnością (gra też przy wyciszonym
 *   telefonie); poprzednia głośność wraca po `stop`;
 * - latarka: `CameraManager.setTorchMode` (bez zgody CAMERA) według wzoru [świeci, ciemno, …] z TS;
 * - ekran: pełna jasność, nie gaśnie, widoczny nad blokadą;
 * - wibracja (`vibrate`): na pełnej amplitudzie i jako alarm, bo `navigator.vibrate` z WebView
 *   wibruje domyślną, słabą siłą i bywa wyciszany.
 *
 * Zdarzenie do JS: `volumeKey` (przycisk głośności = „jestem przytomny”), przekazywane z MainActivity.
 */
@CapacitorPlugin(name = "Alarm")
class AlarmPlugin : Plugin() {

    companion object {
        const val TAG = "IskraAlarm"

        @Volatile
        var instance: AlarmPlugin? = null
            private set
    }

    private val main = Handler(Looper.getMainLooper())
    @Volatile
    private var running = false
    private var tone: ToneGenerator? = null
    private var savedVolume: Int? = null
    private var torchId: String? = null

    override fun load() {
        instance = this
    }

    override fun handleOnDestroy() {
        stopAll()
        if (instance === this) instance = null
    }

    fun isRunning(): Boolean = running

    /** Przycisk głośności z MainActivity. Zwraca true, gdy alarm gra (klawisz zjedzony, głośność bez zmian). */
    fun onVolumeKey(): Boolean {
        notifyListeners("volumeKey", JSObject())
        return running
    }

    @PluginMethod
    fun start(call: PluginCall) {
        val torch = longs(call, "torch")
        val beep = longs(call, "beep")
        // Głośność 0..1 (domyślnie 1). Mniej tylko do testu z ekranu diagnostycznego.
        val volume = (call.getDouble("volume") ?: 1.0).coerceIn(0.0, 1.0)
        main.post {
            stopAll()
            running = true
            screenOn(true)
            startSound(beep, volume)
            startTorch(torch)
            call.resolve()
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        main.post {
            stopAll()
            call.resolve()
        }
    }

    /**
     * Wibracja jak `navigator.vibrate`: wzór [wibruje, przerwa, wibruje, …] w ms, ale z pełną siłą (255)
     * tam, gdzie silnik ma sterowanie amplitudą, i z kategorią alarmu (działa też w trybie cichym).
     */
    @PluginMethod
    fun vibrate(call: PluginCall) {
        val pattern = longs(call, "pattern").map { it.coerceIn(0L, 5_000L) }
        val v = vibrator()
        if (pattern.isEmpty() || v == null || !v.hasVibrator()) {
            call.resolve()
            return
        }
        // Android: timings zaczynają się od przerwy, więc [0, on, off, on, …].
        val timings = (listOf(0L) + pattern).toLongArray()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val effect = if (v.hasAmplitudeControl()) {
                    VibrationEffect.createWaveform(timings, IntArray(timings.size) { if (it % 2 == 1) 255 else 0 }, -1)
                } else {
                    VibrationEffect.createWaveform(timings, -1)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
                } else {
                    @Suppress("DEPRECATION")
                    v.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
                }
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(timings, -1)
            }
        } catch (e: RuntimeException) {
            Log.w(TAG, "wibracja", e)
        }
        call.resolve()
    }

    private fun vibrator(): Vibrator? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }

    private fun longs(call: PluginCall, key: String): List<Long> {
        val a = call.getArray(key) ?: return emptyList()
        return (0 until a.length()).map { a.getLong(it) }
    }

    private fun stopAll() {
        val wasRunning = running
        running = false
        main.removeCallbacksAndMessages(null)
        try {
            tone?.stopTone()
            tone?.release()
        } catch (e: RuntimeException) {
            Log.w(TAG, "tone", e)
        }
        tone = null
        setTorch(false)
        torchId = null
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        savedVolume?.let { v -> runCatching { am.setStreamVolume(AudioManager.STREAM_ALARM, v, 0) } }
        savedVolume = null
        if (wasRunning) screenOn(false)
    }

    private fun startSound(pattern: List<Long>, volume: Double) {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        runCatching {
            savedVolume = am.getStreamVolume(AudioManager.STREAM_ALARM)
            val max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            am.setStreamVolume(AudioManager.STREAM_ALARM, (max * volume).toInt().coerceIn(1, max), 0)
        }.onFailure { Log.w(TAG, "głośność", it) }
        tone = try {
            ToneGenerator(AudioManager.STREAM_ALARM, ToneGenerator.MAX_VOLUME)
        } catch (e: RuntimeException) {
            Log.w(TAG, "ToneGenerator", e)
            null
        }
        val on = pattern.getOrElse(0) { 600L }.coerceAtLeast(50L)
        val off = pattern.getOrElse(1) { 400L }.coerceAtLeast(50L)
        val loop = object : Runnable {
            override fun run() {
                if (!running) return
                tone?.startTone(ToneGenerator.TONE_DTMF_D, on.toInt())
                main.postDelayed(this, on + off)
            }
        }
        main.post(loop)
    }

    /** Wzór [świeci, ciemno, świeci, ciemno, …] w ms, w pętli. Nieparzysta długość: dopełniamy ciemnością. */
    private fun startTorch(raw: List<Long>) {
        if (raw.isEmpty()) return
        val pattern = if (raw.size % 2 == 0) raw else raw + 500L
        torchId = findTorch() ?: return
        var i = 0
        val loop = object : Runnable {
            override fun run() {
                if (!running) return
                setTorch(i % 2 == 0)
                val wait = pattern[i].coerceAtLeast(50L)
                i = (i + 1) % pattern.size
                main.postDelayed(this, wait)
            }
        }
        main.post(loop)
    }

    private fun findTorch(): String? {
        val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        return try {
            cm.cameraIdList.firstOrNull { id ->
                cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            }
        } catch (e: Exception) {
            Log.w(TAG, "latarka", e)
            null
        }
    }

    private fun setTorch(on: Boolean) {
        val id = torchId ?: return
        try {
            (context.getSystemService(Context.CAMERA_SERVICE) as CameraManager).setTorchMode(id, on)
        } catch (e: Exception) {
            // Aparat zajęty przez inną aplikację: alarm gra dalej bez latarki.
            Log.w(TAG, "setTorchMode", e)
        }
    }

    private fun screenOn(on: Boolean) {
        val act = activity ?: return
        val w = act.window
        val lp = w.attributes
        lp.screenBrightness = if (on) 1f else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        w.attributes = lp
        // FLAG_KEEP_SCREEN_ON nie zdejmujemy po alarmie: ustawia go też `keepAwake` wtyczki Nearby.
        if (on) w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            act.setShowWhenLocked(on)
            act.setTurnScreenOn(on)
        } else {
            @Suppress("DEPRECATION")
            val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            if (on) w.addFlags(flags) else w.clearFlags(flags)
        }
    }
}
