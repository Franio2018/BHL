# Wymagania ISKRY według przypadków użycia z wersji 1

> Lista wymagań ułożona według przypadków użycia UC-01…UC-55 z wersji 1 (`docs/USE_CASES.md` w tagu `v1-pwa`) i przypisana do komponentów obecnej architektury ([ARCHITEKTURA.md](ARCHITEKTURA.md)). Wymagania, które w wersji 1 nie miały swojego UC (mesh, praca w tle, latarnia, LoRa), są w sekcji J.
>
> **Ten plik niczego nie rozstrzyga.** Źródła prawdy: [MODEL_DANYCH.md](MODEL_DANYCH.md) → [PROTOKOL_MESH.md](PROTOKOL_MESH.md) → [DECYZJE.md](DECYZJE.md) → reszta. Poziom **DEMO** i **DEMO-R** wynika wprost z [PRZYPADKI_UZYCIA.md](PRZYPADKI_UZYCIA.md) i [PLAN.md](PLAN.md), pkt 0. Podział na **MVP / P1 / P2** to **propozycja do zatwierdzenia przez zespół**, oparta na etapach E1–E6 z PLAN.md.
>
> Uwaga: numery UC-xx w tym pliku to numery z wersji 1. Przypadki hackathonowe z PRZYPADKI_UZYCIA.md mają zapis bez zera (UC-1…UC-12) i są podane w kolumnie „Źródło” jako **H-UC-n**.

## Jak czytać kolumnę „Gotowe, gdy…”

- Kryterium to sprawdzalny warunek: test (Vitest, JUnit, wektor testowy), pomiar ze stoperem albo test na telefonach z [PLAN.md](PLAN.md), pkt 5 (T-ROOM, T-CHAIN, T-ACK, T-FORGE, T-REACT, T-BATT).
- Liczby pochodzą z dokumentów podanych w kolumnie „Źródło”. Liczby z [PROTOKOL_MESH.md](PROTOKOL_MESH.md), pkt 5, i [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md) to wartości startowe, do korekty po spike'ach S-2, S-3, S-6, S-7.
- **„do ustalenia”** oznacza, że dokumenty nie podają liczby. Nie wymyślamy jej tutaj: ustala ją właściciel zakresu po pomiarze i dopisuje do dokumentu źródłowego.
- Testy radiowe (mesh, latarnia, LoRa) przechodzą tylko na prawdziwych telefonach (S24 + A3). W **DEMO** ekran jest włączony (`keepAwake`), od **MVP** zgaszony.
- Pozycje **P2** nie mają kryterium: to notatki na slajd.

## 0. Poziomy

| Poziom | Znaczenie | Architektura | Etapy |
|---|---|---|---|
| **DEMO** | Musi działać na scenie 6.12 (kroki 0–4 demo). Odpowiada **MUSI** z PRZYPADKI_UZYCIA.md. | **Wersja minimalna** (PLAN.md, pkt 0.2): logika w TS w WebView, torba w Dexie, cienka wtyczka `Nearby` w Kotlinie, aplikacja na ekranie (`keepAwake`), adres węzła na sztywno. | część E1–E3 |
| **DEMO-R** | Rezerwa hackathonu: po zielonym przejściu demo i nagraniu wideo zapasowego. Odpowiada **POWINNO** i **REZERWA**. | jw. | część E2–E3 |
| **MVP** | Domyka proces od zgłoszenia do reakcji w **docelowej** architekturze: działa w kieszeni, przy zgaszonym ekranie, bez ręcznej konfiguracji. | **Pełna architektura**: `MeshService` w Kotlinie (Identity, Codec, Ingest, Bag w Room, Scheduler, `NearbyLink`, `NodeLink`), wtyczka `Mesh`, mDNS, podpisana migawka. | E1–E3 w całości |
| **P1** | Daleki zasięg i rozszerzenia, które mają już typ zdarzenia w MODEL_DANYCH.md. | `SmsLink`, `LoraLink`, `BeaconLink`, bramki przy węźle | E4, E5, większość E6 |
| **P2** | Wizja wdrożenia: na slajd. Wymaga nowego typu zdarzenia (zmiana kontraktu), decyzji w otwartym pytaniu albo wykracza poza E6. | — | reszta E6 i dalej |
| **✖** | Usunięte w obecnym projekcie. | — | — |

Składnia identyfikatora: **W-05.2** = drugie wymaganie przypadku UC-05. Wymagania z sekcji J mają przedrostek **W-Jn**.

**⚑ przy poziomie** = propozycja zmiany zakresu hackathonu względem [PRZYPADKI_UZYCIA.md](PRZYPADKI_UZYCIA.md), wynikająca z porównania z treścią zadania ([Zadanie-SW.pdf](Zadanie-SW.pdf)). Do decyzji zespołu; uzasadnienie w sekcji N. Do czasu decyzji obowiązuje PRZYPADKI_UZYCIA.md.

---

## A. Uruchomienie i tożsamość

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-01** | **Instalacja i praca offline** (v1: MVP, PWA + service worker) → aplikacja natywna (APK) | | | | |
| W-01.1 | APK instaluje się na S24 i Galaxy A3 (`minSdk 24`). | DEMO | `app/android` | `npx cap run android` instaluje i uruchamia aplikację na obu telefonach; na A3 UI renderuje się w jego WebView. | P22, PLAN 0.1, 0.4 |
| W-01.2 | Aplikacja działa bez żadnej sieci; UI ładuje się z zasobów APK. | DEMO | Capacitor, `app/src` | Tryb samolotowy + ręcznie włączony BT i Wi-Fi: zimny start aplikacji pokazuje ekran główny, a SOS i „Zgłaszam” zapisują zdarzenia. | CLAUDE.md, H-UC-1 |
| W-01.3 | Ekran zgód na starcie: BT / urządzenia w pobliżu i lokalizacja. | DEMO | `app/src`, wtyczka `Nearby` | Na świeżej instalacji po przejściu ekranu zgód Nearby startuje bez błędu uprawnień na S24 (Android 14+) i A3 (Android 7.0). | PLAN 0.4, PROTOKOL_MESH 10 |
| W-01.4 | Pełny kreator zgód z jednym zdaniem „po co”: powiadomienia, wyłączenie optymalizacji baterii, opcjonalnie SMS; instrukcja dla Samsunga. | MVP | `app/src`, `MeshService` | Każda zgoda z listy w PROTOKOL_MESH.md, pkt 10, ma ekran ze zdaniem „po co”; odmowa opcjonalnej zgody (SMS) nie blokuje dalszych kroków; po kreatorze ISKRA jest wyłączona z optymalizacji baterii. | FUNKCJE 1, PROTOKOL_MESH 10 |
| W-01.5 | Pierwsza migawka wbudowana w APK. | MVP | `seed/`, `core/state/snapshot` | Świeża instalacja w trybie samolotowym, bez kontaktu z węzłem: mapa pokazuje wszystkie punkty z `seed.json`. | FUNKCJE 1 (Mapa), LOGIKA |
| W-01.6 | Przekazanie aplikacji telefon → telefon (Quick Share) i strona z APK na węźle. | P1 | `server/` | Telefon bez ISKRY w sieci węzła pobiera APK ze strony węzła i instaluje ją bez internetu. | E6 |
| **UC-02** | **Tożsamość urządzenia** (v1: MVP) | | | | |
| W-02.1 | Klucz Ed25519 powstaje przy pierwszym uruchomieniu, bez rejestracji. | DEMO | `core/crypto` (TS, `@noble/ed25519` v3) | Klucz publiczny jest taki sam przed i po zabiciu aplikacji; zdarzenia sprzed i po restarcie mają tego samego autora. | H-UC-1 |
| W-02.2 | Klucz w `MeshService` (BouncyCastle), prywatny zaszyfrowany kluczem AES z Android Keystore. | MVP | `mesh/Identity.kt` | Klucz przetrwa restart aplikacji i telefonu; odinstalowanie go usuwa; `Mesh.identity()` zwraca klucz publiczny (hex); w bazie nie ma klucza prywatnego jawnym tekstem. | N-02 |
| **UC-55** | **Zaufany klucz sztabu** (v1: P1) → lista zaufanych węzłów | | | | |
| W-55.1 | `NODE_ACK`, `ASSIGN`, `CLOSE {resolved}` i migawki przyjmowane tylko od zaufanych węzłów. | DEMO | `core/` Ingest (TS) | Test Vitest: `NODE_ACK` i `ASSIGN` podpisane kluczem spoza listy są odrzucone, torba się nie zmienia; to samo od klucza z listy jest przyjęte. | H-UC-7, MODEL_DANYCH 4 |
| W-55.2 | Lista zaufanych węzłów wkompilowana (`seed/nodes.json`). | DEMO | `seed/` | Klucz publiczny węzła demo jest w buildzie aplikacji; klucz prywatny leży tylko w `server/data/` (poza repo). | **O-5 (otwarte)** |
| W-55.3 | Zaufanie sprawdzane w `Ingest` przed limitami autora; zaufane węzły bez limitów. | MVP | `mesh/Ingest.kt` | Wektor `ack.json` przechodzi w TS i Kotlinie; JUnit: 100 `ASSIGN` od zaufanego węzła w 1 h są przyjęte, 61. zdarzenie od zwykłego autora odrzucone. | P16, LOGIKA 8 |
| W-55.4 | Poświadczanie nowych węzłów przez klucz sztabu (`NODE_CERT`). | P1 | `core/`, `server/` | Węzeł spoza listy, z ważnym `NODE_CERT`, wystawia `NODE_ACK` przyjmowany przez telefon; po `until` ten sam `NODE_ACK` jest odrzucany. | E6, O-5 |
| **UC-03** | **Nadanie roli** (v1: P1) | | | | |
| W-03.1 | Rola (mieszkaniec / operator punktu) wybierana przełącznikiem w ⚙. | DEMO-R | `app/src` | Przełączenie na „operator” pokazuje widok operatora; wybór przetrwa restart aplikacji (`@capacitor/preferences`). | FUNKCJE 4, H-UC-10 |
| W-03.2 | Role „ekipa” i „bramka SMS” w tym samym przełączniku. | P1 | `app/src` | Każda rola otwiera swój widok i przetrwa restart. | FUNKCJE 4 |
| W-03.3 | Tokeny ról podpisane kluczem sztabu. | P2 | — | — | brak typu w MODEL_DANYCH |
| **UC-04** | **Lokalny profil ICE** (v1: P2) | | | | |
| W-04.1 | Grupa krwi, leki, kontakt alarmowy; tylko przez mesh i węzeł, nie przez LoRa/SMS (limit 220 B). | P2 | — | — | brak typu w MODEL_DANYCH |

