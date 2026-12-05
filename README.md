# ISKRA 2.0: sieć kryzysowa, która niesie zgłoszenia z kieszeni do kieszeni

> Best Hacking League 2026, kategoria Software: *Cyfrowa Tarcza: Systemy Odporne na Kryzys*. Drużyna **jjBOSS**.

Każdy telefon z ISKRĄ jest przekaźnikiem. Zgłoszenia i SOS same przechodzą z telefonu na telefon przez radio (Bluetooth, Wi-Fi Direct), **bez internetu i bez klikania**, aż dotrą do sztabu. Gdy w pobliżu nie ma nikogo, telefon sięga po kanały dalekiego zasięgu: LoRa, SMS (który u części operatorów przejdzie przez satelitę) i latarnię Bluetooth, którą przechwyci pierwszy przejeżdżający telefon z ISKRĄ.

**Status:** projekt 2.0, implementacja w toku. Natywna aplikacja na Androida.

> **STAN PO ZMIANIE PROJEKTU (5.12.2026).** Pierwsza wersja (PWA w przeglądarce, przekazywanie animowanym kodem QR, węzeł na laptopie) została zastąpiona. Jej dokumenty są w tagu [`v1-pwa`](https://github.com/Franio2018/BHL/tree/v1-pwa). Co z niej przejęliśmy, a co zastąpiliśmy: [docs/DECYZJE.md](docs/DECYZJE.md), pkt 2.

## Dwa scenariusze, dla których to robimy
1. **Pokój pełen ludzi.** Świadek wypadku wchodzi do sali. Jego zgłoszenie samo przechodzi na telefon osoby 1, potem 2, 3… n.
2. **Pustkowie.** Wypadek tam, gdzie w promieniu 5 km nie ma nikogo poza poszkodowanymi. Telefon wspina się po drabinie kanałów: internet → Wi-Fi schronu → telefony obok → LoRa → SMS/satelita → latarnia dla przechodnia → podpowiedź 112.

**Dlaczego aplikacja natywna:** przeglądarka nie umie nadawać przez Bluetooth, nie działa w tle i każde połączenie wymaga kliknięcia.

## ISKRA 2.0 w jednym akapicie
Usługa w tle stale szuka innych telefonów w zasięgu Bluetooth i Wi-Fi (Google Nearby Connections). Gdy je znajdzie, telefony wymieniają listy znanych zdarzeń i dosyłają sobie brakujące, najpierw SOS, potem medyczne, potem resztę. Każdy telefon niesie cudze zgłoszenia dalej, aż trafią do **węzła** (laptop w schronie albo serwer w internecie). Węzeł zapisuje je i wypuszcza do sieci podpisane **potwierdzenie odbioru**, które wraca tą samą drogą: telefony przestają nieść dostarczone zgłoszenie, a poszkodowany widzi „✓ Sztab otrzymał twoje SOS”. Zgłoszenia są podpisane Ed25519, więc pośrednik może je przekazać, ale nie może ich zmienić, a `id` = hash treści, więc duplikaty znikają same.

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
| [docs/DECYZJE.md](docs/DECYZJE.md) | Decyzje, co zastąpiły z wersji 1, otwarte pytania | wszyscy |
| [CLAUDE.md](CLAUDE.md) | Zasady pracy dla ludzi i agentów AI, git | wszyscy, agenci |
| [docs/RESEARCH.md](docs/RESEARCH.md), [docs/JAKOSC_DANYCH.md](docs/JAKOSC_DANYCH.md) | Tło z wersji 1: podobne rozwiązania, jakość danych od ludzi | do prezentacji |
| [docs/Zadanie-SW.pdf](docs/Zadanie-SW.pdf) | Treść zadania i kryteria oceny | wszyscy |

**Pierwszeństwo przy sprzeczności:** MODEL_DANYCH.md → PROTOKOL_MESH.md → DECYZJE.md → reszta.

## Technologie

| Warstwa | Technologia |
|---|---|
| Telefon: rdzeń w tle | Kotlin, foreground service, Google Nearby Connections, Android BLE, Room (SQLite), BouncyCastle (Ed25519) |
| Telefon: ekrany | Capacitor + Vite + React, Leaflet |
| Wspólny kod | TypeScript (`core/`): CBOR, podpisy `@noble/ed25519`, logika stanu |
| Węzeł i sztab | Node 24, `node:sqlite`, HTTP + WebSocket, mDNS; dashboard w React |
| Daleki zasięg | moduły LoRa z Meshtastic (868 MHz), SMS, ogłoszenia BLE 5 (Coded PHY) |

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
