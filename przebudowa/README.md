# ISKRA 2.0: przebudowa na radio

> Komplet dokumentów do zbudowania ISKRY od zera w nowym podejściu: **telefony same przekazują sobie zgłoszenia przez radio (Bluetooth, Wi-Fi Direct), bez internetu i bez QR, a gdy w pobliżu nie ma nikogo, sięgamy po kanały dalekiego zasięgu (LoRa, SMS, satelita przez operatora)**.
>
> Stan: propozycja zespołu jjBOSS, 5.12.2026. Do czasu przyjęcia obowiązują dokumenty z [`docs/`](../docs/). Po przyjęciu ten katalog je zastępuje (zob. [DECYZJE.md](DECYZJE.md), sekcja „Co zastępujemy”).

## Dlaczego przebudowa

Stary plan zakładał PWA w przeglądarce, węzeł na laptopie i przekazywanie danych animowanym kodem QR. QR wymaga dwóch osób, które świadomie stoją obok siebie i celują telefonem w ekran. Chcemy, żeby informacja **sama** płynęła od telefonu do telefonu, tak jak lokalizacja AirTaga przez cudze iPhone'y:

1. **Pokój pełen ludzi.** Świadek wypadku wchodzi do pokoju. Jego zgłoszenie samo przechodzi na telefon osoby 1, potem 2, 3… n, bez klikania.
2. **Pustkowie.** Wypadek tam, gdzie w promieniu 5 km nie ma nikogo poza poszkodowanymi. Telefon musi wydostać zgłoszenie dalej: LoRa, SMS, satelita albo przechwycenie przez pierwszego przejeżdżającego.

**Przeglądarka tego nie umie.** Web Bluetooth nie nadaje, nie działa w tle i każde połączenie wymaga kliknięcia. Dlatego telefon dostaje **natywną aplikację na Androida** z usługą działającą w tle. Model danych (podpisane, niezmienne zdarzenia z `id` = hash) zostaje, bo do sieci plotkowej (gossip) pasuje idealnie.

## Jak czytać

| Plik | Co ustala | Kto czyta najpierw |
|---|---|---|
| [FUNKCJE.md](FUNKCJE.md) | Pełna lista funkcji aplikacji z etapami | wszyscy |
| [SCENARIUSZE.md](SCENARIUSZE.md) | Dwa scenariusze, drabina kanałów, scenariusz demo, co mówimy jury | wszyscy |
| [ARCHITEKTURA.md](ARCHITEKTURA.md) | Komponenty, stos, struktura repo, przepływy danych | wszyscy |
| [MODEL_DANYCH.md](MODEL_DANYCH.md) | **Kontrakt danych:** format na łączu, typy zdarzeń, przechowywanie, migawka, potwierdzenia | wszyscy, przed kodem |
| [PROTOKOL_MESH.md](PROTOKOL_MESH.md) | Protokół plotkowy telefon ↔ telefon przez Nearby Connections | Android, core |
| [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md) | Pustkowie: beacon BLE, LoRa (Meshtastic), SMS, satelita, internet | Android, węzeł |
| [LOGIKA.md](LOGIKA.md) | Stan liczony ze zdarzeń: priorytety, deduplikacja, wiarygodność, prognoza | core, dashboard |
| [INTERFEJS.md](INTERFEJS.md) | Ekrany telefonu i dashboardu, teksty, stany sieci | UI |
| [SPRZET_I_SRODOWISKO.md](SPRZET_I_SRODOWISKO.md) | **Czego potrzebujemy:** telefony, moduły LoRa, narzędzia, uprawnienia, konfiguracja krok po kroku | wszyscy, najpierw |
| [PLAN.md](PLAN.md) | Etapy, spike'i, historyjki z kryteriami akceptacji, podział pracy, testy, ryzyka | wszyscy |
| [DECYZJE.md](DECYZJE.md) | Decyzje przebudowy, co zastępują w `docs/`, otwarte pytania | wszyscy |
| [ZASADY_DLA_AI.md](ZASADY_DLA_AI.md) | Zasady dla agentów AI piszących kod (następca głównego `CLAUDE.md`) | agenci |

**Pierwszeństwo przy sprzeczności:** MODEL_DANYCH.md → PROTOKOL_MESH.md → DECYZJE.md → reszta.

## ISKRA 2.0 w jednym akapicie

Każdy telefon z ISKRĄ to węzeł sieci. Usługa w tle stale szuka innych telefonów w zasięgu Bluetooth i Wi-Fi (Google Nearby Connections). Gdy je znajdzie, telefony wymieniają listy znanych zdarzeń i dosyłają sobie brakujące, najpierw SOS, potem medyczne, potem resztę. Każdy telefon niesie cudze zgłoszenia dalej, aż trafią do **węzła** (laptop w schronie albo serwer w internecie). Węzeł zapisuje je i wypuszcza do sieci podpisane **potwierdzenie odbioru**, które wraca tą samą drogą: telefony przestają nieść dostarczone zgłoszenie, a poszkodowany widzi „✓ Sztab otrzymał twoje SOS”. Gdy w zasięgu radia nie ma nikogo, telefon próbuje po kolei: internet, LoRa (moduł Meshtastic), SMS (który u części operatorów przejdzie przez satelitę) i tryb latarni: nadaje SOS przez Bluetooth tak, żeby przechwycił je pierwszy przejeżdżający telefon z ISKRĄ.

## Słowniczek

| Pojęcie | Znaczenie |
|---|---|
| **Zdarzenie** | Podpisany, niezmienny rekord (SOS, zgłoszenie, zmiana zapasu…). `id` = SHA-256 jego treści. |
| **Torba** (`bag`) | Zdarzenia, które telefon niesie i rozsyła dalej: własne i cudze. Następca „skrzynki nadawczej” z B22. |
| **Węzeł** | Serwer z pełnym dziennikiem: laptop w schronie (sieć lokalna) albo serwer w internecie. Liczy obraz sytuacji i wystawia potwierdzenia. |
| **Migawka** | Obraz sytuacji policzony i podpisany przez węzeł. Też płynie przez sieć telefonów. |
| **Potwierdzenie** (`NODE_ACK`) | Podpisane przez zaufany węzeł zdarzenie „mam te zdarzenia”. Telefony usuwają wtedy dostarczone zdarzenia z torby. |
| **Plotka** (gossip) | Sposób rozchodzenia się: każdy, kto coś wie, mówi to każdemu, kogo spotka, kto tego jeszcze nie wie. |
| **Przeskok** (hop) | Jedno przekazanie telefon → telefon. |
| **Nearby Connections** | Biblioteka Google (Android) do łączenia telefonów w pobliżu przez BLE, Bluetooth i Wi-Fi, bez internetu i bez parowania. |
| **Latarnia** (beacon) | Tryb, w którym telefon poszkodowanego nadaje SOS w ogłoszeniach BLE, żeby przechwycił je przechodzień. |
| **LoRa / Meshtastic** | Radio dalekiego zasięgu (km) w paśmie 868 MHz. Meshtastic to otwarty firmware do tanich modułów LoRa, łączonych z telefonem przez Bluetooth. |