## B. Zgłaszanie

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-05** | **Wyślij SOS** (v1: DEMO) | | | | |
| W-05.1 | SOS przytrzymaniem 🆘 przez 2 s, z pierścieniem postępu i wibracją. | DEMO | `app/src` | Puszczenie przed 2 s nie tworzy zdarzenia (torba bez zmian); po 2 s telefon wibruje i powstaje `SOS`. | H-UC-2, N-04 |
| W-05.2 | „Cofnij (5)”: przez 5 s nic nie wychodzi z telefonu (`holdUntil`). | DEMO | torba (Dexie → MVP: `Bag`) | Cofnięcie w ciągu 5 s usuwa SOS z torby; połączony sąsiad niczego nie dostaje (test na dwóch telefonach i test sesji w pamięci). | H-UC-2, B4 |
| W-05.3 | Zapis w torbie przed pokazaniem sukcesu. | DEMO | torba | Zabicie aplikacji zaraz po ekranie sukcesu: po restarcie SOS jest w torbie. | CLAUDE.md |
| W-05.4 | SOS bez fixu GPS wychodzi z `noLocation`. | DEMO | `core/events` | Lokalizacja wyłączona w systemie: SOS powstaje w ≤ 2 s od przytrzymania (bez czekania na GPS) i ma `noLocation: true`. | H-UC-2 |
| W-05.5 | `SOS` mieści się w jednym pakiecie LoRa / 2 SMS-ach. | DEMO | `core/codec` | Test rozmiaru: `SOS` z pełną pozycją, baterią i `ch` ma `Wire` ≤ 220 B. | N-01, MODEL_DANYCH 1 |
| W-05.6 | Ekran czekania: „Szukam telefonów obok…”. | DEMO | `app/src` | Po 5 s od SOS ekran czekania pokazuje liczbę połączonych telefonów; zmienia się, gdy drugi telefon się połączy. | H-UC-2 |
| W-05.7 | Ekran czekania ze stanem każdego kanału (telefony obok, węzeł, LoRa, SMS, latarnia). | MVP | `app/src` + zdarzenia wtyczki `Mesh` | Każdy kanał ma jeden ze stanów (nieaktywny / próbuje / wysłano / potwierdzone); stan zmienia się w ≤ 2 s od zdarzenia wtyczki. | FUNKCJE 1, DALEKI_ZASIEG 0 |
| W-05.8 | Po lepszym fixie telefon dosyła `LOCATION_UPDATE {ref, pos}`. | MVP | `MeshService` | SOS wysłany bez fixu; po włączeniu lokalizacji powstaje `LOCATION_UPDATE` z `ref` = id SOS; na dashboardzie pozycja SOS zmienia się na nowszą. | N-04, MODEL_DANYCH 3 |
| W-05.9 | Pozycja do podyktowania dyspozytorowi 112. | MVP | `app/src` | Ekran SOS pokazuje współrzędne (5 miejsc po przecinku), dokładność w m i wiek fixu, tekstem ≥ 16 px (cyfry większe); bez fixu: „brak pozycji”. | FUNKCJE 1, DALEKI_ZASIEG 5 |
| W-05.10 | Pytanie „Czy jesteś w tym miejscu?” (`LOCATION_CONFIRM` z v1). | P2 | — | — | brak typu w MODEL_DANYCH |
| **UC-06** | **Zgłoś zagrożenie** (v1: DEMO) | | | | |
| W-06.1 | „Zgłaszam” → 6 kafelków (`fire`, `flood`, `collapse`, `gas`, `roadblock`, `accident`), zapis po dotknięciu kafelka. | DEMO | `app/src` | Zgłoszenie offline w ≤ 3 dotknięciach od ekranu głównego; każdy kafelek daje `HAZARD` z właściwym kodem. | H-UC-1, N-05 |
| W-06.2 | „🩹 Są ranni” tworzy `SURVEY {ref, injured: true}` i podnosi priorytet. | DEMO | `app/src`, `core/prioritize` | Test `prioritize`: `HAZARD` z `SURVEY.injured` ma klasę 1, bez niego klasę 3; na dashboardzie incydent jest „medyczny”. | H-UC-1, LOGIKA 1 |
| W-06.3 | „Cofnij (5)” jak przy SOS. | DEMO | torba | Jak W-05.2, dla `HAZARD`. | FUNKCJE 1 |
| W-06.4 | Format zgłoszenia. | DEMO | `core/codec`, `core/crypto` | Test Vitest: `id` = SHA-256 bajtów `body`, podpis Ed25519 weryfikuje się, `Wire` ≤ 220 B dla każdej kategorii z pełną pozycją. | H-UC-1, N-01 |
| W-06.5 | Zgłoszenie przetrwa restart aplikacji. | DEMO | torba | Zabicie i ponowne uruchomienie: zgłoszenie dalej w torbie i na liście „Moje”. | H-UC-1 |
| W-06.6 | Lista „Moje” ze statusem: „czeka” → „✓ dotarło do sztabu”. | DEMO | `app/src` | Po `NODE_ACK` status zgłoszenia zmienia się na „✓ dotarło do sztabu” w ≤ 2 s od odpowiedzi węzła. | H-UC-5 |
| W-06.7 | Status pośredni „przekazano N telefonom”. | MVP | `Bag`, `app/src` | Po przekazaniu zgłoszenia dwóm różnym telefonom status pokazuje „przekazano 2 telefonom”. | FUNKCJE 1 |
| **UC-07** | **Potwierdź lub zaprzecz** (v1: MVP) | | | | |
| W-07.1 | Drugie zgłoszenie tej samej kategorii w pobliżu jest pokazane jako potwierdzenie. | DEMO | `app/src`, `core/state/incidents` | B ma w torbie zgłoszenie A; B zgłasza tę samą kategorię ≤ 200 m dalej w oknie kategorii: ekran „To zdarzenie już zgłoszono (2 osoby). Twoje zgłoszenie je potwierdza.” | H-UC-4, INTERFEJS 4 |
| W-07.2 | „Już nieaktualne” (`DENY {ref}`) przy cudzym zgłoszeniu widocznym na telefonie. | DEMO-R ⚑ | `app/src`, `core/state` | Test: incydent z 1 zgłoszeniem + 1 `DENY` od innego autora ma wynik 0 („fałszywy alarm”); na telefonach: A zgłasza, B dotyka „Już nieaktualne”, po dotarciu B do węzła dashboard pokazuje incydent jako ⚠️ fałszywy alarm. Otwarte (do zgłoszenia, nie rozstrzygamy tu): czy `DENY` od autora zgłoszenia się liczy. LOGIKA.md, pkt 4, tego nie wyklucza; do zamknięcia własnego zgłoszenia służy `CLOSE`. | E6, LOGIKA 4, sekcja N |
| W-07.3 | „Też to widzę” (`CONFIRM {ref}`). | P1 | `app/src`, `core/state` | Test: incydent z 1 zgłoszeniem + 1 `CONFIRM` z ≤ 300 m ma wynik 2,5 („zweryfikowane”). | E6, LOGIKA 4 |
| **UC-08** | **Zgłoś potrzebę** (v1: P1) | | | | |
| W-08.1 | Woda, leki, prąd do sprzętu medycznego. | P2 | — | — | brak typu w MODEL_DANYCH |
| **UC-09** | **Zaoferuj pomoc lub zasób** (v1: P1) | | | | |
| W-09.1 | „Mam agregat / miejsce dla 4 osób / auto terenowe”. | P2 | — | — | brak typu w MODEL_DANYCH |
| **UC-10** | **Zamknij własne zgłoszenie** (v1: MVP) | | | | |
| W-10.1 | „Jestem bezpieczny” → `CLOSE {ref, reason: safe}`; pomyłka → `mistake`. | MVP | `app/src`, `core/state` | Po dotarciu `CLOSE` do węzła SOS znika z panelu „pilne”; test: `CLOSE` od innego autora niż autor `ref` (i nie od węzła) niczego nie zamyka. | MODEL_DANYCH 3, P19, LOGIKA 3 |
| **UC-11** | **Zgłoszenie bez GPS** (v1: P1) | | | | |
| W-11.1 | Wskazanie miejsca na mapie offline. | P1 | `app/src` | Zgłoszenie z `noLocation` można uzupełnić dotknięciem mapy; powstaje `LOCATION_UPDATE` z pozycją z mapy. Wymaga W-12.6. | E6 |
| W-11.2 | Pozycja z bliskości: zob. W-J4.4. | P1 | — | zob. W-J4.4 | E5 |
| **UC-49** | **Ankieta SOS** (v1: MVP) | | | | |
| W-49.1 | Po SOS 3 pytania (co się stało, ile osób, czy ktoś ranny), jako osobne `SURVEY`. | MVP | `app/src` | SOS jest w torbie przed pokazaniem ankiety; pominięcie wszystkich pytań nie tworzy `SURVEY`; każda odpowiedź tworzy `SURVEY` z `ref` = id SOS, widoczne przy SOS na dashboardzie. | N-04, INTERFEJS 3 |
| **UC-50** | **Bateria w zgłoszeniu** (v1: MVP) | | | | |
| W-50.1 | Pole `battery` w `SOS` i `HAZARD`. | MVP | `MeshService` / wtyczka | `battery` w zdarzeniu różni się od wskazania systemu o ≤ 1 pkt proc.; dashboard pokazuje „bateria N%” przy SOS. | MODEL_DANYCH 3 |
| **—** | **Zdjęcie do zgłoszenia** (v1: P2) | | | | |
| W-ZD.1 | Bez zmian na P2: limit 1 KB na zdarzenie i 220 B na LoRa/SMS. | P2 | — | — | MODEL_DANYCH 1 |

