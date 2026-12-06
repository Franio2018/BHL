# Plan budowy

> Etapy, spike'i, historyjki z kryteriami akceptacji, podział pracy, testy i ryzyka. Kolejność wynika z ryzyka: **najpierw sprawdzamy na telefonach to, czego nie da się sprawdzić na papierze**, potem budujemy.
>
> **Na hackathon obowiązuje wersja minimalna z sekcji 0.** Pełny plan (sekcje 1–8) to docelowa ISKRA 2.0, a do 09:00 6.12 się nie zmieści.

## 0. Wersja minimalna na hackathon (do zamrożenia kodu 6.12, 09:00)

**Stan 5.12 ok. 19:00: zaczynamy kodowanie.** Bramka go / no-go przeszła: mamy **2 telefony z Androidem (Galaxy S24 i Galaxy A3 z Androidem 7.0)**, a spike S-1 (`spikes/s1-nearby`) pokazał, że same się znajdują, łączą bez kliknięcia i wymieniają dane w trybie samolotowym. Budujemy plan A (radio). **Co dokładnie budujemy, z kryteriami i godzinami: [PRZYPADKI_UZYCIA.md](PRZYPADKI_UZYCIA.md).**

**Stan 5.12 po południu (dla kontekstu):** w repo nie było kodu, zespół miał **1 telefon z Androidem (Galaxy S24) i 2 iPhone'y**, zespół nie zna Kotlina, a audyt wykonalności wersji 1 (`docs/WYKONALNOSC.md` w tagu `v1-pwa`) już dla starego, mniejszego planu wyliczył lukę ~25%. Pełny plan (Kotlin, Room, BouncyCastle, CBOR w dwóch językach, latarnia, LoRa, SMS, mDNS, symulator) jest kilka razy większy. Dlatego na jutro budujemy tylko rdzeń, który pokazuje to, o co prosił mentor: **dwa obce telefony same wymieniają zgłoszenia, bez klikania**.

### 0.1 Bramka go / no-go
| Kiedy | Co | Gotowe, gdy | Jeśli nie |
|---|---|---|---|
| ✅ **do ~21:00** | **pożyczyć drugi telefon z Androidem** i Usługami Google Play (inna drużyna, mentor, organizatorzy, rodzina). iPhone'y się nie liczą: iOS nie ma Nearby Connections. Emulator Androida też nie: nie ma Bluetootha ani Wi-Fi Direct, więc Nearby w nim nie działa. Równolegle zainstalować Android Studio i zrobić pierwszy build Gradle, póki jest internet | 2 telefony z Androidem w tabeli w SPRZET_I_SRODOWISKO.md, pkt 1; `npx cap run android` działa | **plan awaryjny z sekcji 0.5** |
| ✅ **do ~22:00** | spike S-1 w wersji minimalnej: Capacitor + wtyczka Nearby, dwa telefony w trybie samolotowym z włączonym Bluetooth i Wi-Fi wysyłają sobie 1 KB w obie strony, **bez kliknięcia** | log z czasem połączenia | **plan awaryjny z sekcji 0.5**, a przebudowa idzie na slajd „następna wersja” |

