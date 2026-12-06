# ISKRA 2.0: sieć kryzysowa, która niesie zgłoszenia z kieszeni do kieszeni

> Best Hacking League 2026, kategoria Software: *Cyfrowa Tarcza: Systemy Odporne na Kryzys*. Drużyna **jjBOSS**.

Każdy telefon z ISKRĄ jest przekaźnikiem. Zgłoszenia i SOS same przechodzą z telefonu na telefon przez radio (Bluetooth, Wi-Fi Direct), **bez internetu i bez klikania**, aż dotrą do sztabu. Gdy w pobliżu nie ma nikogo, telefon sięga po kanały dalekiego zasięgu: LoRa, SMS (który u części operatorów przejdzie przez satelitę) i latarnię Bluetooth, którą przechwyci pierwszy przejeżdżający telefon z ISKRĄ.

**Status:** działający prototyp: aplikacja na Androida, węzeł na laptopie i dashboard sztabu, sprawdzone na dwóch telefonach. Co działa, a co jest jeszcze projektem: [Stan prototypu](#stan-prototypu).

> **STAN PO ZMIANIE PROJEKTU (5.12.2026).** Pierwsza wersja (PWA w przeglądarce, przekazywanie animowanym kodem QR, węzeł na laptopie) została zastąpiona. Jej dokumenty są w tagu [`v1-pwa`](https://github.com/Franio2018/BHL/tree/v1-pwa). Co z niej przejęliśmy, a co zastąpiliśmy: [docs/DECYZJE.md](docs/DECYZJE.md), pkt 2.

## Dwa scenariusze, dla których to robimy
1. **Pokój pełen ludzi.** Świadek wypadku wchodzi do sali. Jego zgłoszenie samo przechodzi na telefon osoby 1, potem 2, 3… n.
2. **Pustkowie.** Wypadek tam, gdzie w promieniu 5 km nie ma nikogo poza poszkodowanymi. Telefon wspina się po drabinie kanałów: internet → Wi-Fi schronu → telefony obok → LoRa → SMS/satelita → latarnia dla przechodnia → podpowiedź 112.

**Dlaczego aplikacja natywna:** przeglądarka nie umie nadawać przez Bluetooth, nie działa w tle i każde połączenie wymaga kliknięcia.

## ISKRA 2.0 w jednym akapicie
Aplikacja stale szuka innych telefonów w zasięgu Bluetooth i Wi-Fi (Google Nearby Connections). Gdy je znajdzie, telefony wymieniają listy znanych zdarzeń i dosyłają sobie brakujące, najpierw SOS, potem medyczne, potem resztę. Każdy telefon niesie cudze zgłoszenia dalej, aż trafią do **węzła** (laptop w schronie albo serwer w internecie). Węzeł zapisuje je i wypuszcza do sieci podpisane **potwierdzenie odbioru**, które wraca tą samą drogą: telefony przestają nieść dostarczone zgłoszenie, a poszkodowany widzi „✓ dotarło do sztabu”. Zgłoszenia są podpisane Ed25519, więc pośrednik może je przekazać, ale nie może ich zmienić, a `id` = hash treści, więc duplikaty znikają same.

## Stan prototypu

Stan na 6.12.2026. Każdy punkt ze sposobem sprawdzenia: [docs/STAN_UC.md](docs/STAN_UC.md).

**Sprawdzone na prawdziwych telefonach** (Galaxy S24 i Galaxy A3 z Androidem 7.0 w trybie samolotowym, laptop jako węzeł):
- zgłoszenie zagrożenia bez internetu w 2–3 dotknięciach; SOS z 5 s na „Cofnij”;
- zgłoszenie samo, bez dotknięcia, przechodzi na telefon obok (ok. 6 s od zapisu, w tym 5 s na „Cofnij”), a stamtąd do węzła; odbiorca widzi „📡 z sieci telefonów, 1 przeskok”;
- sztab widzi incydent na dashboardzie (SOS na górze, liczba zgłoszeń, wiarygodność, kanał), wybiera ekipę i klika „Wyślij pomoc”;
- „✓ dotarło do sztabu” i „🚑 Ekipa w drodze” wracają przez sieć telefonów także do telefonu, który nigdy nie był w sieci węzła; telefony przestają wtedy nieść dostarczone zgłoszenie;
- pasek sieci („1 telefon obok · niosę 0 · sztab: przed chwilą”), punkty wody, prądu i schronień z zapasami i prognozą, podpisana migawka sytuacji przekazywana przez sieć telefonów.

**Sprawdzone testami automatycznymi** (Vitest i JUnit): łączenie zgłoszeń z jednego miejsca w jeden zweryfikowany incydent, odsiewanie fałszywych alarmów („Już nieaktualne”), odrzucanie podrobionych podpisów i potwierdzeń od niezaufanych węzłów, plotka na 2–10 telefonach bez duplikatów, ten sam format bajt w bajt w TypeScripcie i Kotlinie.

**Ograniczenia prototypu:**
- Aplikacja musi być na ekranie (ekran nie gaśnie). Praca w kieszeni przy zgaszonym ekranie i tryby oszczędzania energii są zaprojektowane, ale jeszcze bez kodu.
- Adres węzła jest ustawiany przy budowaniu APK. Węzeł ogłasza się przez mDNS, ale telefon jeszcze go tak nie szuka.
- Kanały dalekiego zasięgu (LoRa, SMS, latarnia BLE) są na razie tylko w projekcie: [docs/DALEKI_ZASIEG.md](docs/DALEKI_ZASIEG.md).

## Dokumentacja

| Plik | Co ustala | Kto czyta najpierw |
|---|---|---|
| [docs/FUNKCJE.md](docs/FUNKCJE.md) | Pełna lista funkcji aplikacji z etapami | wszyscy |
| [docs/SCENARIUSZE.md](docs/SCENARIUSZE.md) | Dwa scenariusze, drabina kanałów, scenariusz demo, co mówimy jury | wszyscy |
| [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md) | Komponenty, stos, struktura repo, przepływy danych | wszyscy |
| [docs/MODEL_DANYCH.md](docs/MODEL_DANYCH.md) | **Kontrakt danych:** format na łączu, typy zdarzeń, przechowywanie, migawka, potwierdzenia | wszyscy, przed kodem |
| [docs/PROTOKOL_MESH.md](docs/PROTOKOL_MESH.md) | Protokół plotkowy telefon ↔ telefon przez Nearby Connections | Android, core |
| [docs/DALEKI_ZASIEG.md](docs/DALEKI_ZASIEG.md) | Pustkowie: latarnia BLE, LoRa (Meshtastic), SMS, satelita, internet | Android, węzeł |
| [docs/LOGIKA.md](docs/LOGIKA.md) | Stan liczony ze zdarzeń: priorytety, deduplikacja, wiarygodność, prognoza | core, dashboard |
| [docs/INTERFEJS.md](docs/INTERFEJS.md) | Ekrany telefonu i dashboardu, teksty, stany sieci | UI |
| [docs/SPRZET_I_SRODOWISKO.md](docs/SPRZET_I_SRODOWISKO.md) | **Czego potrzebujemy:** telefony, moduły LoRa, narzędzia, uprawnienia, konfiguracja | wszyscy, najpierw |
| [docs/PLAN.md](docs/PLAN.md) | Etapy, spike'i, historyjki z kryteriami akceptacji, podział pracy, testy, ryzyka | wszyscy |
| [docs/PRZYPADKI_UZYCIA.md](docs/PRZYPADKI_UZYCIA.md) | Zakres hackathonu: przypadki użycia UC-1…UC-13 z kryteriami | wszyscy |
| [docs/STAN_UC.md](docs/STAN_UC.md) | Co z przypadków użycia działa i jak to sprawdziliśmy | wszyscy, przed demo |
| [docs/DECYZJE.md](docs/DECYZJE.md) | Decyzje, co zastąpiły z wersji 1, otwarte pytania | wszyscy |
| [CLAUDE.md](CLAUDE.md) | Zasady pracy dla ludzi i agentów AI, git | wszyscy, agenci |
| [docs/RESEARCH.md](docs/RESEARCH.md), [docs/JAKOSC_DANYCH.md](docs/JAKOSC_DANYCH.md) | Tło z wersji 1: podobne rozwiązania, jakość danych od ludzi | do prezentacji |
| [docs/Zadanie-SW.pdf](docs/Zadanie-SW.pdf) | Treść zadania i kryteria oceny | wszyscy |

**Pierwszeństwo przy sprzeczności:** MODEL_DANYCH.md → PROTOKOL_MESH.md → DECYZJE.md → reszta.

## Technologie

### W działającym prototypie

| Warstwa | Technologia |
|---|---|
| Telefon: ekrany | Capacitor 6 (Android 7.0+), React 19, Vite 7, Leaflet z `protomaps-leaflet`: mapa offline z kafelków OpenStreetMap wbudowanych w APK |
| Telefon: torba i plotka | TypeScript w WebView: torba w IndexedDB (Dexie), sesja plotki (`hello` / `have` / `want` / `events`), oddawanie torby węzłowi przez HTTP w CBOR co 5 s |
| Telefon: radio i alarm (Kotlin) | Google Nearby Connections (`play-services-nearby`): BLE, Bluetooth i Wi-Fi, bez parowania i bez klikania; wtyczka `Alarm`: latarka wzorem SOS i dźwięk alarmu |
| Wspólny kod (`core/`) | TypeScript bez API przeglądarki i Node: deterministyczny CBOR (`cborg`), Ed25519 i SHA-256 (`@noble/ed25519` 3, `@noble/hashes`), jedna ścieżka przyjmowania zdarzeń (`ingest`), priorytety, logika stanu (deduplikacja, wiarygodność, przydziały, prognoza zapasów) |
| Węzeł (`server/`) | Node 24 (TypeScript bez kompilacji), `node:sqlite`, HTTP `POST /api/sync` w CBOR, WebSocket (`ws`) dla dashboardu, ogłaszanie mDNS (`bonjour-service`); podpisuje potwierdzenia, przydziały ekip i migawki |
| Sztab (`dashboard/`) | React 19, Vite 7, Leaflet z tą samą mapą offline; stan liczony tymi samymi funkcjami z `core/` |
| Testy i narzędzia | Vitest, JUnit, wspólne wektory testowe TS ↔ Kotlin (`testvectors/`), symulator plotki (`tools/sim/`), wycinanie mapy offline (`tools/map/`) |

### Napisane i przetestowane, jeszcze niepodpięte

- **Rdzeń telefonu w Kotlinie** (`app/android/mesh`): CBOR, kodowanie i weryfikacja zdarzeń, Ed25519 (BouncyCastle), `Ingest`, torba, sesja plotki, `NodeLink`, migawka. Przechodzi testy JUnit na tych samych wektorach co TypeScript. Zastąpi kod TS w WebView, gdy powstanie `MeshService`.
- **Szukanie węzła przez mDNS na telefonie** (`NodeDiscovery`, `NsdManager`).

### Zaprojektowane, jeszcze bez kodu

| Co | Technologia | Opis |
|---|---|---|
| Praca w kieszeni przy zgaszonym ekranie, tryby oszczędzania energii | `MeshService` (foreground service w Kotlinie), torba w Room (SQLite) | [ARCHITEKTURA.md](docs/ARCHITEKTURA.md), [PROTOKOL_MESH.md](docs/PROTOKOL_MESH.md), pkt 5 i 10 |
| Daleki zasięg (pustkowie) | moduły LoRa z firmware Meshtastic (868 MHz), SMS (u części operatorów przez satelitę), latarnia SOS w ogłoszeniach BLE 5 (Coded PHY) | [DALEKI_ZASIEG.md](docs/DALEKI_ZASIEG.md) |

## Jak uruchomić

Potrzebne: Node 24+, a do APK JDK 17, Android SDK i telefon z Androidem 7.0+ i Usługami Google Play. Polecenia uruchamiaj w korzeniu repo (na Windowsie nie z WSL).

```
npm install
npm test                       # Vitest: core, węzeł, aplikacja, dashboard, dane startowe, symulator
npm run keygen -- --add        # raz na laptop: klucz węzła w server/data/node.key (poza repo) i jego klucz publiczny w seed/nodes.json
```

**Podgląd bez telefonu.** Aplikacja działa w przeglądarce z atrapą radia, ale na prawdziwych, podpisanych zdarzeniach z `core/`. Każde polecenie w osobnym terminalu:
```
npm run dev -w server          # węzeł, port 5080
npm run dev -w dashboard       # sztab: http://localhost:5174
npm run dev -w app             # telefon: http://localhost:5173
```

**Telefony.** Krok po kroku, z testem radia: [app/TEST_RADIA.md](app/TEST_RADIA.md).
```
npm run seed:snapshot                                         # raz po keygen: migawka startowa do APK, podpisana kluczem węzła
VITE_NODE_URL=http://<IP laptopa>:5080 npm run build -w app   # bez zmiennej: http://192.168.137.1:5080 (laptop jako hotspot Windows)
cd app && npx cap sync android
cd android && ./gradlew test assembleDebug                    # testy JUnit i APK
adb install -r app/build/outputs/apk/debug/app-debug.apk      # na każdy telefon
```
Na laptopie: `npm run build -w dashboard`, potem `npm run dev -w server`. Węzeł poda dashboard pod `http://<IP laptopa>:5080/`.

- Klucz węzła musi być w `seed/nodes.json` przed zbudowaniem APK, inaczej telefony odrzucą jego potwierdzenia i przydziały.
- `VITE_NODE_URL=… npm run …` to składnia Git Basha; w PowerShellu najpierw `$env:VITE_NODE_URL='http://<IP laptopa>:5080'`.
- W sieci laptopa wystarczy jeden telefon. Pozostałe mogą być w trybie samolotowym z ręcznie włączonym Bluetoothem i Wi-Fi: ich zgłoszenia dojdą przez telefony obok.
- Telefon nie widzi węzła: w zaporze Windows reguła przychodząca TCP 5080 dla `node.exe`. Sprzęt i sieć demo: [docs/SPRZET_I_SRODOWISKO.md](docs/SPRZET_I_SRODOWISKO.md).

**Symulator** rozchodzenia się zgłoszeń dla 10, 30 i 100 telefonów: `npm run sim` (wyniki i wykres w `tools/sim/out/`).

## Słowniczek

| Pojęcie | Znaczenie |
|---|---|
| **Zdarzenie** | Podpisany, niezmienny rekord (SOS, zgłoszenie, zmiana zapasu…). `id` = SHA-256 jego treści. |
| **Torba** (`bag`) | Zdarzenia, które telefon niesie i rozsyła dalej: własne i cudze. |
| **Węzeł** | Serwer z pełnym dziennikiem: laptop w schronie (sieć lokalna) albo serwer w internecie. Liczy obraz sytuacji i wystawia potwierdzenia. |
| **Migawka** | Obraz sytuacji policzony i podpisany przez węzeł. Też płynie przez sieć telefonów. |
| **Potwierdzenie** (`NODE_ACK`) | Podpisane przez zaufany węzeł zdarzenie „mam te zdarzenia”. Telefony usuwają wtedy dostarczone zdarzenia z torby. |
| **Plotka** (gossip) | Każdy, kto coś wie, mówi to każdemu, kogo spotka, kto tego jeszcze nie wie. |
| **Przeskok** (hop) | Jedno przekazanie telefon → telefon. |
| **Nearby Connections** | Biblioteka Google (Android) do łączenia telefonów w pobliżu przez BLE, Bluetooth i Wi-Fi, bez internetu i bez parowania. |
| **Latarnia** (beacon) | Tryb, w którym telefon poszkodowanego nadaje SOS w ogłoszeniach BLE, żeby przechwycił je przechodzień. |
| **LoRa / Meshtastic** | Radio dalekiego zasięgu (km) w paśmie 868 MHz. Meshtastic to otwarty firmware do tanich modułów LoRa, łączonych z telefonem przez Bluetooth. |
