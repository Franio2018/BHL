// Ustawienia UI (nie zdarzenia). W WebView Capacitora localStorage przetrwa restart aplikacji.
export const prefs = {
  get(k: string): string | null {
    return localStorage.getItem(`iskra.ui.${k}`);
  },
  set(k: string, v: string): void {
    localStorage.setItem(`iskra.ui.${k}`, v);
  },
};