## C. Informacje dla mieszkańca

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-12** | **Mapa zasobów** (v1: DEMO) | | | | |
| W-12.1 | Punkty z danych startowych (`POINT`) na telefonie i dashboardzie. | DEMO-R | `seed/`, `core/state/points`, `app/src` | Wszystkie punkty z `seed.json` widać na telefonie offline i na dashboardzie, z nazwą, typem i stanem zapasów. | H-UC-10 |
| W-12.2 | Zgłoszenie z innego telefonu ma znaczek „📡 z sieci telefonów, N przeskoków”. | DEMO | `app/src` | Zgłoszenie z A widoczne na B ma „📡 … 1 przeskok”; własne zgłoszenia B nie mają znaczka. | H-UC-3 |
| W-12.3 | Mapa liczona z `merge(migawki, torba)`. | MVP | `core/state/merge` | Test: migawka + zdarzenie z torby, którego migawka nie obejmuje → oba na mapie; w pokoju bez węzła zgłoszenie świadka widać na wszystkich telefonach. | N-18, LOGIKA 7 |
| W-12.4 | Filtry typów punktów, kolor prognozy, wiek danych. | MVP | `app/src` | Wyłączenie typu ukrywa jego punkty od razu, wybór przetrwa restart; kolor punktu = kolor z `forecast()`; przy punkcie wiek danych („sprzed 7 h”). | FUNKCJE 1, INTERFEJS 5 |
| W-12.5 | Incydenty z oznaczeniem wiarygodności, niepewna pozycja jako okrąg. | MVP | `app/src`, `core/state/radius` | Etykieta ✅ / ❔ / ⚠️ zgodna z `incidents()`; promień okręgu = `radius(pos, teraz)` (rośnie 1,4 m/s); pozycja starsza niż 15 min ma etykietę „ostatnio widziany”. | FUNKCJE 1, LOGIKA 2 |
| W-12.6 | Kafelki mapy offline dla dzielnicy (PMTiles). | P1 | `app/` | Tryb samolotowy: mapa dzielnicy demo renderuje się w zoomie 12–17 bez szarych pól. Zasięg obszaru: do ustalenia. | E6 |
| **UC-13** | **Nawigacja do punktu** (v1: P1) | | | | |
| W-13.1 | Trasa omijająca blokady i zalane ulice. | P2 | — | — | — |
| **UC-14** | **Komunikat sztabu** (v1: P1) | | | | |
| W-14.1 | Komunikat podpisany przez zaufany węzeł, rozchodzący się plotką jak `ASSIGN`. | P2 | — | — | brak typu w MODEL_DANYCH |
| **UC-15** | **Status zgłoszenia** (v1: MVP) → **rdzeń demo** | | | | |
| W-15.1 | Telefon, który dotarł do węzła, pokazuje „✓ dotarło do sztabu”. | DEMO | `app/src` | zob. W-06.6; dla SOS ekran czekania pokazuje „✓ Sztab otrzymał twoje SOS (gg:mm)”. | H-UC-5, INTERFEJS 3 |
| W-15.2 | Telefon autora (`ref` albo `also` w `ASSIGN`) pokazuje „🚑 Ekipa w drodze: <ekipa> (<godzina>)” z wibracją. | DEMO | `app/src` | Telefon w sieci węzła: od kliknięcia „Wyślij pomoc” do zielonego ekranu ≤ 10 s. | H-UC-7, N-23 |
| W-15.3 | `NODE_ACK` i `ASSIGN` wracają przez mesh do telefonu, który nie był przy węźle. | DEMO-R | sesja plotki | A nie był przy węźle; B wraca do A: na A „✓ Sztab otrzymał” i „🚑 Ekipa w drodze” w ≤ 20 s od połączenia A z B. | H-UC-8, N-10 |
| W-15.4 | „Ekipa w drodze” przy zgaszonym ekranie, z powiadomieniem. | MVP | `MeshService` | T-REACT: łańcuch A → B → C → D → węzeł, ekrany zgaszone; powiadomienie na A w ≤ 60 s od kliknięcia. | N-23, PLAN 5 |
| W-15.5 | Status „zamknięte” po `CLOSE {resolved}` od węzła. | MVP | `core/state` | Po „Zamknij” na dashboardzie telefon autora pokazuje „zamknięte” przy najbliższym kontakcie z węzłem albo migawce przez mesh. | LOGIKA 3a |
| W-15.6 | Statusy ekipy z `TASK_STATUS`. | P1 | `core/state` | Zmiana statusu przez ekipę („w drodze”, „zamknięte”) jest widoczna u zgłaszającego po synchronizacji. | E6 |
| **UC-16** | **Check-in rodzinny** (v1: P1) | | | | |
| W-16.1 | „Jestem bezpieczny” z numerem telefonu jako kluczem. | P2 | — | — | brak typu; prywatność (O-3) |
| **UC-51** | **Świeżość punktów** (v1: MVP) | | | | |
| W-51.1 | Wiek danych punktu i ostrzeżenie po 6 h. | MVP | `app/src`, `core/state/points` | Test: `updatedAt` starszy niż 6 h → punkt ma „dane mogą być nieaktualne”; nowy `STOCK_DELTA` usuwa ostrzeżenie. | LOGIKA 5 |
| **UC-54** | **Pasywna mapa zasięgu** (v1: P2) | | | | |
| W-54.1 | Bez zmian. | P2 | — | — | — |

## D. Synchronizacja i transport

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-17** | **Sync z węzłem** (v1: DEMO, WebSocket przez HTTPS) → `POST /api/sync` po HTTP | | | | |
| W-17.1 | Telefon sam wysyła torbę na `http://<IP>:5080/api/sync` (CBOR). Adres na sztywno. | DEMO | `fetch` z TS | Bez kliknięcia: torba jest na węźle w ≤ 10 s od połączenia z siecią demo; w sieci węzła telefon ponawia sync co 10 s. | H-UC-5, DALEKI_ZASIEG 1 |
| W-17.2 | Węzeł weryfikuje i zapisuje w SQLite. | DEMO | `server/` | Test: to samo zdarzenie wysłane dwa razy jest w bazie raz; restart węzła nie gubi zdarzeń. | H-UC-5, N-06 |
| W-17.3 | Odpowiedź: `NODE_ACK` podpisany kluczem węzła + pole `out` z `ASSIGN`. | DEMO | `server/` | `NODE_ACK` weryfikuje się kluczem z `seed/nodes.json`; `out` zawiera `ASSIGN` z ostatnich 24 h; `node.key` nie jest w repo. | H-UC-5, H-UC-7 |
| W-17.4 | Potwierdzenia się nie mnożą. | MVP | `server/`, `Bag` | Test: drugi sync z już potwierdzonym `id` zwraca **ten sam** `NODE_ACK`; telefon nie wysyła `NODE_ACK` ani `ASSIGN` do węzła. | P16, DALEKI_ZASIEG 1 |
| W-17.5 | Węzeł znajdowany sam: mDNS, adres z ustawień, QR na plakacie, adres internetowy. | MVP | `mesh/link/NodeLink.kt`, `server/mdns` | Telefon bez wpisanego adresu wchodzi do sieci demo i w ≤ 10 s oddaje torbę bez kliknięcia (mDNS `_iskra._tcp`). | N-13 |
| W-17.6 | Podpisana migawka `resident` i `staff`. | MVP | `core/state/snapshot`, `server/` | Migawka ≤ 24 KB, podpis weryfikuje się kluczem węzła; `resident` nie zawiera kluczy autorów SOS. | N-14, LOGIKA 7 |
| **UC-18** | **Sync P2P przez animowany QR** (v1: DEMO) | | | | |
| W-18.1 | **Usunięte** (A8). Zastąpione przez mesh Nearby (W-J1.x) i latarnię BLE (W-J4.x). QR zostaje tylko na plakacie z adresem węzła. | ✖ | — | — | DECYZJE 2 |
| **UC-19** | **Sync przez SMS** (v1: P2) | | | | |
| W-19.1 | SOS w 1–2 SMS-ach (`ISK1 ` + base64url(`Wire`) + tekst dla człowieka) przez `SmsManager`. | P1 | `mesh/link/SmsLink.kt` | Telefon bez meshu i bez Wi-Fi, z zasięgiem: SOS na dashboardzie w ≤ 2 min, z kanałem „SMS”; ponowienie co 10 min, najwyżej 6 razy. | N-19, DALEKI_ZASIEG 0, 4 |
| W-19.2 | Bramka SMS (rola aplikacji) przekazuje SOS do węzła. | P1 | `app/`, `server/` | SMS `ISK1` złożony z 2 części trafia do węzła z `via: sms`; uszkodzony SMS jest odrzucony z powodem w `rejects`. | FUNKCJE 4–5, DALEKI_ZASIEG 4 |
| W-19.3 | Potwierdzenie i `ASSIGN` wracają SMS-em. | P1 | bramka SMS | Telefon poszkodowanego dostaje SMS z `NODE_ACK` i pokazuje „✓ Sztab otrzymał”; po „Wyślij pomoc” dostaje SMS z `ASSIGN`. | N-19, **O-6 (otwarte)** |
| **UC-20** | **Tryb kuriera** (v1: P1) → **wbudowany w protokół** | | | | |
| W-20.1 | B niesie cudze zdarzenia z A do węzła bez ponownego kodowania. | DEMO | torba, sesja plotki | Test Vitest na dwóch torbach w pamięci: B liczy to samo `id` co A, bajty `raw` są identyczne; na telefonach: zgłoszenie A trafia na węzeł przez B, a A nigdy nie łączył się z węzłem. | H-UC-3 |
| W-20.2 | Po `NODE_ACK` telefon przestaje nieść potwierdzone cudze zdarzenia; nagrobek 48 h. | DEMO-R | torba | Po `NODE_ACK` licznik „niosę” na B spada; T-ACK: przez 48 h żaden telefon nie przyjmuje ponownie dostarczonego zdarzenia. | H-UC-8, N-10, PLAN 5 |
| W-20.3 | Limity torby: 500 zdarzeń, 1 MB; SOS i własne nie wypadają; cudze mają TTL. | MVP | `mesh/Bag.kt` (Room) | JUnit: przy 501. zdarzeniu wypada cudze o najniższym priorytecie i najstarsze, nigdy SOS ani własne; cudze `HAZARD` znika po 24 h. | N-03, MODEL_DANYCH 6 |
| **UC-21** | **Kolejka priorytetów** (v1: DEMO) | | | | |
| W-21.1 | Kolejność w `have` i `events`: klasa 0 (SOS, `SURVEY.injured`, `NODE_ACK`, `ASSIGN`) → 1 → 2 → 3 → 4, w klasie starsze najpierw. | DEMO | `core/prioritize` | Wektor `prioritize.json` przechodzi; pierwsze zdarzenie w `events` po połączeniu to SOS. | H-UC-2, LOGIKA 1 |
| **UC-22** | **Scalanie bez konfliktów** (v1: DEMO) | | | | |
| W-22.1 | Zbiór zdarzeń po `id`. | DEMO | torba | Test: to samo zdarzenie otrzymane dwa razy (od dwóch sąsiadów) jest w torbie raz, z mniejszą liczbą przeskoków. | H-UC-3, PROTOKOL_MESH 7 |
| W-22.2 | Wynik stanu nie zależy od kolejności napływu. | DEMO | `core/state` | Test z losowaniem: 100 permutacji tych samych zdarzeń daje identyczny wynik `incidents()`, `points()`, `assignments()`. | H-UC-4, LOGIKA |
| W-22.3 | Zapasy jako `STOCK_DELTA` (PN-Counter), pokazane jako osobny krok demo. | DEMO-R ⚑ | `core/state/points` | 100 l wody, −10 i −5 na dwóch telefonach offline → 85 l na dashboardzie i w migawce po dotarciu obu zmian; krok jest w scenariuszu demo i w próbie ze stoperem. | H-UC-10, N-16, sekcja N |
| **UC-23** | **Sync węzeł ↔ węzeł** (v1: P1) | | | | |
| W-23.1 | Ten sam program węzła synchronizuje się z innym węzłem. | P2 | `server/` | — | E6, O-7 |
| **UC-24** | **Wygasanie danych** (v1: P2) | | | | |
| W-24.1 | Na telefonie: TTL i nagrobki. | MVP | `Bag` | zob. W-20.2, W-20.3; nagrobki: limit 20 000, usuwane po 48 h. | MODEL_DANYCH 6 |
| W-24.2 | Na węźle: kompaktowanie dziennika. | P2 | `server/` | — | — |
| **UC-25** | **Wskaźnik stanu sieci** (v1: MVP) | | | | |
| W-25.1 | Pasek: „N telefonów obok · niosę N (k SOS) · sztab: X temu”. | DEMO-R | `app/src` | Liczby na pasku zgadzają się ze stanem wtyczki i torby; zmieniają się w ≤ 2 s od połączenia, rozłączenia i `NODE_ACK`. | H-UC-9, INTERFEJS 6 |
| W-25.2 | Ekran diagnostyczny: stan łączy, liczniki odebranych, wysłanych, odrzuconych. | MVP | `app/src`, `MeshService` | Po T-FORGE licznik „odrzucone” rośnie o liczbę wysłanych fałszywek. | N-11, PLAN 5 |

