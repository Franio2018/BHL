# Protokół mesh: telefon ↔ telefon

> Jak telefony same znajdują się w pobliżu i wymieniają zdarzenia. Rozwiązuje scenariusz „pokój pełen ludzi” ([SCENARIUSZE.md](SCENARIUSZE.md), pkt 1). Formaty zdarzeń: [MODEL_DANYCH.md](MODEL_DANYCH.md).

## 1. Założenia
- **Plotka (gossip) z wymianą list.** Dwa telefony, które się spotkają, mówią sobie, co mają, i dosyłają brakujące. Każde nowe zdarzenie jest od razu wypychane do wszystkich aktualnie połączonych sąsiadów.
- **Bez parowania i bez klikania.** Połączenia są akceptowane automatycznie. Bezpieczeństwo daje podpis każdego zdarzenia, a nie zaufanie do sąsiada.
- **Bez internetu.** Transport: Google **Nearby Connections**. Biblioteka sama wybiera BLE, klasyczny Bluetooth albo Wi-Fi (hotspot, Wi-Fi Direct) i szyfruje połączenie.
- **Duplikaty nie istnieją.** `id` = hash treści, więc to samo zdarzenie z trzech stron to jedno zdarzenie.
- **Telefon nie nosi tego, co już dotarło.** Potwierdzenia od węzła (`NODE_ACK`) płyną tą samą siecią i czyszczą torby.

## 2. Transport: Nearby Connections

| Ustawienie | Wartość |
|---|---|
| Biblioteka | `com.google.android.gms:play-services-nearby` (Usługi Google Play) |
| `serviceId` | `pl.jjboss.iskra.mesh.v1` |
| Strategia | `Strategy.P2P_CLUSTER` (każdy z każdym, wiele połączeń naraz) |
| Typ danych | `Payload.fromBytes` (do 32 KB na ramkę), jedna ramka = jedna wiadomość CBOR z pkt 3 |
| Akceptacja | automatyczna w `onConnectionInitiated` po obu stronach |
| Ogłaszanie i szukanie | jednocześnie, sterowane przez tryb pracy (pkt 5) |

**`endpointInfo`** (bajty przekazywane w ogłoszeniu, widoczne przed połączeniem), 10 B:
```
[0]    wersja protokołu = 1
[1]    flagi: bit0 = niosę niepotwierdzone SOS, bit1 = niosę niepotwierdzone zgłoszenia,
              bit2 = mam połączenie z węzłem (internet albo Wi-Fi węzła)
[2..5] skrót torby: pierwsze 4 B SHA-256 z posortowanych krótkich id zdarzeń do rozsyłania
       oraz par (węzeł, gen) migawek
[6..9] losowy identyfikator sesji, zmieniany co godzinę (prywatność: nie śledzimy osób)
```

Skrót torby pozwala nie łączyć się, gdy obie strony mają to samo: przy równych skrótach telefony się mijają.

## 3. Ramki

Każda ramka to mapa CBOR z polem `"k"` (rodzaj).

| `k` | Pola | Znaczenie |
|---|---|---|
| `hello` | `proto: 1, flags, bag: uint, snaps: [[node8, gen], …]` | pierwsza ramka po połączeniu, z obu stron |
| `have` | `ids: [ShortId…]` | krótkie id zdarzeń, które mam do rozsyłania, w kolejności priorytetu; najwyżej 500 |
| `want` | `ids: [ShortId…]` | których z twojej listy nie mam (i nie mam ich w nagrobkach) |
| `events` | `items: [[raw: bstr, hops: uint], …]` | zdarzenia, w kolejności priorytetu; ramka ≤ 30 KB, więcej = kilka ramek |
| `snap` | `raw: bstr` | podpisana migawka (wysyła strona, która ma nowszą od danego węzła) |
| `bye` | — | kończę sesję |

## 4. Przebieg sesji

```
A (szuka)                                   B (ogłasza się)
  ── znajduje B, skrót torby inny niż swój ──►
  ── requestConnection ─────────────────────►
  ◄──────────── obie strony akceptują ───────►
  ── hello ─────────────────────────────────►
  ◄───────────────────────────────── hello ──
  ── have [id8 × n] ────────────────────────►
  ◄──────────────────────── have [id8 × m] ──
  ◄──────────────────────────── want [...] ──     B prosi o to, czego nie ma
  ── want [...] ────────────────────────────►
  ── events [...] ──────────────────────────►     najpierw SOS, potem reszta
  ◄────────────────────────────── events [...] ──
  ── snap (jeśli A ma nowszą migawkę) ──────►
  …   połączenie trwa; nowe zdarzenia z innych stron od razu idą jako `events` (pkt 6)
  …   15 s bez ruchu w obie strony
  ── bye, disconnect ───────────────────────►
```

