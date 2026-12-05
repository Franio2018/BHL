# Decyzje ISKRY 2.0

> Decyzje, na których stoi ISKRA 2.0, oraz to, które decyzje z wersji 1 (PWA + QR, dokumenty w tagu `v1-pwa`) zastępują. Numery w pkt 2 (A1, B22…) to numery ze starego `docs/DECYZJE.md` w tym tagu. Oznaczenia: **P** = proponowane, do zatwierdzenia przez zespół; ✅ = zatwierdzone.

## 1. Decyzje

| # | Obszar | Decyzja | Status |
|---|---|---|---|
| P1 | Kierunek | Przekaz telefon ↔ telefon **automatycznie przez radio**, bez QR. Gdy nikogo nie ma w pobliżu: drabina kanałów (internet, Wi-Fi węzła, LoRa, SMS/satelita przez operatora, latarnia BLE, 112). | P |
| P2 | Platforma | Natywna aplikacja **Android** (Capacitor + Kotlin). PWA i iOS poza zakresem. | P |
| P3 | Podział kodu | Wszystko, co musi działać przy zgaszonym ekranie (tożsamość, torba, protokół, łącza), w Kotlinie (`MeshService`). Ekrany i logika stanu w TypeScripcie (`core/`, React). | P |
| P4 | Transport bliski | Google **Nearby Connections**, strategia `P2P_CLUSTER`, auto-akceptacja połączeń. | P |
| P5 | Protokół | Plotka z wymianą list krótkich id (`have` / `want` / `events`) + plotka gorliwa + tryby pracy ([PROTOKOL_MESH.md](PROTOKOL_MESH.md)). | P |
| P6 | Format | **CBOR na łączu, podpisujemy bajty treści.** `id` = SHA-256(bajty `body`), podpis Ed25519 nad `id`. Bez kanonicznego JSON-a. | P (zmienia kontrakt danych) |
| P7 | Potwierdzenia | `NODE_ACK` podpisany przez **zaufany węzeł** płynie przez mesh i czyści torby; nagrobki na 48 h. Poszkodowany widzi „✓ Sztab otrzymał”. | P |
| P8 | Migawka | Podpisana przez węzeł, płynie przez mesh, telefon trzyma najnowszą od każdego węzła. | P |
| P9 | Torba | Następca skrzynki nadawczej z B22: niesie własne i cudze zdarzenia, limity 500 zdarzeń / 1 MB, SOS nigdy nie wypada. | P |
| P10 | Węzeł | Node 24, `node:sqlite`, `POST /api/sync` (CBOR po HTTP), WebSocket dla dashboardu, mDNS. **Bez HTTPS w sieci lokalnej**; HTTPS tylko dla węzła w internecie. | P |
| P11 | Satelita | Nie obiecujemy dostępu do systemowego SOS satelitarnego (brak API). „Satelita” = SMS przez operatora z usługą satelitarną + modem Iridium w planach. | P |
| P12 | LoRa | Moduły Meshtastic 868 MHz (`EU_868`), port `PRIVATE_APP`, tylko klasa 0–1, jeden pakiet na zdarzenie. Bramka przy węźle przez USB. | P |
| P13 | Latarnia | Ogłoszenia BLE rozszerzone z SOS (Coded PHY, jeśli jest), odbiór w tle przez skan z `PendingIntent`; zapas 31 B + Nearby. | P |
| P14 | Logika stanu | Bez zmian względem starych decyzji (A9–A11, B1, B14, B15, C9 z rekomendacjami), zebrane w [LOGIKA.md](LOGIKA.md). Liczba przeskoków nie podnosi wiarygodności. | P |
| P15 | Reakcja w zakresie hackathonu | `ASSIGN` przeniesione z E6 do E3: „Wyślij pomoc” na dashboardzie, węzeł podpisuje przydział, który wraca siecią telefonów (i kanałem LoRa/SMS) jako „Ekipa w drodze” u zgłaszającego. `ASSIGN` tylko od zaufanych węzłów. Powód: kryterium „Praktyczne zastosowanie” wymaga przejścia od zgłoszenia do reakcji. Widok ekipy i `TASK_STATUS` zostają w E6. | ✅ 5.12.2026 |