## E. Weryfikacja zgłoszeń

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-26** | **Deduplikacja** (v1: DEMO) | | | | |
| W-26.1 | Ta sama kategoria, ≤ 200 m, w oknie kategorii (30 min: `fire`, `gas`, `accident`; 6 h: reszta) = jeden incydent; każde SOS osobno. | DEMO | `core/state/incidents` | Testy: dwa „Wypadek” 50 m od siebie → 1 incydent; „Pożar” w tym samym miejscu → osobny; „Wypadek” 31 min później → osobny; „Zalanie” 5 h później → ten sam; dwa SOS obok siebie → 2 pozycje. | H-UC-4, N-15, LOGIKA 3 |
| W-26.2 | Promień do łączenia na chwilę zgłoszenia (`rZ`); bez łączenia zgłoszeń z `noLocation` i `rZ` > 200 m. | DEMO | `core/state/radius` | Test: wynik `incidents()` jest identyczny przy liczeniu teraz i za 2 h; zgłoszenie z `rZ` = 250 m tworzy osobny incydent. | P17, LOGIKA 2–3 |
| **UC-27** | **Wiarygodność** (v1: DEMO) | | | | |
| W-27.1 | +1 za każdego niezależnego autora; przeskoki nie podnoszą wyniku. | DEMO | `core/state` | Test: 1 zgłoszenie → „niepewne”; 2 autorów → „zweryfikowany (2 niezależne zgłoszenia)”; ten sam autor 2 razy → „niepewne”; zgłoszenie po 10 przeskokach → wynik bez zmian. | H-UC-4, LOGIKA 4 |
| W-27.2 | −1 za każde unikalne `DENY` w wyniku. | DEMO-R ⚑ | `core/state` | zob. W-07.2. | LOGIKA 4, sekcja N |
| W-27.3 | +1 za `CONFIRM` (+0,5, gdy potwierdzający ≤ 300 m). | P1 | `core/state` | zob. W-07.3. | E6, LOGIKA 4 |
| **UC-28** | **Ręczna weryfikacja** (v1: P1) | | | | |
| W-28.1 | Koordynator oznacza zgłoszenie jako potwierdzone lub fałszywe. Dziś jest tylko „Zamknij” (W-37.6). | P2 | — | — | brak typu w MODEL_DANYCH |
| **UC-29** | **Reputacja i spam** (v1: P2) | | | | |
| W-29.1 | Limity na autora: ≤ 60 zdarzeń na godzinę, w tym ≤ 5 SOS. | MVP | `Ingest` | JUnit: 61. zdarzenie i 6. SOS od tego samego cudzego autora w oknie 1 h są odrzucone; własne zdarzenia bez limitu. | N-03, PROTOKOL_MESH 7 |
| W-29.2 | Reputacja urządzeń z historią fałszywek. | P2 | — | — | — |
| **UC-30** | **Weryfikacja podpisów** (v1: MVP) | | | | |
| W-30.1 | Zmienione zdarzenia odrzucane i zapisywane w rejestrze fałszywek. | DEMO | `core/` Ingest, `server/` | Zmiana jednego bajtu w `Wire` → odrzucenie z powodem „zły podpis”, wiersz w tabeli `rejects`; dashboard pokazuje licznik odrzuconych. | H-UC-5, N-01 |
| W-30.2 | Odrzucenie zdarzeń z `ts` ponad 5 min w przyszłości i większych niż 1024 B. | MVP | `Ingest` | Wektor `verify.json`: każdy przypadek daje oczekiwany powód odrzucenia. | LOGIKA 8, PROTOKOL_MESH 7 |
| W-30.3 | Wspólne wektory testowe TS ↔ Kotlin. | MVP | `testvectors/`, JUnit | `codec.json`, `verify.json`, `prioritize.json`, `ack.json` dają identyczne wyniki w Vitest i JUnit. | LOGIKA 8, CLAUDE.md |
| W-30.4 | Fałszywki odrzucane na każdym telefonie. | MVP | `Ingest` | T-FORGE: zmienione zdarzenie, fałszywy `NODE_ACK` i fałszywy `ASSIGN` odrzucone na każdym telefonie i na węźle, widoczne w licznikach. | PLAN 5 |

## F. Punkt lub schron

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-31** | **Rejestracja punktu** (v1: MVP, dane startowe) | | | | |
| W-31.1 | Punkty (`POINT`) i ekipy (`TEAM`) z `seed.json`, podpisane kluczem „seed”. | DEMO | `seed/` | Skrypt podpisujący tworzy zdarzenia, które przechodzą `verify`; ekipy są na liście „Wyślij pomoc”; `POINT` i `TEAM` nie trafiają do torby telefonu. | H-UC-7, MODEL_DANYCH 6 |
| W-31.2 | Formularz rejestracji punktu przez operatora. | P2 | — | — | brak w docs |
| **UC-32** | **Zapasy i liczba osób** (v1: DEMO) | | | | |
| W-32.1 | Widok operatora: wybór punktu, zapasy −10 / −1 / +1 / +10, liczba osób → `STOCK_DELTA`. | DEMO-R | `app/src` | Zmiana zapasu w ≤ 3 dotknięciach od widoku operatora; zmiana offline pojawia się na dashboardzie po dotarciu telefonu do węzła (zob. W-22.3). | H-UC-10, N-16 |
| W-32.2 | Status punktu (otwarty / pełny / zamknięty) → `POINT_STATUS`. | MVP | `app/src` | Test: dwa `POINT_STATUS` z różnych telefonów → wygrywa nowszy `ts`, remis rozstrzyga większy `author`. | LOGIKA 5 |
| **UC-33** | **Prognoza przetrwania** (v1: DEMO) | | | | |
| W-33.1 | Woda 3 l/os./dobę, żywność 1 racja/os./dobę, paliwo 2 l/h przy agregacie; prognoza = minimum; < 12 h czerwony, < 24 h żółty; licznik przetrwania na dashboardzie i u operatora. | DEMO-R ⚑ | `core/state/forecast` | Testy: zmiana liczby osób zmienia prognozę wody i żywności, nie paliwa; punkt bez agregatu nie ma prognozy paliwa; kolor zgodny z progami; u operatora prognoza zmienia się od razu po zmianie zapasu; na dashboardzie licznik godzin przy każdym punkcie. Na hackathon wystarczy dashboard; paliwo agregatu pokazane jako „⚡ prąd z agregatu: N h”. | N-16, LOGIKA 6, sekcja N |
| **UC-34** | **„Co jeśli”** (v1: P2) | | | | |
| W-34.1 | Bez zmian. | P2 | — | — | — |
| **UC-35** | **Rejestr osób w schronie** (v1: P2) | | | | |
| W-35.1 | Bez zmian (dziś liczba osób przez `STOCK_DELTA`, bez listy imiennej). | P2 | — | — | — |
| **UC-36** | **Zamówienie dostawy** (v1: P1) | | | | |
| W-36.1 | Zapotrzebowanie punktu do sztabu. | P2 | — | — | brak typu w MODEL_DANYCH |

