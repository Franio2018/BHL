#!/usr/bin/env node
// Ustawia adres węzła w ISKRZE na telefonach przez USB, bez przebudowy APK (audyt UI, K1).
// Robi to samo co ręcznie: chrome://inspect → localStorage.setItem('iskra.ui.nodeUrl', URL) → restart,
// a po restarcie sprawdza, czy adres przetrwał (WebView zapisuje localStorage na dysk z opóźnieniem).
// Działa z APK debug (WebView z debugowaniem). Wymaga `adb` i Node 22+ (globalny WebSocket).
//
//   node tools/demo-node-url.mjs                       # pokaż IP laptopa, stan węzła i obecny adres na telefonach
//   node tools/demo-node-url.mjs http://192.168.43.10:5080   # ustaw na wszystkich telefonach i zrestartuj aplikację
//   node tools/demo-node-url.mjs --clear               # usuń nadpisanie (wraca adres z APK)
//   ADB=... / -s <serial>                              # wybór adb i jednego telefonu
//
// Klucz `iskra.ui.nodeUrl` czyta app/src/api/index.ts i ma pierwszeństwo przed VITE_NODE_URL
// i domyślnym http://192.168.137.1:5080. `pm clear` go kasuje: po resecie uruchom ponownie.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces, homedir } from 'node:os';
import { join } from 'node:path';

const PKG = 'pl.jjboss.iskra';
const KEY = 'iskra.ui.nodeUrl';

const args = process.argv.slice(2);
const sIdx = args.indexOf('-s');
const only = sIdx >= 0 ? args.splice(sIdx, 2)[1] : undefined;
const clear = args.includes('--clear');
const url = args.find((a) => /^https?:\/\//.test(a))?.replace(/\/+$/, '');

function findAdb() {
  if (process.env.ADB) return process.env.ADB;
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  for (const d of [process.env.ANDROID_HOME, join(homedir(), 'android-tools', 'sdk'), join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk')]) {
    if (d && existsSync(join(d, 'platform-tools', exe))) return join(d, 'platform-tools', exe);
  }
  return 'adb';
}
const ADB = findAdb();
const adb = (serial, ...a) => execFileSync(ADB, serial ? ['-s', serial, ...a] : a, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function laptopIps() {
  return Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => `${i.address}  (${name})`),
  );
}

async function nodeStatus(base) {
  try {
    const r = await fetch(`${base}/api/status`, { signal: AbortSignal.timeout(2000) });
    return r.ok ? 'odpowiada' : `HTTP ${r.status}`;
  } catch (e) {
    return `brak odpowiedzi (${e.cause?.code ?? e.name})`;
  }
}

/** PID aplikacji albo ''. `adb shell` oddaje kod wyjścia `pidof` (1, gdy aplikacja nie działa), a wtedy `execFileSync` rzuca. */
function pidOf(serial) {
  try {
    return adb(serial, 'shell', 'pidof', PKG).split(/\s+/)[0];
  } catch {
    return '';
  }
}

/** Wykonuje JS w WebView ISKRY przez protokół DevTools (adb forward na gniazdo webview_devtools_remote_<pid>). */
async function evalInApp(serial, expr) {
  let pid = pidOf(serial);
  if (!pid) {
    adb(serial, 'shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
    for (let i = 0; i < 20 && !pid; i++) {
      await sleep(500);
      pid = pidOf(serial);
    }
    if (!pid) throw new Error('aplikacja nie wstała');
  }
  const sock = `webview_devtools_remote_${pid}`;
  const port = String(9300 + Math.floor(Math.random() * 500));
  adb(serial, 'forward', `tcp:${port}`, `localabstract:${sock}`);
  try {
    // Świeżo uruchomiony WebView potrzebuje chwili na gniazdo DevTools i załadowanie strony aplikacji.
    const isApp = (p) => p.url.startsWith('http://localhost');
    let pages = [];
    for (let i = 0; i < 30; i++) {
      try {
        pages = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((p) => p.type === 'page');
      } catch {
        pages = [];
      }
      if (pages.some(isApp)) break;
      await sleep(500);
    }
    const page = pages.find(isApp) ?? pages[0];
    if (!page) throw new Error(`brak strony WebView (${sock}); czy to APK debug?`);
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = () => rej(new Error('DevTools: brak połączenia')))));
    const out = await new Promise((res, rej) => {
      ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.id === 1) (d.error ? rej(new Error(d.error.message)) : res(d.result.result.value));
      };
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
    });
    ws.close();
    return out;
  } finally {
    adb(serial, 'forward', '--remove', `tcp:${port}`);
  }
}

