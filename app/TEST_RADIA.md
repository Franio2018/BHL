# Test radia na S24 + A3 (W-K11, iteracja DEMO)

Wymagania J1 (W-J1.1 … W-J1.5), W-J2.1 i W-17.1 są „gotowe” dopiero po tym teście na prawdziwych telefonach. W DEMO ekran jest włączony (`keepAwake`). Test robi człowiek; wynik wpisz w tabelę na końcu i w opis PR.

## 0. Budowanie i instalacja (laptop, z internetem przy pierwszym razie)

```
npm install                                   # w korzeniu repo
VITE_NODE_URL=http://<IP laptopa>:5080 npm run build -w app   # albo bez zmiennej: 192.168.137.1 (hotspot Windows)
cd app && npx cap sync android
cd android && ./gradlew test assembleDebug    # JAVA_HOME = JDK 17 (np. C:\Users\Franek\android-tools\jdk)
adb install -r app/build/outputs/apk/debug/app-debug.apk       # na każdym telefonie (adb -s <serial>)
```
Albo `npx cap run android` z katalogu `app/` (wybór telefonu z listy).

Węzeł: `npm run dev -w server` (port 5080). Klucz węzła musi być w `seed/nodes.json` (`npm run keygen -- --add`), **zanim** zbudujesz aplikację, inaczej telefon odrzuci `NODE_ACK` i `ASSIGN`.

Log z telefonu: `adb logcat -s IskraNearby Capacitor/Console` (linie `[mesh]` to sesja plotki, `IskraNearby` to radio).

## 1. Przygotowanie telefonów

- Oba: tryb samolotowy, potem ręcznie **Bluetooth i Wi-Fi** (bez sieci Wi-Fi). Lokalizacja włączona.
- Telefon, który wystawia hotspot, nie wchodzi w tryb samolotowy (CLAUDE.md).
- A3 (Android 7): WebView dostarcza **Google Chrome**; zaktualizuj Chrome w Sklepie Play (fabryczny 64 nie wystarcza, potrzeba ≥ 87). Osobne „Android System WebView” jest na Androidzie 7–9 wyłączone i to normalne.
- Uruchom ISKRĘ na obu, daj zgody (ekran diagnostyczny „ISKRA · diagnostyka mesh”). Nic więcej nie klikaj.

## 2. Przebieg

| # | Krok | Oczekiwane | Wymaganie |
|---|---|---|---|
| 1 | Świeża instalacja na A3 i S24, zgody | „Ogłaszanie: tak · szukanie: tak”, brak czerwonego „Brak zgód” | W-01.1, W-01.3, W-K6 |
| 2 | Odczekaj bez dotykania | „1 telefon obok” na obu; w logu `POŁĄCZONO … ms od znalezienia` | W-J1.1 |
| 3 | Na A „Testowe zgłoszenie”, nie cofaj; zmierz czas do pojawienia się na B | na B „📡 z sieci telefonów, 1 przeskok” w ≤ 20 s od zapisu | W-J1.2, W-J1.3 |
| 4 | Na A „Testowe SOS”, w ciągu 5 s „Cofnij” | SOS znika z A, na B nic nie przychodzi | W-05.2 |
| 5 | Zabij aplikację na A (przesuń z listy ostatnich), uruchom ponownie | zgłoszenia z kroku 3 dalej w torbie A; ten sam „klucz …” na górze | W-05.3, W-06.5, W-02.1 |
| 6 | Wynieś B daleko (inne piętro) do rozłączenia; na A zrób zgłoszenie; wróć | bez Stop/Start telefony łączą się same w ≤ 60 s i B dostaje nowe zgłoszenie | W-J1.4, W-J1.3 |
| 7 | Powtórz zbliżenie/oddalenie 10 razy | 10/10 połączeń; błąd „już połączono” w logu nie przerywa pracy | W-J1.5 |
| 8 | B: wyłącz tryb samolotowy i połącz z siecią demo (laptop z węzłem) | w ≤ 10 s na B „Sztab: ✓ … temu”; zgłoszenie A widoczne w `http://<IP>:5080/api/events` z `via: mesh`, `hops: 1`; A nigdy nie był w sieci węzła | W-17.1, W-20.1 |
| 9 | Zostaw aplikację na 30 min | ekran nie gaśnie, w logu dalej `Ogłaszanie: OK` | W-J2.1 |

### DEMO-R (po krokach 1–9)

Węzeł z kluczem w `seed/nodes.json`. A nigdy nie jest w sieci węzła (tryb samolotowy przez cały test). Przy każdej próbie zapisz baterię w [POMIAR_BATERII.md](POMIAR_BATERII.md) (W-46.3).

| # | Krok | Oczekiwane | Wymaganie |
|---|---|---|---|
| 10 | Na A „Testowe SOS”, poczekaj aż B je ma (krok 3); B idzie do sieci węzła; na dashboardzie „Wyślij pomoc” do tego SOS; B wraca do trybu samolotowego i podchodzi do A | na A przy SOS „✓ dotarło do sztabu” i w torbie „🚑 Ekipa w drodze” w ≤ 20 s od połączenia A z B | W-15.3 |
| 11 | Na B po kroku 10, przy węźle | „niosę N” na B spada (cudze SOS A znika z torby B) | W-20.2 |
| 12 | C (trzeci telefon albo B po reinstalacji) z cudzym zgłoszeniem A, które węzeł już potwierdził, spotyka B | C przestaje je nieść; po ponownym spotkaniu z A nie przyjmuje go znowu (log: brak `przyjęto`) | W-20.2 (T-ACK) |
| 13 | B przy węźle: w diagnostyce „Migawka: węzeł …, z <godzina>”; B wraca do A | na A „Migawka: węzeł …” z tą samą godziną, w logu A `przyjęto migawkę węzła …`; A nie był przy węźle | W-J1.6 |
| 14 | Drugie spotkanie A–B bez zmian na węźle | w logu brak ponownego `przyjęto migawkę` (ta sama `gen` nie jedzie drugi raz) | W-J1.6 |

## 3. Wynik (do uzupełnienia)

| # | S24 → A3 | A3 → S24 | Czas | Uwagi |
|---|---|---|---|---|
| 1 | ✅ | ✅ | – | 5.12: A3 Chrome 101 (po aktualizacji z 64), S24 Android 17 (API 37) |
| 2 | ✅ | ✅ | 8938 ms do połączenia | inicjował S24 (mniejsza nazwa) |
| 3 | ✅ ~6 s | ✅ 0,8 s po połączeniu | ≤ 6 s | 5 s to okno „Cofnij”; przesył ~1 s |
| 4 | ✅ | – | – | SOS cofnięte na S24, na A3 nic nie przyszło |
| 5 | | | – | |
| 6 | | | ___ s | |
| 7 | | | ___ / 10 | |
| 8 | ✅ (S24 przy węźle) | – | ~1 s od startu aplikacji | zgłoszenie A3 na węźle z `via: mesh`, `hops: 1`; S24: własne „✓ dotarło”, cudze usunięte + nagrobek |
| 9 | | | – | |
| 10 | | | ___ s | |
| 11 | | | – | |
| 12 | | | – | |
| 13 | | | ___ s | |
| 14 | | | – | |