- **Kto inicjuje:** jeśli obie strony szukają, łączy się ta o mniejszym identyfikatorze sesji z `endpointInfo`. Jeśli druga strona nie zainicjuje w ciągu 3 s, łączy się każda. Błąd „już połączono” ignorujemy.
- **Po sesji** z danym telefonem nie łączymy się z nim ponownie przez 60 s, chyba że zmienił się skrót torby którejkolwiek strony.
- **Limit połączeń naraz:** 4 (do zmierzenia w spike'u S-2). Gdy jest pełno, nowe telefony czekają. Krótkie sesje (rozłączenie po 15 s ciszy) zwalniają miejsca w zatłoczonym pokoju.
- **Licznik przeskoków:** wysyłając, dajemy `hops` = nasza wartość + 1. Własne zdarzenia mają 0. Odbiorca zapisuje najmniejszą znaną wartość. Zdarzeń z `hops` ≥ 32 nie rozsyłamy dalej (ale przechowujemy i oddajemy węzłowi).

## 5. Tryby pracy (Scheduler)

Nearby przez cały czas zużywa baterię, więc tryb zależy od tego, czy telefon ma coś pilnego do przekazania.

| Tryb | Kiedy | Ogłaszanie | Szukanie |
|---|---|---|---|
| **Aktywny** | torba zawiera niepotwierdzone SOS lub zgłoszenie, które przyszło albo powstało w ostatnich 10 min; albo aplikacja jest na ekranie | stale | stale |
| **Czuwanie** | domyślnie | stale | 10 s co 60 s |
| **Oszczędny** | bateria < 15% i brak własnego niepotwierdzonego SOS | 10 s co 60 s | wyłączone |
| **Latarnia** | własne niepotwierdzone SOS i nikogo w pobliżu przez 2 min | jak aktywny + latarnia BLE ([DALEKI_ZASIEG.md](DALEKI_ZASIEG.md), pkt 2) | stale, potem co 30 s, gdy bateria < 30% |

**„Niepotwierdzone”** to tylko `SOS`, `HAZARD`, `SURVEY`, `LOCATION_UPDATE`, `CLOSE` i zasoby od zwykłych autorów, bez `NODE_ACK`. Zdarzenia zaufanych węzłów (`NODE_ACK`, `ASSIGN`, migawka) nigdy nie są niepotwierdzone: telefon je niesie i rozsyła plotką, ale nie przełączają trybu na aktywny na dłużej niż zwykłe nowe zdarzenie (10 min) i nie wracają do węzła (MODEL_DANYCH.md, pkt 4).

**Dlaczego to działa w pokoju:** telefony w czuwaniu stale się ogłaszają, więc aktywny telefon świadka znajduje je od razu. Telefon, który właśnie dostał nowe zgłoszenie, sam przechodzi w tryb aktywny na 10 min i szuka dalej. Fala sama się rozchodzi.

Liczby (10 s, 60 s, 10 min) to wartości startowe. Ustalamy je po pomiarze baterii i czasu rozchodzenia (spike S-3, test T-ROOM w [PLAN.md](PLAN.md)).

## 6. Plotka gorliwa
Po przyjęciu nowego zdarzenia (od sąsiada albo własnego po upływie 5 s na „Cofnij”) `MeshService` od razu wysyła je w ramce `events` do każdego połączonego sąsiada, który go nie ogłosił w `have` i od którego go nie dostał. Dzięki temu zdarzenie nie czeka na kolejną sesję, tylko przechodzi przez już otwarte połączenia.

## 7. Przyjęcie zdarzenia (Ingest) i limity

Jedna ścieżka dla wszystkich łączy (mesh, węzeł, LoRa, SMS, latarnia):

```
1. rozmiar ≤ 1024 B, dekodowanie, wymagane pola                  → inaczej odrzuć
2. id = SHA-256(body); id8 na liście nagrobków?                   → pomiń po cichu
3. id w torbie?                                                    → zaktualizuj hops = min(...), koniec
4. weryfikacja: v, podpis, ts ≤ teraz + 5 min                     → inaczej odrzuć
5. zaufanie: autor na liście zaufanych węzłów?
     NODE_ACK, ASSIGN (i migawka) od niezaufanego                 → odrzuć
     od zaufanego: bez limitów autora, przejdź do 7
            NODE_ACK: wyczyść torbę (MODEL_DANYCH.md, pkt 4)
            ASSIGN dotyczy mojego zdarzenia (ref albo also)? → UI: „Ekipa w drodze”
6. limity autora (okno 1 h, tylko cudzy, niezaufany autor):
     ≤ 60 zdarzeń, w tym ≤ 5 SOS                                  → inaczej odrzuć
7. zapisz w torbie (prio, TTL, via, hops)
8. SURVEY.injured → podnieś prio zgłoszenia, którego dotyczy
9. powiadom UI (zdarzenie wtyczki `bag`) i plotka gorliwa (pkt 6)
10. jeśli zmieścił się limit torby, gotowe; inaczej wyrzuć według MODEL_DANYCH.md, pkt 6
```

## 8. Kolejność wysyłki
- `have` i `events` są uporządkowane przez `prioritize` ([LOGIKA.md](LOGIKA.md)): SOS, `NODE_ACK` i `ASSIGN` → medyczne → zgłoszenia → zasoby → reszta, a w klasie starsze najpierw.
- Na wąskich łączach (LoRa, SMS, latarnia) wysyłamy tylko klasę 0–1 ([DALEKI_ZASIEG.md](DALEKI_ZASIEG.md)).

## 9. Bezpieczeństwo
| Zagrożenie | Obrona |
|---|---|
| Sąsiad zmienia treść zgłoszenia | podpis Ed25519 nad hashem; zmienione zdarzenie ma inne `id` i zły podpis |
| Sąsiad zalewa sieć zdarzeniami | limity autora (pkt 7), limity torby, limit przeskoków |
| Sąsiad generuje wiele kluczy (Sybil) | limity na klucz nie wystarczą; wiarygodność liczy też bliskość i potwierdzenia ([LOGIKA.md](LOGIKA.md)); tokeny ról później |
| Fałszywe potwierdzenie uciszające SOS | `NODE_ACK` tylko od zaufanych węzłów (MODEL_DANYCH.md, pkt 4) |
| Fałszywe „Ekipa w drodze” albo zamknięcie cudzego SOS | `ASSIGN` tylko od zaufanych węzłów (`Ingest`, krok 5); `CLOSE` liczy się tylko od autora `ref` albo zaufanego węzła ([LOGIKA.md](LOGIKA.md), pkt 3) |
| Fałszywe „Ekipa w drodze” | `ASSIGN` tylko od zaufanych węzłów |
| Fałszywa migawka | migawka podpisana kluczem zaufanego węzła |
| Śledzenie osoby po identyfikatorze w ogłoszeniu | losowy identyfikator sesji zmieniany co godzinę; klucz autora nie jest w ogłoszeniu |
| Podsłuch | Nearby szyfruje połączenie, ale każdy uczestnik sieci czyta treść (O-3 w [DECYZJE.md](DECYZJE.md)) |

## 10. Android: uprawnienia i praca w tle

**Uprawnienia** (według dokumentacji Nearby Connections; dokładną listę dla `targetSdk` sprawdza spike S-1):
```xml
<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30"/>
<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30"/>
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
<uses-permission android:name="android.permission.ACCESS_WIFI_STATE"/>
<uses-permission android:name="android.permission.CHANGE_WIFI_STATE"/>
<uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE"/>
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT"/>
<uses-permission android:name="android.permission.BLUETOOTH_SCAN"/>
<uses-permission android:name="android.permission.NEARBY_WIFI_DEVICES"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE"/>
<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED"/>
<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"/>
```

**Usługa w tle:** `MeshService` jako foreground service typu `connectedDevice` ze stałym powiadomieniem. Przy pierwszym uruchomieniu aplikacja prosi o wyłączenie optymalizacji baterii dla ISKRY (Samsung usypia aplikacje agresywnie: dodać ISKRĘ do „Aplikacji nigdy nieusypianych”, zob. [SPRZET_I_SRODOWISKO.md](SPRZET_I_SRODOWISKO.md)).

**Ekran powitalny** prowadzi przez zgody po kolei, z jednym zdaniem „po co” przy każdej („Bluetooth: żeby twoje zgłoszenie samo dotarło do ludzi obok”).

## 11. Struktura kodu i testy

```kotlin
// Każde łącze ma ten sam interfejs.
interface Link {
    val name: String
    fun start()
    fun stop()
    fun onBagChanged()            // np. plotka gorliwa, nowy skrót w endpointInfo
}

// Jedna ścieżka przyjmowania.
interface Ingest {
    fun accept(raw: ByteArray, via: Via, hops: Int): IngestResult
}

// Logika sesji niezależna od Nearby: dostaje funkcję „wyślij ramkę” i karmi się odebranymi ramkami.
class GossipSession(
    private val bag: Bag,
    private val ingest: Ingest,
    private val send: (ByteArray) -> Unit,
) {
    fun onConnected() { /* hello, have */ }
    fun onFrame(frame: ByteArray) { /* have → want → events, snap */ }
    fun onLocalEvent(id: ByteArray) { /* plotka gorliwa */ }
}
```

- `GossipSession` testujemy w JUnit na dwóch i więcej instancjach połączonych w pamięci, bez telefonów.
- `NearbyLink` to cienka warstwa: odkrywanie, łączenie, przekazywanie bajtów do `GossipSession`.
- **Symulator** w `tools/sim/` (Node) odtwarza ten sam protokół na 10–100 wirtualnych telefonach w pokoju (losowe opóźnienia, limit połączeń), żeby dobrać parametry z pkt 5 i zrobić wykres rozchodzenia na prezentację.

## 12. Do sprawdzenia na prawdziwych telefonach (spike'i z [PLAN.md](PLAN.md))
- Ile połączeń naraz Nearby utrzymuje stabilnie na naszych telefonach (S-2).
- Czas od zbliżenia do pierwszych bajtów przy zgaszonym ekranie, w trybie czuwania (S-2).
- Czy Nearby działa w trybie samolotowym z ręcznie włączonym Bluetooth i Wi-Fi oraz przy wyłączonej usłudze lokalizacji (S-1).
- Zużycie baterii na godzinę w czuwaniu i w trybie aktywnym (S-3).