function restart(serial) {
  adb(serial, 'shell', 'am', 'force-stop', PKG);
  adb(serial, 'shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
}

console.log('IP laptopa (wybierz to z sieci hotspotu):');
for (const ip of laptopIps()) console.log('  ' + ip);
if (url) console.log(`Węzeł ${url} z laptopa: ${await nodeStatus(url)}`);

let serials;
try {
  // adb na Windowsie kończy linie \r\n; bez /\r?\n/ test `\tdevice$` przechodzi tylko dla ostatniego telefonu.
  serials = adb(undefined, 'devices').split(/\r?\n/).slice(1).filter((l) => /\tdevice$/.test(l)).map((l) => l.split('\t')[0]);
} catch (e) {
  console.error(`Nie mogę uruchomić adb (${ADB}): ${e.message}`);
  process.exit(1);
}
if (only) serials = serials.filter((s) => s === only);
if (!serials.length) {
  console.error('Brak telefonu w `adb devices` (USB + debugowanie USB).');
  process.exit(1);
}

// WebView zapisuje localStorage na dysk z opóźnieniem (kilka sekund), a `force-stop` zabija proces od razu:
// zmiana zrobiona tuż przed restartem może przepaść. Dlatego czekamy przed restartem i czytamy wartość
// po restarcie (już z dysku); jeśli nie przetrwała, próbujemy jeszcze raz z dłuższym czekaniem.
const FLUSH_WAITS_MS = [6_000, 20_000];
const getExpr = `localStorage.getItem(${JSON.stringify(KEY)})`;
const setExpr = clear ? `localStorage.removeItem(${JSON.stringify(KEY)})` : `localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(url)})`;
const want = clear ? null : (url ?? null);

let failed = 0;
for (const s of serials) {
  const model = adb(s, 'shell', 'getprop', 'ro.product.model');
  try {
    const before = await evalInApp(s, getExpr);
    if (!url && !clear) {
      console.log(`${model} (${s}): ${KEY} = ${before ?? '(brak: adres z APK)'}`);
      continue;
    }
    let after;
    for (const wait of FLUSH_WAITS_MS) {
      await evalInApp(s, setExpr);
      await sleep(wait);
      restart(s);
      after = await evalInApp(s, getExpr);
      if (after === want) break;
      console.warn(`${model} (${s}): po restarcie ${after ?? '(brak)'} zamiast ${want ?? '(brak)'}; ponawiam z dłuższym czekaniem`);
    }
    if (after !== want) throw new Error(`adres nie przetrwał restartu aplikacji (jest: ${after ?? 'brak'})`);
    console.log(`${model} (${s}): ${before ?? '(brak)'} → ${after ?? '(brak: adres z APK)'}; sprawdzone po restarcie`);
  } catch (e) {
    failed++;
    console.error(`${model} (${s}): BŁĄD ${e.message}. Plan B: chrome://inspect → konsola → localStorage.setItem('${KEY}', '${url ?? 'http://<IP>:5080'}') → restart aplikacji.`);
  }
}
if (url) console.log('Sprawdź na telefonie: Łączność → sztab / pasek „✓ dotarło do sztabu” po wejściu do sieci.');
process.exit(failed ? 1 : 0);