## 2. Co zastąpiliśmy z wersji 1

| Stara decyzja | Co się dzieje |
|---|---|
| A3 (IndexedDB/Dexie, `@noble` na telefonie) | na telefonie SQLite (Room) i BouncyCastle w Kotlinie; `@noble` zostaje w `core/` (węzeł, testy, dane startowe) |
| A4 (Android + Chrome) | Android, aplikacja natywna |
| A5, B13, C2, C3, C7 (HTTPS, `mkcert`, flaga Chrome, sieć demo) | znikają; zostaje tylko zapora i mDNS ([SPRZET_I_SRODOWISKO.md](SPRZET_I_SRODOWISKO.md), pkt 5) |
| A7, B22 (protokół sync, skrzynka + migawka) | rozwinięte: torba + plotka + `NODE_ACK` + podpisana migawka |
| A8, B16, US-09, US-10, UC-18 (animowany QR) | **usunięte**. QR zostaje tylko na plakacie w schronie (adres węzła) |
| A14 (Leaflet + kafelki) | bez zmian; kafelki dopiero w E6 |
| A16 (LoRa poza zakresem) | LoRa w zakresie (E4) |
| B5 (kanoniczny JSON) | zastąpione przez P6 |
| B17 (flaga `atNode`) | zbędna: `deliveredAt` z `NODE_ACK` |
| B20 (stos i struktura repo) | [ARCHITEKTURA.md](ARCHITEKTURA.md), pkt 3–4 |
| C8 (`PROXIMITY_FIX` z QR) | `PROXIMITY_FIX` z radia (Nearby ~50 m, latarnia ~300 m) |
| UC-19 (SMS w P2) | SMS w E4 |
| UC-20 (kurier) | wbudowany w protokół od E2, z potwierdzeniem dostarczenia |

Bez zmian (przechodzą do nowego modelu): A1, A2 (z nowym sposobem liczenia), A6, A9–A13, A15, B1, B3, B4 („Cofnij” 5 s przed wysyłką), B6, B9, B14, B15, B18, C9.

## 3. Otwarte pytania

| # | Pytanie | Propozycja | Decyzja |
|---|---|---|---|
| O-1 | Ile mamy telefonów z Androidem i Usługami Google Play? | zebrać do tabeli w SPRZET_I_SRODOWISKO.md, pkt 1; bez 4 nie zaczynamy E2 | |
| O-2 | Kupujemy moduły LoRa? Ile i jakie? | 2× Heltec V3 (bramka + poszkodowany), opcjonalnie T-Beam z GPS | |
| O-3 | **Prywatność SOS:** każdy przekaźnik może odczytać pozycję poszkodowanego. | v1: jawnie (sąsiad może pomóc szybciej niż sztab). E6: dokładna pozycja szyfrowana kluczem publicznym sztabu (X25519), w jawnej części tylko przybliżenie ~1 km i „ktoś w pobliżu potrzebuje pomocy”. | |
| O-4 | Czy telefon mieszkańca pokazuje cudze SOS z pobliża? | tak, bez autora i z kierunkiem/odległością, z powiadomieniem „W pobliżu ktoś wzywa pomocy” | |
| O-5 | Lista zaufanych węzłów: wkompilowana czy `NODE_CERT`? | v1 wkompilowana (`seed/nodes.json`), `NODE_CERT` w E6 | |
| O-6 | Numer bramki SMS w publicznym repo | numer z karty SIM kupionej na demo, nie prywatny | |
| O-7 | Węzeł w internecie (VPS) na demo? | nie; na slajd. Na demo tylko węzeł lokalny | |
| O-8 | Nazwa pakietu Androida | `pl.jjboss.iskra` | |
| O-9 | Czy zostawiamy wersję webową dla iPhone'ów (PWA podłączona tylko do węzła)? | nie na start; E6 jako „strona w schronie” bez meshu | |
| O-10 | Przejście na wersję 2.0 | wersja 1 w tagu `v1-pwa`, dokumenty 2.0 w `docs/`, zasady w głównym `CLAUDE.md` | ✅ 5.12.2026 |