## G. Sztab kryzysowy

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-37** | **Obraz sytuacji** (v1: DEMO) | | | | |
| W-37.1 | Incydenty na mapie dashboardu na żywo (WebSocket `/ws`, migawka `staff`). | DEMO | `dashboard/`, `server/ws` | Incydent pojawia się na mapie w ≤ 2 s od zapisu w węźle, bez przeładowania strony. | H-UC-6, N-17 |
| W-37.2 | Przy incydencie: typ, liczba zgłoszeń, wiarygodność z powodem, kanał i przeskoki. | DEMO | `dashboard/` | Dla zgłoszenia, które przyszło przez B: widać „medyczny” (jeśli są ranni), „2 zgłoszenia”, „zweryfikowany (2 niezależne zgłoszenia)”, „przyszło przez mesh, 1 przeskok”. | H-UC-6 |
| W-37.3 | Panel „pilne” w kolejności priorytetu, SOS wyróżniony. | DEMO | `dashboard/` | SOS jest na górze panelu; pozycje z przydziałem schodzą pod pozycje bez przydziału w tej samej klasie. | H-UC-6, LOGIKA 3a |
| W-37.4 | SOS z baterią i wiekiem pozycji; niepewna pozycja jako okrąg. | MVP | `dashboard/` | Przy SOS „bateria N%”, wiek fixu; promień okręgu = `radius(pos, teraz)`. | FUNKCJE 6, LOGIKA 2 |
| W-37.5 | Lista punktów od najbardziej zagrożonych; kolor prognozy na mapie. (Sam licznik przetrwania: W-33.1.) | MVP | `dashboard/` | Lista punktów posortowana rosnąco po prognozie w godzinach; kolor znacznika na mapie zgodny z `forecast()`. | FUNKCJE 6 |
| W-37.6 | „Zamknij” przy incydencie → `CLOSE {resolved}` podpisany przez węzeł. | MVP | `dashboard/`, `server/` | Po kliknięciu incydent znika z aktywnych w ≤ 2 s; `CLOSE` jest podpisany kluczem węzła. | P19, LOGIKA 3 |
| W-37.7 | Stan kanałów: bramka LoRa, bramka SMS, odrzucone fałszywki. | P1 | `dashboard/` | Pasek pokazuje „bramka LoRa: OK, ostatni pakiet N min temu”, „bramka SMS: OK”, „odrzucone fałszywki: N”; po odłączeniu bramki stan zmienia się na błąd. Czas do wykrycia awarii: do ustalenia. | FUNKCJE 6, INTERFEJS 9 |
| W-37.8 | Symulator rozchodzenia na dashboardzie. | DEMO-R | `tools/sim/`, `dashboard/` | 30 wirtualnych telefonów z tym samym kodem sesji z `core/`: brak duplikatów, wykres czasu rozchodzenia gotowy na slajd. | H-UC-11, N-12, PLAN 5 |
| **UC-38** | **Triage i przydział** (v1: MVP) → **przeniesione do DEMO** (P15) | | | | |
| W-38.1 | „Wyślij pomoc” przy SOS i incydencie: wybór ekipy (`TEAM`) i jedno kliknięcie. | DEMO | `dashboard/` | Od wyboru pozycji do wysłania przydziału: wybór ekipy + 1 kliknięcie. | H-UC-7, N-23 |
| W-38.2 | Węzeł tworzy `ASSIGN {ref, team, also}` swoim kluczem i oddaje w polu `out`. | DEMO | `server/` | `ASSIGN` jest w dzienniku węzła i w `out` najbliższej odpowiedzi `/api/sync`; test rozmiaru: z 2 id w `also` `Wire` ≤ 220 B. | H-UC-7, N-23 |
| W-38.3 | Pozycja na liście „pilne” dostaje „🚑 <ekipa> · <godzina>”. | DEMO | `dashboard/` | Oznaczenie pojawia się w ≤ 2 s od kliknięcia. | ARCHITEKTURA 5 |
| W-38.4 | Dla SOS z LoRa / SMS bramka odsyła `ASSIGN` tym samym kanałem. | P1 | bramki | SOS, który przyszedł przez LoRa (SMS), dostaje `ASSIGN` przez LoRa (SMS); telefon pokazuje „🚑 Ekipa w drodze”. | DALEKI_ZASIEG 3–4 |
| **UC-39** | **Komunikat do strefy** (v1: P1) | | | | |
| W-39.1 | Zob. W-14.1. | P2 | — | — | brak typu |
| **UC-40** | **Strefy i zamknięte drogi** (v1: P1) | | | | |
| W-40.1 | Bez zmian. | P2 | — | — | — |
| **UC-41** | **Planowanie dostaw** (v1: P2) | | | | |
| W-41.1 | Ranking punktów według prognozy jest w W-37.5 (MVP); planowanie tras dostaw zostaje w P2. | P2 | — | — | — |
| **UC-42** | **Zarządzanie uprawnieniami** (v1: P1) | | | | |
| W-42.1 | Zob. W-55.4 (`NODE_CERT`). Odwoływanie poświadczeń. | P1 | — | zob. W-55.4; odwołanie: do ustalenia (MODEL_DANYCH nie opisuje odwołania `NODE_CERT`). | E6 |
| **UC-43** | **Raport sytuacji** (v1: P2) | | | | |
| W-43.1 | Bez zmian. | P2 | — | — | — |
| **UC-52** | **Widok publiczny i sztabowy** (v1: P1) | | | | |
| W-52.1 | Migawka `resident` bez danych wrażliwych, `staff` ze szczegółami. | MVP | `core/state/snapshot` | Test: `resident` nie zawiera kluczy autorów ani dokładnych pozycji cudzych SOS; `staff` zawiera pełną listę SOS. | N-14, LOGIKA 7 |
| W-52.2 | Cudze SOS w pobliżu: „W pobliżu ktoś wzywa pomocy (~150 m na północ)”, bez danych osoby. | P1 | `app/src` | Telefon z cudzym SOS w torbie pokazuje powiadomienie o wysokim priorytecie, z dźwiękiem jeden raz, z odległością i kierunkiem, bez klucza autora. | INTERFEJS 8, LOGIKA 7, **O-4 (otwarte)** |
| W-52.3 | Dokładna pozycja SOS szyfrowana kluczem sztabu (X25519). | P2 | `core/`, `MeshService` | — | **O-3 (otwarte)** |

## H. Ekipa terenowa

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-44** | **Lista zadań offline** (v1: MVP) | | | | |
| W-44.1 | Rola „ekipa”: lista przydzielonych `ASSIGN`, działa offline. | P1 | `app/src` | Telefon ekipy w trybie samolotowym pokazuje wszystkie `ASSIGN` dla swojej ekipy z ostatniej synchronizacji (węzeł albo mesh). | E6, P15 |
| **UC-45** | **Raport i zamknięcie** (v1: MVP) | | | | |
| W-45.1 | Ekipa zmienia status: `TASK_STATUS {ref, accepted / en_route / done}`. | P1 | `app/src`, `core/state` | Zmiana offline trafia do sztabu przy najbliższym kontakcie z węzłem; `done` daje na dashboardzie możliwość zamknięcia (W-37.6). | E6, LOGIKA 3 |

## I. Odporność urządzenia

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **UC-46** | **Oszczędzanie baterii** (v1: P1) → **tryby pracy** | | | | |
| W-46.1 | Scheduler: aktywny / czuwanie / oszczędny / latarnia według PROTOKOL_MESH.md, pkt 5. | MVP | `mesh/Scheduler.kt` | JUnit na atrapie zegara i baterii: nowe zgłoszenie → aktywny na 10 min; potem czuwanie (szukanie 10 s co 60 s); bateria < 15% bez własnego SOS → oszczędny; powiadomienie stałe pokazuje tryb. | N-09, PROTOKOL_MESH 5 |
| W-46.2 | Zużycie baterii w czuwaniu. | MVP | `Scheduler` | T-BATT: 8 h czuwania, zużycie w limicie. **Limit: do ustalenia** po spike'u S-3. | PLAN 5 |
| W-46.3 | Pomiar zużycia baterii w trybie demo („stale ogłaszaj”, `keepAwake`) na S24 i A3. | DEMO-R ⚑ | — | Przy próbach demo zapisany % baterii na starcie i końcu oraz czas próby; wynik (% / h) na slajdzie obok projektu trybów pracy. | sekcja N |
| **UC-47** | **Wiele języków** (v1: P2) | | | | |
| W-47.1 | Bez zmian. | P2 | — | — | — |
| **UC-48** | **Backup węzła** (v1: P2) | | | | |
| W-48.1 | Bez zmian (dziennik SQLite + klucz węzła poza repo). | P2 | — | — | — |
| **UC-53** | **LoRa** (v1: usunięty) → **przywrócony** | | | | |
| W-53.1 | Zob. W-J5.x. | P1 | — | zob. W-J5.x | A16 → E4 |

---

## J. Wymagania bez odpowiednika w wersji 1

