// Cienka wtyczka `Alarm` (Kotlin: app/android/.../alarm/AlarmPlugin.kt) do czuwania po SOS (N-24).
// Kiedy grać, liczy vigil.ts; tu tylko dźwięk, latarka i jasny ekran. Nic nie wychodzi z telefonu.
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface AlarmPlugin {
  /** Głośny sygnał na strumieniu alarmu, latarka według `torch` ([świeci, ciemno, …] ms), pełna jasność. */
  /** `volume` 0..1 (domyślnie 1); mniej tylko do testu z ekranu diagnostycznego. */
  start(o: { torch: number[]; beep: number[]; volume?: number }): Promise<void>;
  stop(): Promise<void>;
  /** Wibracja z pełną siłą: [wibruje, przerwa, …] ms jak `navigator.vibrate`. */
  vibrate(o: { pattern: number[] }): Promise<void>;
  /** Przycisk głośności = „jestem przytomny”. */
  addListener(e: 'volumeKey', fn: () => void): Promise<PluginListenerHandle>;
}

/** W przeglądarce (`npm run dev`): pisk z Web Audio i wibracja, bez latarki. */
class WebAlarm implements AlarmPlugin {
  private ctx?: AudioContext;
  private timer?: ReturnType<typeof setInterval>;

  async start(o: { torch: number[]; beep: number[]; volume?: number }): Promise<void> {
    await this.stop();
    const [on = 600, off = 400] = o.beep;
    const beep = () => {
      try {
        this.ctx ??= new AudioContext();
        const osc = this.ctx.createOscillator();
        osc.frequency.value = 1_600;
        const gain = this.ctx.createGain();
        gain.gain.value = o.volume ?? 1;
        osc.connect(gain).connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + on / 1000);
      } catch {
        /* brak dźwięku w przeglądarce: zostaje ekran */
      }
      try {
        navigator.vibrate?.(on);
      } catch {
        /* bez wibracji */
      }
    };
    beep();
    this.timer = setInterval(beep, on + off);
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async vibrate(o: { pattern: number[] }): Promise<void> {
    try {
      navigator.vibrate?.(o.pattern);
    } catch {
      /* bez wibracji */
    }
  }

  async addListener(): Promise<PluginListenerHandle> {
    return { remove: async () => {} };
  }
}

export const alarm = registerPlugin<AlarmPlugin>('Alarm', { web: () => new WebAlarm() });