**Wynik bramki (5.12):** obie pozycje spełnione. Drugi Android to Galaxy A3 (2016, API 24, P22). S-1 przeszło na S24 + A3; poprawka po teście: po rozłączeniu z telefonem, który zniknął z wyszukiwania, szukanie trzeba uruchomić od nowa, bo Nearby nie zgłasza go drugi raz (#28). Wtyczka `Nearby` w `app/` startuje z kodu spike'a.

### 0.2 Co robimy inaczej niż w pełnym planie
| Pełny plan | Wersja minimalna | Dlaczego |
|---|---|---|
| P3: rdzeń w Kotlinie (`MeshService`, Codec, Ingest, Bag, Room, BouncyCastle) | **Cała logika w TypeScripcie** w WebView: `core/` (CBOR przez `cborg`, `@noble/ed25519`), torba w IndexedDB (Dexie) | jeden język, jedna implementacja formatu, bez wektorów TS ↔ Kotlin |
| Wtyczka `Mesh` z pkt 6 | **Cienka wtyczka `Nearby`** (~200 linii Kotlina): `start()`, `stop()`, `send(endpointId, bytes)`, zdarzenia `found`, `connected`, `disconnected`, `bytes`. Auto-akceptacja połączeń. Logika sesji (`hello`/`have`/`want`/`events`) w TS. | Kotlin tylko przenosi bajty, więc da się go napisać z AI i przetestować w godzinę |
| Usługa w tle, praca przy zgaszonym ekranie, tryby pracy | **Aplikacja na ekranie**, ekran nie gaśnie (`keepAwake`), jeden tryb: stale ogłaszaj i szukaj | w demo telefony i tak leżą ekranem do góry i są pokazywane przez scrcpy |
| mDNS + `NodeLink` w Kotlinie | `fetch('http://<IP>:5080/api/sync')` z TS, **adres węzła na sztywno** w ustawieniach | `NsdManager` i mDNS na Windowsie z Dockerem i ZeroTierem to ryzyko bez wartości na scenie |
| `NODE_ACK` wraca przez mesh, nagrobki 48 h, podpisana migawka przez mesh | Węzeł odpowiada **tylko telefonowi, który do niego dotarł** (ack + migawka). Powrót potwierdzenia i przydziału przez mesh to rezerwa (krok 5 demo). | jeden protokół mniej do debugowania w nocy |
| Latarnia BLE, LoRa, SMS, symulator | **Slajd** | brak sprzętu (LoRa), brak pewności co do obsługi Coded PHY i skanu w tle, SMS gryzie się z narracją „bez sieci” |

Bez zmian względem pełnego planu: format zdarzenia z [MODEL_DANYCH.md](MODEL_DANYCH.md), pkt 1 („podpisujemy bajty”), typy zdarzeń z etapów 1–3, logika stanu z [LOGIKA.md](LOGIKA.md), węzeł Node 24 z `node:sqlite`, dashboard.

### 0.3 Zakres i kolejność
Szczegóły, kryteria akceptacji i plan godzinowy: [PRZYPADKI_UZYCIA.md](PRZYPADKI_UZYCIA.md) (UC-1 … UC-12). Skrót:

1. **Os. 1:** `core/` (codec, crypto, events, `prioritize`), węzeł `POST /api/sync` (z polem `out` dla `ASSIGN`) + SQLite + WebSocket dla dashboardu, dane startowe (z ekipami `TEAM`).
2. **Os. 2:** szkielet Capacitor, wtyczka `Nearby`, sesja plotki w TS (N-07 bez Kotlina), torba w Dexie.
3. **Os. 3:** ekrany SOS i Zgłaszam (N-04, N-05), dashboard (N-17) z przyciskiem „Wyślij pomoc” i ekran „Ekipa w drodze” (N-23), deduplikacja i wiarygodność (N-15), punkty i prognoza (N-16), jeśli starczy czasu.
4. **Rezerwa po 04:00:** `NODE_ACK` i `ASSIGN` przez mesh (N-10), migawka przez mesh (N-14), licznik przeskoków na ekranie.

**Demo:** kroki 0–4 ze [SCENARIUSZE.md](SCENARIUSZE.md), pkt 3 (2 Androidy). Krok 5 tylko z rezerwy. Wideo zapasowe nagrywamy zaraz po pierwszym udanym przejściu A → B → węzeł → „Ekipa w drodze”.

### 0.4 Ryzyka wersji minimalnej
| Ryzyko | Co robimy |
|---|---|
| Nearby łączy się wolno (kilka do kilkudziesięciu s), w sali hackathonu pełnej Bluetootha jeszcze wolniej | na scenie 2–3 telefony, nie 6; wideo zapasowe; na slajdzie zmierzone czasy, nie obietnice |
| Kolizje, gdy obie strony jednocześnie wołają `requestConnection` (`ALREADY_CONNECTED`, `IO_ERROR`) | inicjuje strona o mniejszym identyfikatorze; błędy „już połączono” ignorujemy; ponowienie po 3 s |
| Nearby wymaga włączonej lokalizacji albo dodatkowych zgód na danym Androidzie | sprawdza S-1; ekran zgód na starcie |
| Pierwszy build Android Studio i Gradle zajmuje 1–2 h | ✅ rozwiązane: Android Studio i SDK 35 są zainstalowane, spike buduje się i instaluje na S24 przez `adb` |
| Telefony nie łączą się ponownie po oddaleniu | ✅ rozwiązane w spike'u (#28): po rozłączeniu i co 15 s bez nikogo w zasięgu szukanie startuje od nowa; to samo przenosimy do wtyczki `Nearby` |
| Galaxy A3 ma Androida 7.0, więc może mieć stary WebView, a od niego zależy cały interfejs w Capacitorze | sprawdzić wersję „Android System WebView” na A3 (aktualizacja ze Sklepu Play, póki jest internet) i pierwszy szkielet Capacitora uruchomić od razu na A3, nie tylko na S24 |
| Brak internetu na laptopie w trakcie budowania (Gradle pobiera zależności) | pierwszy build `app/` robimy, póki jest internet; potem `--offline` |
| Dwa komplety dokumentów mylą agentów | ✅ rozwiązane (O-10, #17): `CLAUDE.md` i `docs/` opisują tylko wersję 2.0, wersja 1 jest w tagu `v1-pwa` |
| Jury pyta: „obcy czytają pozycję z mojego SOS?” | odpowiedź z O-3 na slajdzie: w kolejnej wersji dokładna pozycja szyfrowana kluczem sztabu (X25519) |

### 0.5 Plan awaryjny: 1 Android + 2 iPhone'y
> **Nieaktywny od 5.12 wieczorem:** bramka z pkt 0.1 przeszła. Zostaje jako opis na wypadek awarii jednego z telefonów.

Jeśli do ~21:00 nie ma drugiego Androida albo spike S-1 nie przejdzie, **budujemy dalej ten sam kod 2.0, tylko bez radia**: `core/` (format, podpisy, plotka, logika stanu), węzeł, dashboard i ten sam React. Nie wracamy do wersji 1 (tag `v1-pwa` zawiera same dokumenty, a jej kontrakt, kanoniczny JSON i mkcert, zastąpiły decyzje P6 i DECYZJE.md pkt 2). Dzięki temu pierwsze godziny pracy są wspólne dla planu A i B, a decyzję podejmujemy bez straty kodu.

| Element | Co robimy |
|---|---|
| **S24** | Aplikacja natywna jak w planie A (Capacitor), tylko bez partnera do Nearby: zgłasza i synchronizuje się z węzłem przez `fetch`. |
| **iPhone'y i Chrome** | Węzeł serwuje ten sam build Reacta jako zwykłą stronę `http://<IP>:5080/`. Strona rozmawia z węzłem przez `fetch` (`/api/sync`) i WebSocket. Format zdarzeń i podpisy te same co na Androidzie (`core/`). |
| **Uczciwie o iPhone'ach** | Bez HTTPS (bez mkcert) Safari nie daje service workera ani instalacji PWA, więc na iPhone'ach **nie ma trybu offline**: strona działa tylko w Wi-Fi węzła. Mówimy to wprost: iPhone to w demo „telefon przy schronie”, a pracę bez sieci pokazuje symulator. Brak też Battery API (pole `battery` pomijamy). |
| **Wymiana bez klikania** | Na scenie transportem jest Wi-Fi węzła: zgłoszenie z jednego telefonu samo pojawia się na pozostałych przez WebSocket, a „Wyślij pomoc” daje „Ekipa w drodze” na telefonie zgłaszającego. |
| **Symulator na dashboardzie** (N-12 przeniesione z rezerwy do zakresu) | 30 wirtualnych telefonów chodzi po mapie dzielnicy i wymienia zdarzenia sesją plotki **tym samym kodem z `core/`**. Widać falę rozchodzenia się zgłoszenia i SOS docierający do schronu. To wizualna odpowiedź na zarzut mentora („każdy musiałby skanować QR”). |
| **Na slajdzie** | „W wersji natywnej na Androida transportem jest Bluetooth i Wi-Fi Direct (Nearby Connections). Protokół i format zdarzeń są już gotowe i przetestowane w symulatorze, zmienia się tylko warstwa przesyłania.” Plus latarnia, LoRa i SMS z [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md) jako plany rozwoju. |

Uwaga z SPRZET_I_SRODOWISKO.md: jeśli S24 jest hotspotem, nie wchodzi w tryb samolotowy.

## Definicja „gotowe” (każda historyjka)
1. Działa na **prawdziwych telefonach** w trybie samolotowym z ręcznie włączonym Bluetooth i Wi-Fi (nie tylko w emulatorze).
2. Działa przy **zgaszonym ekranie**, jeśli historyjka dotyczy przekazywania danych (w wersji minimalnej z sekcji 0: wystarczy włączony ekran).
3. `npm test` przechodzi, `./gradlew test assembleDebug` w `app/android` przechodzi.
4. Logika w `core/` i `GossipSession` ma testy jednostkowe; formaty mają wektory testowe.
5. Interfejs po polsku, zgodny z [INTERFEJS.md](INTERFEJS.md).

## 1. Spike'i (przed etapem 1)

Krótkie, wyrzucalne próby na prawdziwym sprzęcie. Wynik każdego wpisujemy do tabeli w pkt 7 i, jeśli zmienia plan, do [DECYZJE.md](DECYZJE.md).

| # | Co sprawdzamy | Gotowe, gdy | Kto |
|---|---|---|---|
| S-1 ✅ | **Nearby: dwa telefony.** Przeszło 5.12 na S24 + A3 (`spikes/s1-nearby`). Minimalna aplikacja: ogłaszaj + szukaj + połącz + wyślij 1 KB w obie strony. Tryb samolotowy z Bluetooth i Wi-Fi; ekran zgaszony; lokalizacja włączona i wyłączona. | log z czasami połączenia; wiemy, które ustawienia są konieczne | Os. 2 |
| S-2 | **Nearby: 4–6 telefonów** w `P2P_CLUSTER`. Ile połączeń naraz, czas od zbliżenia do danych, zachowanie przy rozłączeniach. | liczby do pkt 4 i 5 w PROTOKOL_MESH.md | Os. 2 |
| S-3 | **Bateria:** 1 h czuwania i 1 h trybu aktywnego, ekran zgaszony. | % na godzinę dla każdego trybu | Os. 2 |
| S-4 | **Capacitor + wtyczka Kotlin:** JS woła metodę Kotlina, Kotlin wysyła zdarzenie do JS; Leaflet działa w WebView. | „hello” w obie strony na telefonie | Os. 3 |
| S-5 | **Kryptografia i CBOR w dwóch językach:** TS koduje i podpisuje, Kotlin weryfikuje, i odwrotnie. To samo `id`. | pierwszy plik `testvectors/codec.json` zielony w Vitest i JUnit | Os. 1 + Os. 2 |
| S-6 | **Latarnia BLE:** czy nasze telefony mają ogłoszenia rozszerzone i Coded PHY; czy skan z `PendingIntent` odbiera przy zgaszonym ekranie i zabitej aplikacji; zasięg na zewnątrz (1M i Coded). | tabela: telefon × funkcja × zasięg | Os. 2 |
| S-7 | **Meshtastic:** pakiet 200 B z telefonu przez moduł do modułu przy laptopie i do skryptu bramki. Droga A (AIDL aplikacji Meshtastic) czy B (własny BLE). Czy obce moduły przekazują nasz kanał. | wybrana droga i działający przykład | Os. 1 (bramka) + Os. 2 (telefon) |
| S-8 | **SMS:** wysłanie 2-częściowego SMS-a `ISK1` z aplikacji i odbiór na bramce, składanie części. | SOS z telefonu A zdekodowane na telefonie bramki | Os. 2 |
| S-9 | **mDNS:** telefon znajduje węzeł na Windows w sieci demo (zapora, profil sieci). | adres węzła wykryty bez wpisywania | Os. 1 |

## 2. Etapy

| Etap | Cel | Wynik do pokazania |
|---|---|---|
| **E0. Przygotowanie** | sprzęt (pkt 1 w SPRZET_I_SRODOWISKO.md), spike'i S-1, S-4, S-5, szkielet repo | dwa telefony wymieniają bajty; JS ↔ Kotlin; wspólne `id` |
| **E1. Fundament** | format zdarzeń, tożsamość, torba, UI SOS i Zgłaszam, węzeł z `/api/sync` | zgłoszenie z telefonu ląduje w SQLite węzła |
| **E2. Mesh w pokoju** | plotka przez Nearby, tryby pracy, potwierdzenia | **scenariusz pokoju działa na 4+ telefonach** (T-ROOM) |
| **E3. Sztab i reakcja** | migawka, dashboard, deduplikacja, wiarygodność, punkty i prognoza, operator, **„Wyślij pomoc” → „Ekipa w drodze”** (`ASSIGN`) | pełny scenariusz demo kroki 0–5, czyli od zgłoszenia do reakcji |
| **E4. Daleki zasięg** | SMS i bramka SMS; LoRa (jeśli są moduły) | SOS dociera do sztabu bez meshu i bez Wi-Fi |
| **E5. Latarnia** | ogłoszenia BLE z SOS, odbiór w tle, `PROXIMITY_FIX` | „przechodzień” zabiera SOS z zablokowanym ekranem |
| **E6. Rozszerzenia** | `CONFIRM`/`DENY`, widok ekipy i `TASK_STATUS`, `NODE_CERT`, węzeł ↔ węzeł, `HEARTBEAT`, kafelki mapy, szyfrowanie (O-3) | ekipa zmienia status zadania na swoim telefonie |
| **E7. Prezentacja** | scenariusz z kliknięciami, wideo zapasowe, slajdy, 3 próby ze stoperem | gotowe demo |

Wideo zapasowe nagrywamy po każdym etapie, który działa (najpierw po E2).

## 3. Historyjki

### E1. Fundament
**N-01 · Format zdarzenia (Os. 1).** `core/` koduje treść w CBOR, liczy `id`, podpisuje i weryfikuje; dekoduje `Wire` bez ponownego kodowania.
- Wektory `codec.json` i `verify.json` przechodzą w TS i w Kotlinie.
- Zmiana jednego bajtu w `Wire` → odrzucenie z powodem „zły podpis”.
- `SOS` i `HAZARD` z pełną pozycją mają `Wire` ≤ 220 B (test).

**N-02 · Tożsamość urządzenia (Os. 2).** Przy pierwszym uruchomieniu `MeshService` tworzy klucz Ed25519, szyfruje go kluczem z Android Keystore i zapisuje.
- Klucz przetrwa restart aplikacji i telefonu; odinstalowanie usuwa go.
- `Mesh.identity()` zwraca klucz publiczny (hex).

**N-03 · Torba i przyjęcie zdarzeń (Os. 2).** Room: `bag`, `tombstone`, `snapshot`, `meta`. `Ingest` według PROTOKOL_MESH.md, pkt 7.
- Testy JUnit: duplikat, nagrobek, zły podpis, `ts` w przyszłości, limit autora, limit torby (SOS nie znika), `NODE_ACK` zaufany i niezaufany.

**N-04 · SOS jednym przytrzymaniem (Os. 3 UI + Os. 2 wtyczka).** Przytrzymanie 2 s → `Mesh.publish` → „Cofnij (5)” → ankieta → ekran czekania.
- „Cofnij” w ciągu 5 s usuwa SOS i nic nie wychodzi z telefonu (test: sąsiad niczego nie dostaje).
- Bez fixu GPS SOS wychodzi z `noLocation`; fix złapany później daje `LOCATION_UPDATE`.

**N-05 · Zgłoszenie dwoma dotknięciami (Os. 3).** „Zgłaszam” → kafelek → zapis; „Są ranni” tworzy `SURVEY {ref, injured: true}`.

**N-06 · Węzeł przyjmuje torbę (Os. 1).** `POST /api/sync`: weryfikacja, zapis w SQLite, odpowiedź `NODE_ACK` + migawka; odrzucenia w tabeli `rejects`.
- To samo zdarzenie wysłane dwa razy jest w bazie raz.
- `NODE_ACK` podpisany kluczem węzła z `server/data/node.key`.

### E2. Mesh w pokoju
**N-07 · Sesja plotki (Os. 2).** `GossipSession`: `hello` / `have` / `want` / `events` / `snap` / `bye`.
- JUnit: 2, 3 i 10 sesji w pamięci; po wymianie wszyscy mają sumę zdarzeń; nikt nie ma duplikatów.

**N-08 · Nearby jako łącze (Os. 2).** `NearbyLink` z `endpointInfo`, kto inicjuje, limit połączeń, ochłonięcie 60 s, rozłączenie po 15 s ciszy.
- Dwa telefony w trybie samolotowym, ekrany zgaszone: zgłoszenie z A jest na B w ≤ 20 s.

**N-09 · Tryby pracy (Os. 2).** Scheduler: aktywny / czuwanie / oszczędny według PROTOKOL_MESH.md, pkt 5. Powiadomienie stałe pokazuje stan.

**N-10 · Potwierdzenie wraca przez mesh (Os. 1 + Os. 2).** Telefon D oddaje torbę węzłowi, `NODE_ACK` przechodzi D → C → B → A.
- Na A: „✓ Sztab otrzymał”. Na B i C: zdarzenie zniknęło z torby i nie wraca od innych sąsiadów (nagrobek).

**N-11 · Pasek sieci i ekran diagnostyczny (Os. 3).** Liczba telefonów obok, „niosę N (k SOS)”, ostatni kontakt ze sztabem; szczegóły łączy i liczniki.

**N-12 · Symulator (Os. 1).** `tools/sim/`: 10–100 wirtualnych telefonów, parametry z pkt 5 protokołu, wykres czasu rozchodzenia.
- Wynik dla 30 telefonów w pokoju trafia na slajd.

### E3. Sztab
**N-13 · Węzeł znaleziony sam (Os. 2 + Os. 1).** `NodeLink` z mDNS, adresem z ustawień i adresem internetowym.
- Telefon wchodzi do sieci demo i w ≤ 10 s oddaje torbę bez żadnego kliknięcia.

**N-14 · Migawka (Os. 3 logika + Os. 1 podpis).** `snapshot()` dla `resident` i `staff`, podpisana, ≤ 24 KB; płynie przez mesh (`snap`).
- Telefon, który był przy węźle, przynosi migawkę do pokoju: mapa na B, C i D się aktualizuje.

**N-15 · Deduplikacja i wiarygodność (Os. 3).** Według LOGIKA.md, pkt 3–4.
- Dwa zgłoszenia „Wypadek” z dwóch telefonów w odległości 50 m → jeden incydent „zweryfikowany”.
- Wynik nie zależy od kolejności napływu (test z losowaniem).

**N-16 · Punkty, zapasy, prognoza (Os. 3).** `points()`, `forecast()`, widok operatora.
- 100 l wody, dwie zmiany offline −10 i −5 na dwóch telefonach → po dotarciu obu do węzła 85 l na dashboardzie i w migawce.

**N-17 · Dashboard (Os. 3).** Mapa incydentów, SOS, punktów; panel „pilne” z kanałem i przeskokami; odświeżanie przez WebSocket.

**N-18 · Mapa na telefonie (Os. 3).** Punkty i incydenty z `merge(migawki, torba)`, znaczek „📡 z sieci telefonów”.

**N-23 · Wyślij pomoc → Ekipa w drodze (Os. 3 dashboard i UI + Os. 1 węzeł + Os. 2 Ingest).** Zamyka kryterium „od zgłoszenia do reakcji”. Według MODEL_DANYCH.md (`ASSIGN`, pkt 4), ARCHITEKTURA.md („Reakcja”) i INTERFEJS.md (pkt 3 i 9).
- Dashboard: przy SOS i incydencie przycisk „Wyślij pomoc” z wyborem ekipy (`TEAM` z danych startowych); węzeł tworzy `ASSIGN` swoim kluczem i oddaje go telefonom w polu `out` odpowiedzi `/api/sync`.
- Telefon przyjmuje `ASSIGN` tylko od zaufanego węzła i niesie je plotką; `ASSIGN` od innego klucza jest odrzucone (test JUnit i T-FORGE).
- Telefon autora zgłoszenia (w `ref` albo `also`) pokazuje „🚑 Ekipa w drodze: <ekipa> (<godzina>)” z wibracją i powiadomieniem, także przy zgaszonym ekranie.
- Test T-REACT (pkt 5): od kliknięcia na dashboardzie do komunikatu na telefonie A, który jest 3 przeskoki od węzła, ≤ 60 s.
- `ASSIGN` z 2 id w `also` ma `Wire` ≤ 220 B (test rozmiaru).

### E4. Daleki zasięg
**N-19 · SOS przez SMS (Os. 2).** `SmsLink` według DALEKI_ZASIEG.md, pkt 4; bramka SMS jako rola aplikacji.
- Telefon A bez meshu i bez Wi-Fi, z zasięgiem: SOS w ≤ 2 min na dashboardzie, „✓” wraca SMS-em.

**N-20 · SOS przez LoRa (Os. 2 telefon + Os. 1 bramka).** Według wybranej drogi z S-7.
- Moduł poszkodowanego w innym budynku niż laptop: SOS na dashboardzie z kanałem „LoRa”.

### E5. Latarnia
**N-21 · Latarnia BLE (Os. 2).** Nadawanie SOS w ogłoszeniach rozszerzonych, zapas 31 B.
**N-22 · Odbiór latarni w tle (Os. 2).** Skan z `PendingIntent`; SOS trafia do torby przechodnia z zablokowanym ekranem.
- Test T-BEACON (pkt 5).

### E6. Rozszerzenia (kolejność do ustalenia)
**N-24 · Czuwanie po własnym SOS (Os. 3 ekran i licznik + Os. 2 dźwięk i latarka).** Według PRZYPADKI_UZYCIA.md, UC-13. Funkcja wyłącznie lokalna: stan czuwania nie opuszcza telefonu.
- Czysta logika `vigil(state, now, input)` w `app/src` (stany: `off` → `watching` → `asking` → `alarm`), test Vitest z atrapą zegara: włącza się tylko dla własnego SOS po oknie „Cofnij”, prośba co 3 min, alarm po 60 s bez reakcji, każde dotknięcie zeruje licznik, `CLOSE` własnego SOS kończy czuwanie.
- Alarm: sygnał na `STREAM_ALARM` z maksymalną głośnością (także przy wyciszonym telefonie), latarka wzorem SOS (`CameraManager.setTorchMode`), ekran na pełnej jasności z napisem „🆘 TU JEST OSOBA POTRZEBUJĄCA POMOCY”, bez migania szybciej niż 1 Hz.
- Jedno dotknięcie albo przycisk głośności zatrzymuje dźwięk, latarkę i jasny ekran w ≤ 1 s.
- Bateria < 15%: latarka raz na 10 s, dźwięk zostaje; czuwanie nie zmienia trybu pracy meshu.
- Czuwanie nie tworzy żadnego zdarzenia i nie wysyła niczego (test: torba i ramki plotki bez zmian w czasie alarmu).
- Na hackathon: aplikacja na ekranie (`keepAwake`); dźwięk i latarka przez cienką wtyczkę Kotlina. Docelowo licznik i alarm w `MeshService`, żeby działały przy zgaszonym ekranie i zabitym WebView. Nowe metody wtyczki (np. `alarm({ on })`) wymagają uzgodnienia interfejsu `Mesh` przez Os. 2 i Os. 3 (pkt 6).
- Na prawdziwych telefonach (S24 i A3) w trybie samolotowym i z wyciszeniem: od prośby bez reakcji do dźwięku i latarki ≤ 60 s.

Pozostałe: `CONFIRM`/`DENY` w UI · widok ekipy z `TASK_STATUS` (przyjęte / w drodze / zamknięte) · `HEARTBEAT` · `PROXIMITY_FIX` · `NODE_CERT` · węzeł ↔ węzeł · kafelki PMTiles · szyfrowanie pozycji SOS (O-3) · Quick Share APK i strona z APK na węźle.

## 4. Podział pracy (3 osoby)

| Osoba | Zakres | Katalogi |
|---|---|---|
| **Os. 1: dane i węzeł** | format zdarzeń, kryptografia, wektory testowe, `prioritize`, węzeł (`/api/sync`, SQLite, mDNS, `NODE_ACK`, podpis migawki), bramka LoRa po stronie laptopa, symulator | `core/` (codec, crypto, events), `server/`, `testvectors/`, `tools/` |
| **Os. 2: Android natywny** | `MeshService`, tożsamość, torba, `Ingest`, `GossipSession`, wszystkie łącza (`Nearby`, `Node`, `Sms`, `Beacon`, `Lora`), tryby pracy, wtyczka `Mesh` | `app/android/` |
| **Os. 3: UI i sztab** | ekrany telefonu (React), dashboard, logika stanu (`incidents`, wiarygodność, `points`, `forecast`, `merge`, treść `snapshot`) | `app/src/`, `dashboard/`, `core/src/state/` |

- Model danych (MODEL_DANYCH.md, `core/src/events.ts`): osoba odpowiedzialna za model danych; zmiany tylko po uzgodnieniu.
- **Os. 2 ma najwięcej nowego** (Kotlin, Android). Pomaga AI; dodatkowo Os. 1 po E1 przejmuje `NodeLink` albo `SmsLink`, jeśli Os. 2 nie nadąża.
- Interfejs wtyczki (`Mesh` w TS, pkt 6) ustalają Os. 2 i Os. 3 na początku E1 i od tej chwili zmieniają go tylko razem.

## 5. Testy

| Test | Jak | Kryterium |
|---|---|---|
| Jednostkowe TS | Vitest w `core/`, `server/` | zielone przed każdym PR |
| Jednostkowe Kotlin | JUnit: `Codec`, `Ingest`, `Bag`, `GossipSession` (sesje w pamięci) | zielone przed każdym PR |
| Wektory testowe | te same pliki w obu językach | identyczne wyniki |
| Symulator | `tools/sim`, 30 i 100 telefonów | czas rozchodzenia, brak duplikatów, liczba ramek |
| **T-ROOM** | 6 telefonów w jednym pokoju, czuwanie, ekrany zgaszone; świadek wchodzi ze zgłoszeniem | ostatni telefon ma zgłoszenie w ≤ 60 s |
| **T-CHAIN** | 4 telefony w łańcuchu (osobne pomieszczenia / piętra), każdy widzi tylko sąsiadów | zgłoszenie z A dociera do D; `NODE_ACK` z D wraca do A |
| **T-ACK** | po potwierdzeniu żaden telefon nie przyjmuje ponownie dostarczonego zdarzenia przez 48 h | torby puste, nagrobki działają |
| **T-FORGE** | telefon testowy wysyła zmienione zdarzenie, fałszywy `NODE_ACK` i fałszywy `ASSIGN` | wszystkie odrzucone na każdym telefonie i na węźle, widoczne w licznikach |
| **T-REACT** | łańcuch A → B → C → D → węzeł; „Wyślij pomoc” na dashboardzie | „Ekipa w drodze” na A w ≤ 60 s od kliknięcia, przy zgaszonych ekranach |
| **T-BATT** | 8 h czuwania | zużycie w akceptowalnym zakresie (cel do ustalenia po S-3) |
| **T-SMS**, **T-LORA**, **T-BEACON** | według N-19, N-20, N-22 | kryteria z historyjek |
| Próba demo | cały scenariusz ze stoperem | 3 udane z rzędu |

## 6. Interfejs wtyczki `Mesh` (TS ↔ Kotlin)

```ts
interface MeshPlugin {
  start(): Promise<void>;                                   // uruchamia MeshService (zgody muszą być dane)
  identity(): Promise<{ publicKey: string }>;
  publish(o: { type: string; data: object }): Promise<{ id: string }>;   // podpis i zapis po stronie Kotlina
  cancel(o: { id: string }): Promise<{ ok: boolean }>;     // tylko w ciągu 5 s
  bag(): Promise<{ items: { raw: string; hops: number; via: string; own: boolean; deliveredAt?: number }[] }>; // raw w base64
  snapshots(): Promise<{ items: string[] }>;                // podpisane migawki w base64
  status(): Promise<MeshStatus>;
  setRole(o: { role: 'resident' | 'operator' | 'team' | 'staff' | 'sms_gateway' }): Promise<void>;
  addListener(e: 'bag' | 'status' | 'nearbySos', cb: (x: any) => void): Promise<PluginListenerHandle>;
}

type MeshStatus = {
  mode: 'active' | 'standby' | 'saver' | 'beacon';
  peersNearby: number;
  carrying: number; carryingSos: number;
  node: { reachable: boolean; lastAckAt?: number };
  links: { name: string; state: 'off' | 'idle' | 'working' | 'error'; detail?: string }[];
  counters: { received: number; sent: number; rejected: number };
};
```

## 7. Ryzyka

| Ryzyko | Skutek | Co robimy |
|---|---|---|
| Za mało telefonów z Androidem | nie da się pokazać ani przetestować meshu | zebrać telefony w E0; minimum 2 Androidy do demo (SCENARIUSZE.md, pkt 3), 4+ tylko do T-CHAIN i T-ROOM; z 1 Androidem plan awaryjny z pkt 0.5 |
| Samsung / Android usypia usługę w tle | telefon w kieszeni przestaje przekazywać | foreground service, wyjątek z optymalizacji, „nigdy nieusypiane”; test przy zgaszonym ekranie w definicji „gotowe” |
| Nearby wolno łączy się w tłumie | rozchodzenie > 60 s | dobór trybów (S-2, symulator), krótkie sesje, skrót torby |
| Telefony bez Coded PHY / ogłoszeń rozszerzonych | latarnia ma krótki zasięg albo nie działa | zapas 31 B + Nearby; na slajdzie uczciwie |
| Interfejs AIDL Meshtastic się zmienia | LoRa nie działa | droga B (własny BLE) |
| Brak modułów LoRa | brak sceny „pustkowie” na żywo | slajd + SMS; moduły zamówić w E0 |
| Kotlin nowy dla zespołu | wolniejsza praca Os. 2 | AI + jasne interfejsy + testy JUnit na atrapach |
| Rozjazd Kotlin ↔ TS w formacie | zdarzenia odrzucane | „podpisujemy bajty” (nie ma kanonizacji) + wektory testowe |
| Bateria | użytkownicy wyłączą aplikację | tryby pracy, pomiary S-3 i T-BATT |

## 8. Git
Zasady z [CLAUDE.md](../CLAUDE.md): gałąź na zadanie (`os<N>-<opis>`, dokumenty `docs/<opis>`), małe PR-y, autor scala sam, PR zmieniający `core/` albo format (`MODEL_DANYCH.md`, `testvectors/`) wymaga „OK” drugiej osoby. Przed scaleniem: `npm test` i `./gradlew test assembleDebug`. Commity po polsku w trybie rozkazującym.