| ID | Wymaganie | Poziom | Komponent | Gotowe, gdy… | Źródło |
|---|---|---|---|---|---|
| **J1** | **Mesh telefon ↔ telefon** (następca UC-18) | | | | |
| W-J1.1 | Telefony same się znajdują i łączą przez Nearby Connections (`P2P_CLUSTER`), z auto-akceptacją. | DEMO | wtyczka `Nearby` (Kotlin, ze spike'a S-1) | Dwa telefony w trybie samolotowym + BT + Wi-Fi łączą się bez żadnego dotknięcia. | H-UC-3, P4 |
| W-J1.2 | Sesja plotki `hello` → `have` → `want` → `events`; plotka gorliwa. | DEMO | sesja plotki w TS (MVP: `GossipSession.kt`) | Test na 2, 3 i 10 sesjach w pamięci: po wymianie wszyscy mają sumę zdarzeń, nikt nie ma duplikatów; nowe zdarzenie idzie do już połączonego sąsiada bez nowej sesji. | H-UC-3, N-07 |
| W-J1.3 | Czas przekazania. | DEMO | jw. | Telefony obok siebie, połączone: zgłoszenie z A jest na B w ≤ 20 s od zapisu; telefony, które dopiero się zobaczyły, wymieniają braki w ≤ 60 s. | H-UC-3 |
| W-J1.4 | Ponowne łączenie po oddaleniu. | DEMO | wtyczka `Nearby` | Oddalenie do rozłączenia i powrót: telefony łączą się same, bez Stop/Start; ≤ 60 s od powrotu (szukanie od nowa po rozłączeniu i co 15 s bez nikogo w zasięgu). | H-UC-3, #28 |
| W-J1.5 | Kto inicjuje; odporność na kolizje. | DEMO | wtyczka `Nearby` | Inicjuje strona o mniejszej nazwie, druga dołącza po 8 s; błąd „już połączono” nie przerywa pracy; 10 kolejnych spotkań A–B kończy się połączeniem. | H-UC-3, PLAN 0.4 |
| W-J1.6 | Podpisana migawka przez mesh (`snap`). | DEMO-R | sesja plotki | Telefon, który był przy węźle, przynosi migawkę do A; mapa na A się aktualizuje bez kontaktu A z węzłem. | H-UC-12, N-14 |
| W-J1.7 | `NearbyLink`: limit 4 połączeń, ochłonięcie 60 s, rozłączenie po 15 s ciszy. | MVP | `mesh/link/NearbyLink.kt` | JUnit na atrapie Nearby: piąty telefon czeka; po sesji brak ponownego połączenia przez 60 s, chyba że zmienił się skrót torby; 15 s ciszy → `bye`. Limit połączeń potwierdza spike S-2. | N-08, PROTOKOL_MESH 4 |
| W-J1.8 | Licznik przeskoków; bez rozsyłania po 32 przeskokach. | MVP | `Ingest`, `GossipSession` | JUnit: zdarzenie z `hops` = 32 jest przechowywane i oddawane węzłowi, ale nie ma go w `have` do sąsiadów. | PROTOKOL_MESH 4 |
| W-J1.9 | `endpointInfo`: skrót torby i losowy identyfikator zmieniany co godzinę. | MVP | `NearbyLink` | Telefony z równym skrótem torby się nie łączą; identyfikator sesji jest inny po 1 h; klucz autora nie występuje w ogłoszeniu. | PROTOKOL_MESH 2 |
| W-J1.10 | Pokój i łańcuch przy zgaszonych ekranach. | MVP | całość | T-ROOM: 6 telefonów w czuwaniu, ostatni ma zgłoszenie w ≤ 60 s; T-CHAIN: zgłoszenie z A dociera do D, `NODE_ACK` z D wraca do A; N-08: dwa telefony, ekrany zgaszone, zgłoszenie z A na B w ≤ 20 s. | PLAN 5, N-08, N-10 |
| **J2** | **Praca w tle** | | | | |
| W-J2.1 | Aplikacja na ekranie, ekran nie gaśnie (`keepAwake`). | DEMO | `app/src` | Przez 30 min demo ekran nie gaśnie, a telefon cały czas ogłasza się i szuka. | PLAN 0.2 |
| W-J2.2 | `MeshService` jako foreground service typu `connectedDevice`, start po `BOOT_COMPLETED`. | MVP | `mesh/MeshService.kt` | Po restarcie telefonu, bez otwierania aplikacji, powiadomienie stałe jest widoczne, a telefon odbiera zgłoszenie od sąsiada; T-ROOM i T-REACT przechodzą przy zgaszonych ekranach. | P3, PROTOKOL_MESH 10 |
| W-J2.3 | Wtyczka `Mesh` (TS ↔ Kotlin) zamiast cienkiej wtyczki `Nearby`; UI bez własnej bazy zdarzeń. | MVP | `MeshPlugin.kt`, `app/src` | Wszystkie metody i zdarzenia z PLAN.md, pkt 6, działają; zabicie WebView nie przerywa przekazywania zdarzeń. | PLAN 6, CLAUDE.md |
| **J3** | **Ekran główny i 112** | | | | |
| W-J3.1 | Trzy duże przyciski: 🆘 Potrzebuję pomocy, ⚠️ Zgłaszam, 🗺️ Woda / prąd / schronienie. | DEMO | `app/src` | Każdy przycisk ≥ 48 px, tekst ≥ 16 px; 🆘 zajmuje największy obszar ekranu. | FUNKCJE 1, CLAUDE.md |
| W-J3.2 | Przycisk 📞 112 zawsze na wierzchu. | MVP | `app/src` | Przycisk jest widoczny na każdym ekranie telefonu mieszkańca; dotknięcie otwiera wybieranie 112. | FUNKCJE 1, DALEKI_ZASIEG 5 |
| W-J3.3 | Skrót aplikacji („App Shortcut”) prosto do SOS. | P1 | `app/android` | Przytrzymanie ikony ISKRY daje skrót, który otwiera ekran SOS w 1 dotknięciu. | HISTORIE_RANNY R-02 |
| **J4** | **Latarnia BLE** (E5) | | | | |
| W-J4.1 | Własne niepotwierdzone SOS i nikogo w pobliżu przez 2 min → nadawanie SOS w rozszerzonych ogłoszeniach BLE (Coded PHY, jeśli jest; zapas 31 B). Wymaga API 26. | P1 | `mesh/link/BeaconLink.kt` | Po 2 min bez sąsiadów telefon nadaje Service Data z UUID ISKRY i `Wire` SOS (interwał ~1 s); po `NODE_ACK` przestaje; na A3 (API 24) latarnia jest wyłączona bez błędu. | N-21, DALEKI_ZASIEG 0, 2 |
| W-J4.2 | Odbiór latarni w tle (skan z `PendingIntent`). | P1 | `BeaconLink` | T-BEACON: telefon z zablokowanym ekranem i zabitym procesem ISKRY przechodzi obok latarni i ma SOS w torbie z `via = beacon`. Zasięg wymagany: do ustalenia po S-6. | N-22, PLAN 5 |
| W-J4.3 | `HEARTBEAT` co ~10 min po SOS. | P1 | `MeshService` | Po SOS powstaje `HEARTBEAT` co 10 min (± 1 min); w torbie jest tylko najnowszy od autora. | MODEL_DANYCH 3 |
| W-J4.4 | `PROXIMITY_FIX`: pozycja autora ≈ pozycja odbiorcy ± zasięg (Nearby ~50 m, latarnia ~300 m). | P1 | `Ingest` | Odbiorca latarni zapisuje `PROXIMITY_FIX` z `radius` = 300 m; SOS bez GPS dostaje na dashboardzie okrąg wokół pozycji odbiorcy. | MODEL_DANYCH 3, LOGIKA 2 |
| **J5** | **LoRa** (E4) | | | | |
| W-J5.1 | SOS przez moduł Meshtastic 868 MHz (`EU_868`, port `PRIVATE_APP`), jeden pakiet na zdarzenie; bez zmiany mocy i regionu. | P1 | `mesh/link/LoraLink.kt` | Moduł poszkodowanego w innym budynku niż laptop: SOS na dashboardzie z kanałem „LoRa”; ponowienie co 5 min do potwierdzenia, najwyżej 1 pakiet na 30 s. | N-20, DALEKI_ZASIEG 0, 3 |
| W-J5.2 | Bramka LoRa na USB → `POST /api/ingest` z `via: lora`; `NODE_ACK` (≤ 8 id) i `ASSIGN` wracają przez LoRa. | P1 | `tools/lora-gateway/`, `server/` | Telefon poszkodowanego pokazuje „✓ Sztab otrzymał” po `NODE_ACK` z LoRa; test rozmiaru: `NODE_ACK` z 8 id ma `Wire` ≤ 220 B. | DALEKI_ZASIEG 3, P18 |
| W-J5.3 | Zakup modułów (2× Heltec V3). | P1 | — | Dwa moduły z firmware Meshtastic w regionie `EU_868` sparowane z telefonem i laptopem. | **O-2 (otwarte)** |
| **J6** | **Drabina kanałów** | | | | |
| W-J6.1 | Dopóki SOS nie jest potwierdzone, kanały działają równolegle według harmonogramu z DALEKI_ZASIEG.md, pkt 0. | P1 | `Scheduler` | JUnit na atrapie zegara i łączy: 5 s → mesh, węzeł, LoRa; 2 min bez sąsiadów → latarnia i SMS; SMS co 10 min (≤ 6 razy); bateria < 5% → ostatni SMS i ostatnia wysyłka LoRa, potem tylko latarnia; `NODE_ACK` → wszystko wraca do czuwania. | DALEKI_ZASIEG 0 |
| W-J6.2 | Węzeł w internecie (VPS za HTTPS). | P2 | `server/` | — | **O-7 (otwarte)** |
| W-J6.3 | Modem Iridium. | P2 | — | — | P11 |

## K. Wymagania niefunkcjonalne (wszystkie poziomy)

| ID | Wymaganie | Od poziomu | Gotowe, gdy… | Źródło |
|---|---|---|---|---|
| W-K1 | Każda funkcja telefonu działa offline; zapis do torby przed pokazaniem sukcesu. | DEMO | Próba demo w trybie samolotowym + BT + Wi-Fi (poza telefonem z hotspotem) przechodzi 3 razy z rzędu. | CLAUDE.md, PLAN 5 |
| W-K2 | Zdarzeń nie edytujemy; stan liczą czyste funkcje w `core/`, bez importów z przeglądarki, Node i Capacitora. | DEMO | Testy `core/` uruchamiają się w Vitest bez środowiska przeglądarki; w `core/` nie ma importu `@capacitor/*`, `node:*` ani `window`. | CLAUDE.md |
| W-K3 | Podpisujemy bajty; cudzego zdarzenia nigdy nie kodujemy ponownie. | DEMO | Test: zdarzenie po 3 przeskokach ma bajty `raw` identyczne z oryginałem. | CLAUDE.md, P6 |
| W-K4 | W treści zdarzenia tylko liczby całkowite; typ jako liczba. | DEMO | Walidacja w `core/events` odrzuca `float` w `d`; wektory testowe mają `"t"` jako liczbę. | MODEL_DANYCH, P18 |
| W-K5 | Interfejs: ciemne tło, wysoki kontrast, dotyk ≥ 48 px, tekst ≥ 16 px; kody po angielsku, etykiety po polsku. | DEMO | Przegląd każdego ekranu przed scaleniem; brak elementu dotykowego < 48 px i tekstu < 16 px. | CLAUDE.md |
| W-K6 | Android ≥ 7.0 (API 24) z Usługami Google Play; latarnia od API 26. | DEMO | Aplikacja działa na A3 (API 24) i S24; funkcje wymagające API 26 są na A3 wyłączone bez błędu. | P2, P22 |
| W-K7 | Węzeł po HTTP w sieci lokalnej, port 5080, bez certyfikatów. | DEMO | Telefon z domyślnymi ustawieniami łączy się z `http://<IP>:5080` (`network_security_config` dla sieci prywatnych). | P10, DALEKI_ZASIEG 1 |
| W-K8 | Klucz węzła, keystore APK i `*.pem` poza repo. | DEMO | `git ls-files` nie zawiera `server/data/`, `*.jks`, `*.keystore`, `*.pem` (poza kluczami testowymi i „seed”). | CLAUDE.md |
| W-K9 | Nowa funkcja formatu = nowy wektor testowy. | DEMO | Każdy PR zmieniający `core/codec` lub `core/events` dodaje albo zmienia plik w `testvectors/`; od MVP wektor przechodzi też w JUnit. | CLAUDE.md |
| W-K10 | Logika Androida najpierw z testami JUnit na atrapach. | MVP | `GossipSession`, `Ingest`, `Bag`, `Scheduler` mają testy JUnit bez Nearby i bez telefonu. | CLAUDE.md, PLAN 5 |
| W-K11 | Radio „gotowe” tylko po teście na prawdziwych telefonach. | DEMO | Wymagania J1, J4, J5 odhaczone dopiero po teście na S24 + A3 (DEMO: ekran włączony; od MVP: zgaszony). | CLAUDE.md |

---

## L. Podsumowanie: UC z wersji 1 → poziom teraz

Poziom teraz to najwyższy poziom, na którym UC daje użytkownikowi swój główny efekt.

| UC | Nazwa | v1 | teraz | Co się zmieniło |
|---|---|---|---|---|
| 01 | Instalacja offline | MVP | DEMO | APK zamiast PWA; offline z natury |
| 02 | Tożsamość | MVP | DEMO | w MVP klucz w Keystore |
| 03 | Rola | P1 | DEMO-R | przełącznik w ⚙; tokeny ról P2 |
| 04 | Profil ICE | P2 | P2 | — |
| 05 | SOS | DEMO | DEMO | bez QR; ekran czekania z kanałami w MVP |
| 06 | Zgłoś zagrożenie | DEMO | DEMO | — |
| 07 | Potwierdź / zaprzecz | MVP | DEMO / DEMO-R ⚑ / P1 | potwierdzenie drugim zgłoszeniem w DEMO; `DENY` w DEMO-R ⚑; `CONFIRM` w P1 |
| 08 | Potrzeba | P1 | P2 | brak typu zdarzenia |
| 09 | Oferta pomocy | P1 | P2 | brak typu zdarzenia |
| 10 | Zamknij własne | MVP | MVP | `CLOSE` tylko od autora albo węzła |
| 11 | Bez GPS | P1 | P1 | `PROXIMITY_FIX` z radia zamiast z QR |
| 12 | Mapa zasobów | DEMO | DEMO-R / MVP | kafelki offline dopiero w P1 |
| 13 | Nawigacja | P1 | P2 | wymaga kafelków i grafu dróg |
| 14 | Komunikat sztabu | P1 | P2 | mechanizm zaufania gotowy, brak typu |
| 15 | Status zgłoszenia | MVP | **DEMO** | `NODE_ACK` i `ASSIGN` to rdzeń demo |
| 16 | Check-in rodzinny | P1 | P2 | prywatność |
| 17 | Sync z węzłem | DEMO | DEMO | HTTP + CBOR zamiast `wss://`; mDNS w MVP |
| 18 | Animowany QR | DEMO | ✖ | zastąpiony przez Nearby i latarnię |
| 19 | SMS | P2 | P1 | `SmsManager` + bramka SMS |
| 20 | Kurier | P1 | **DEMO** | wbudowany w protokół (A → B → węzeł) |
| 21 | Kolejka priorytetów | DEMO | DEMO | — |
| 22 | Scalanie | DEMO | DEMO | zapasy (`STOCK_DELTA`) w DEMO-R ⚑ jako osobny krok demo |
| 23 | Węzeł ↔ węzeł | P1 | P2 | E6, O-7 |
| 24 | Wygasanie danych | P2 | MVP | TTL i nagrobki w torbie |
| 25 | Wskaźnik sieci | MVP | DEMO-R | „N telefonów obok · niosę N” |
| 26 | Deduplikacja | DEMO | DEMO | okno czasu zależne od kategorii |
| 27 | Wiarygodność | DEMO | DEMO | przeskoki nie podnoszą wyniku; `DENY` w DEMO-R ⚑ |
| 28 | Ręczna weryfikacja | P1 | P2 | jest tylko „Zamknij” (MVP) |
| 29 | Reputacja | P2 | MVP / P2 | limity autora w MVP |
| 30 | Weryfikacja podpisów | MVP | DEMO | rejestr fałszywek dla jury |
| 31 | Rejestracja punktu | MVP | DEMO | dane startowe z ekipami `TEAM` |
| 32 | Zapasy | DEMO | DEMO-R | — |
| 33 | Prognoza | DEMO | DEMO-R ⚑ | wycięta z wersji minimalnej; propozycja powrotu (sekcja N) |
| 34 | „Co jeśli” | P2 | P2 | — |
| 35 | Rejestr osób | P2 | P2 | — |
| 36 | Zamówienie dostawy | P1 | P2 | brak typu zdarzenia |
| 37 | Obraz sytuacji | DEMO | DEMO | + kanał i przeskoki; symulator w DEMO-R |
| 38 | Przydział | MVP | **DEMO** | `ASSIGN` podpisany przez węzeł (P15) |
| 39 | Komunikat do strefy | P1 | P2 | brak typu zdarzenia |
| 40 | Strefy i drogi | P1 | P2 | — |
| 41 | Planowanie dostaw | P2 | P2 | ranking punktów w MVP |
| 42 | Uprawnienia | P1 | P1 | `NODE_CERT` |
| 43 | Raport | P2 | P2 | — |
| 44 | Lista zadań ekipy | MVP | P1 | E6 |
| 45 | Zamknięcie przez ekipę | MVP | P1 | `TASK_STATUS` w E6; zamyka sztab (MVP) |
| 46 | Oszczędzanie baterii | P1 | MVP | tryby pracy `Scheduler` |
| 47 | Języki | P2 | P2 | — |
| 48 | Backup węzła | P2 | P2 | — |
| 49 | Ankieta SOS | MVP | MVP | — |
| 50 | Bateria | MVP | MVP | natywnie `BatteryManager` |
| 51 | Świeżość punktów | MVP | MVP | — |
| 52 | Widok publiczny / sztabowy | P1 | MVP / P2 | migawki `resident`/`staff` w MVP; szyfrowanie P2 (O-3) |
| 53 | LoRa | ✖ | P1 | Meshtastic `EU_868` |
| 54 | Mapa zasięgu | P2 | P2 | — |
| 55 | Zaufany klucz sztabu | P1 | DEMO | lista zaufanych węzłów; `NODE_CERT` P1 |

## M. Otwarte pytania i brakujące liczby

### Otwarte pytania, od których zależą wymagania

| Pytanie | Wymagania |
|---|---|
| O-2: moduły LoRa | W-J5.x |
| O-3: prywatność pozycji SOS | W-52.3, W-16.1 |
| O-4: cudze SOS w pobliżu na telefonie | W-52.2 |
| O-5: lista zaufanych węzłów czy `NODE_CERT` | W-55.2, W-55.4, W-42.1 |
| O-6: numer bramki SMS | W-19.3 |
| O-7: węzeł w internecie | W-23.1, W-J6.2 |
| Typy spoza MODEL_DANYCH (potrzeba, oferta, komunikat, ręczna weryfikacja, dostawa, ICE) | W-08.1, W-09.1, W-14.1, W-28.1, W-36.1, W-04.1: każdy wymaga zmiany kontraktu danych (uzgodnienie z Os. 1) |

### Kryteria „do ustalenia”

| Wymaganie | Czego brakuje | Kto ustala, skąd |
|---|---|---|
| W-46.2 | dopuszczalne zużycie baterii w 8 h czuwania (T-BATT) | Os. 2, spike S-3 |
| W-J4.2 | wymagany zasięg odbioru latarni | Os. 2, spike S-6 |
| W-J1.7 | stabilny limit połączeń naraz (dziś 4) | Os. 2, spike S-2 |
| W-12.6 | obszar mapy offline (dzielnica demo) | Os. 3 |
| W-37.7 | czas wykrycia awarii bramki | Os. 1 |
| W-42.1 | sposób odwołania `NODE_CERT` | Os. 1 (MODEL_DANYCH.md) |

---

## N. Zgodność z treścią zadania (Zadanie-SW.pdf)

### Co zadanie wymaga i gdzie to jest

| Wymaganie zadania | Wymagania | Poziom |
|---|---|---|
| Offline-first, praca bez chmury | W-01.2, W-K1 | DEMO |
| Kryterium „Związek z tematyką”: **niestabilne łącze** | W-J1.4 (ponowne łączenie po oddaleniu), W-17.1 (ponawianie sync co 10 s), W-20.1 (kurier niesie zgłoszenia do węzła) | DEMO |
| Synchronizacja po odzyskaniu łącza | W-17.1–W-17.3, W-20.1 | DEMO |
| Minimalizacja transferu | W-05.5, W-06.4 (`Wire` ≤ 220 B), W-J1.2 (`have`/`want` z krótkimi id) | DEMO |
| Mechanizmy priorytetyzacji | W-21.1 | DEMO |
| Wyzwanie „Lokalna koordynacja zasobów”: mapa punktów wody, agregatów, leków, schronień | W-31.1 (punkty z `seed.json`), W-12.1 (mapa na telefonie i dashboardzie), W-32.1 (zapasy u operatora) | DEMO / DEMO-R |
| Wyzwanie „Lokalna koordynacja zasobów”: mapą zarządzają **mieszkańcy i służby** | częściowo: W-32.1 (operator punktu zmienia zapasy), W-32.2 (status punktu); mieszkaniec tylko czyta mapę; dodawanie punktów przez mieszkańców i służby: W-31.2 | DEMO-R / MVP / P2 (W-31.2) |
| Weryfikacja zagrożeń: duplikaty, obraz sytuacji dla sztabu | W-26.1, W-27.1, W-37.1–W-37.3 | DEMO |
| Kryterium „Praktyczne zastosowanie”: od zgłoszenia do reakcji | W-38.1–W-38.3, W-15.2 | DEMO |
| Kryterium „Design”: kontrast, hierarchia, mało kliknięć | W-K5, W-J3.1, W-06.1, W-05.1 | DEMO |
| Kryterium „Design”: **intuicyjność obsługi bez instrukcji** | W-J3.1 (trzy przyciski na ekranie głównym), W-06.1 (≤ 3 dotknięcia); brak kryterium sprawdzenia, propozycja w „Do rozważenia” | DEMO |
| Kryterium „Pomysłowość”: oryginalność podejścia do **komunikacji** w kryzysie | W-J1.1–W-J1.5 (mesh telefon ↔ telefon bez internetu), W-20.1 (telefony niosą cudze zgłoszenia do węzła), W-15.3 (potwierdzenie i przydział wracają przez mesh); dalej W-J4.x (latarnia BLE), W-J5.x (LoRa), W-19.x (SMS) | DEMO / DEMO-R / P1 |
| Kryterium „Pomysłowość”: **odsiewanie fałszywych alarmów** | częściowo w DEMO: W-26.1 (duplikaty), W-27.1 (1 zgłoszenie = „niepewne”), W-30.1 (podróbki); pełne: W-07.2, W-27.2 | DEMO / DEMO-R ⚑ (było P1) |
| Kryterium „Pomysłowość”: **symulacja czasu przetrwania zasobów** | W-33.1 | DEMO-R ⚑ (było MVP) |
| Wyzwanie „Optymalizator… obiektu autonomicznego”: **szpital polowy; energia, woda, paliwo** | W-31.1 (punkt „Szpital polowy” w `seed.json`), W-33.1 (paliwo jako „prąd z agregatu”) | DEMO-R ⚑ |
| Kryterium „Kompletność”: **konflikty danych po odzyskaniu sieci** | W-22.3 | DEMO-R ⚑ (jawny krok demo) |
| Kryterium „Kompletność”: **stabilność działającego prototypu** | W-K1 (próba demo 3 razy z rzędu), W-J1.5 (10 spotkań A–B kończy się połączeniem), W-K11 (radio sprawdzone na telefonach) | DEMO |
| Kryterium „Kompletność”: **potencjał realnego wdrożenia** | poziomy MVP i P1 (praca przy zgaszonym ekranie, daleki zasięg, `NODE_CERT`); na slajd | MVP / P1 |
| Kryterium „Związek z tematyką”: oszczędzanie energii | W-46.1, W-46.2 (projekt, MVP); W-46.3 (pomiar w demo); pośrednio W-05.5, W-J1.2 (krótka praca radia), W-K5 (ciemne tło na AMOLED) | MVP / DEMO-R ⚑ (na scenie slajd z liczbą) |
| Kryterium „Praktyczne zastosowanie”: **mieszkańcy** | W-05.1 (SOS), W-06.1 (zgłoszenie zagrożenia), W-15.1–W-15.2 (potwierdzenie i „Ekipa w drodze”), W-12.1 (mapa punktów) | DEMO / DEMO-R |
| Kryterium „Praktyczne zastosowanie”: **sztaby kryzysowe** | W-37.1–W-37.3 (obraz sytuacji, panel „pilne”), W-38.1–W-38.3 (przydział ekipy) | DEMO |
| Kryterium „Praktyczne zastosowanie”: **wolontariusze** | W-20.1 (kurier niesie cudze zgłoszenia), W-03.1 i W-32.1 (operator punktu) | DEMO / DEMO-R |
| Kryterium „Praktyczne zastosowanie”: **szpitale** | W-31.1 (punkt „Szpital polowy”), W-33.1 (prognoza przetrwania punktu), W-06.2 i W-21.1 (ranni i SOS na początku kolejki) | DEMO / DEMO-R ⚑ |
| Kryterium „Pomysłowość”: **ścieżki ewakuacyjne** (przykład z PDF, nie wymóg) | W-13.1, W-40.1 | P2, świadome pominięcie; na slajd: `roadblock` i `flood` to dane wejściowe do tras |
| Dokumentacja z rozwiązaniami i technologiami | ARCHITEKTURA.md, pkt 3 | — |

Poza wymaganiami produktu (z „Dodatkowych informacji” w PDF, do pilnowania przez zespół):

- Cała praca konkursowa musi powstać między 5.12, 12:00 a 6.12, 12:00. Kod i dokumenty z wersji 1 (tag `v1-pwa`) też powstały w tym oknie (pierwszy commit w repozytorium: 5.12, 12:08), więc można z nich korzystać; nie wnosimy kodu napisanego przed 5.12, 12:00.
- Tytuł maila z linkiem do repozytorium: `[BHL][SW][jjBOSS]`.
- Link do repozytorium GitHub mailem do soboty 5.12, 14:00; prezentacja multimedialna mailem do niedzieli 6.12, 11:45; koniec pracy nad projektem 6.12, 12:00.
- Preeliminacje (12:00–13:00) odbywają się **na podstawie prezentacji i kodu**: repozytorium też jest oceniane, nie tylko demo na scenie (czytelny kod, README, przechodzące testy).
- Finał: 5 min prezentacji + 3 min pytań od jury i publiczności.

### Proponowane zmiany zakresu hackathonu (⚑)

Kolejność odpowiada kolejności w rezerwie, czyli po zielonym przejściu kroków 0–4 i nagraniu wideo zapasowego, razem z UC-8…UC-10 z PRZYPADKI_UZYCIA.md.

| # | Zmiana | Dlaczego | Koszt (szacunek z v1) | Kto |
|---|---|---|---|---|
| 1 | **W-22.3 scalanie zapasów:** bez zmiany poziomu, ale jako osobny krok scenariusza demo. | Kryterium „Kompletność” (10%) wymienia „konflikty danych po odzyskaniu sieci”. Suma zbiorów po `id` w DEMO nie pokazuje żadnego konfliktu do rozwiązania; 100 − 10 − 5 = 85 pokazuje. | 0 h kodu ponad H-UC-10; ~1 min na scenie | Os. 3 |
| 2 | **W-33.1 prognoza przetrwania:** MVP → DEMO-R, **tylko na dashboardzie** (licznik godzin przy punkcie), bez ekranu operatora na telefonie. Paliwo pokazane jako „⚡ prąd z agregatu: N h”. Dopisek „bez prognozy” w H-UC-10 do usunięcia. | Kryterium „Pomysłowość” (30%) wymienia „symulację czasu przetrwania zasobów” z nazwy; to jedno z czterech wyzwań zadania, które mówi o zapasach „energii, wody i paliwa”. Czysta funkcja `forecast()` z gotowymi normami w LOGIKA.md, pkt 6. Nowej wartości `Resource` (akumulatory, kWh) nie dodajemy: to zmiana kontraktu. | ~1 h, w slocie UC-10 (03:00–06:00) | Os. 3 |
| 3 | **Punkt „Szpital polowy” w `seed.json`** z `kind: shelter`, `generator: true` i zapasem leków, ustawiony tak, by w prognozie był czerwony. | Zadanie wymienia szpitale trzy razy (wstęp, wyzwanie „Dyspozytornia”: „priorytetyzacja szpitali”, kryterium „Praktyczne zastosowanie”), a czwarte wyzwanie wprost „szpital polowy”. `PointKind` nie ma `hospital`; dodanie go to zmiana kontraktu (Os. 1, wektor testowy), więc na hackathon tylko nazwa punktu. | ~10 min | Os. 1 (seed) |
| 4 | **W-07.2 / W-27.2 `DENY`:** P1 → DEMO-R, ale najpierw **tylko `core/state` z testem Vitest**; przycisk „Już nieaktualne” na telefonie dopiero, gdy zostanie czas. `CONFIRM` zostaje w P1. | Kryterium „Pomysłowość” wymienia „odsiewanie fałszywych alarmów” z nazwy. Część jest już w DEMO (duplikaty, „niepewne” dla jednego zgłoszenia), ale bez `DENY` etykieta `false_alarm` jest nieosiągalna. Typ `DENY` jest w MODEL_DANYCH.md, pkt 3, więc kontrakt się nie zmienia; potrzebny wektor testowy. | ~30 min (`core/state` + test); UI ~1 h | Os. 3 (`core/state`, UI), Os. 1 (wektor) |
| 5 | **W-46.3 pomiar baterii** podczas nocnych prób demo. | Kryterium „Związek z tematyką” (20%) wymienia „oszczędzanie energii”, a W-46.2 ma limit „do ustalenia”. Slajd potrzebuje zmierzonej liczby, nie wymyślonej. | 0 h kodu | wszyscy przy próbach |

Kolejność w tabeli = proponowana kolejność realizacji (od najtańszych). Os. 3 ma w slocie 03:00–06:00 już UC-9 i UC-10, więc punkty 2 i 4 łącznie nie mogą przekroczyć ~1,5 h; jeśli zabraknie czasu, `DENY` zostaje jako test + slajd.

Decyzja należy do zespołu (zakres hackathonu w PRZYPADKI_UZYCIA.md). Po akceptacji: zmienić PRZYPADKI_UZYCIA.md, pkt 0 i 2, oraz SCENARIUSZE.md, pkt 3, a w tym pliku zdjąć znaczniki ⚑.

### Do rozważenia (bez zmiany poziomów)

- **Semantyka `DENY` (do zgłoszenia w PR-ze):** przycisk „Już nieaktualne” prowadzi do etykiety „fałszywy alarm”, a zalanie, które opadło, nie było fałszywe. Sztab dostaje mylący sygnał; możliwe pytanie jury. Rozstrzyga właściciel LOGIKA.md (zmiana etykiety albo tekstu przycisku).
- **Oszczędzanie energii:** poza W-46.3 na slajd: `Wire` ≤ 220 B i wymiana tylko brakujących id skracają pracę radia; ciemny interfejs zmniejsza pobór prądu na ekranach AMOLED (S24, A3).
- **„Intuicyjność bez instrukcji”:** brak kryterium. Propozycja: osoba spoza zespołu bez podpowiedzi wysyła SOS i zgłoszenie (cel: obie czynności bez pytań).
- **5 minut prezentacji finałowej + 3 minuty pytań:** próby ze stoperem są w planie, ale bez limitu. Propozycja: kroki 0–4 demo (+ krok z W-22.3) mieszczą się w ≤ 3 min, reszta na problem i architekturę; na pytania przygotować odpowiedzi m.in. o semantykę `DENY` i zużycie baterii.
- **Wyzwanie „Dyspozytornia floty”** (trasy ekip i dostaw) zostaje w P2 (UC-13, 40, 41). Zadanie pozwala wybrać jedno z wyzwań albo własny problem („Możesz wybrać…”), więc łączenie wyzwań nie łamie zasad; ISKRA trzyma się „Weryfikacji zagrożeń” z elementami pozostałych. To samo dotyczy „dynamicznych ścieżek ewakuacyjnych” z kryterium „Pomysłowość”: w PDF to przykład („np.”), nie wymóg.
