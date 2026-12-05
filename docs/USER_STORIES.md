# Historyjki użytkownika: poziom DEMO

Historyjki realizują 14 przypadków użycia z poziomu **DEMO** z [USE_CASES.md](USE_CASES.md): UC-05, 06, 12, 15, 17, 18, 21, 22, 26, 27, 32, 33, 37, 38 (UC-15 i UC-38 w wersjach okrojonych, B25). Na początku są 4 zadania techniczne (T-xx), bez których żadna historyjka nie zadziała.

> **Po przebudowie B25 (5.12, ~17:00):** nowe T-04, US-21 i US-22; US-06, US-14 i US-20 przeniesione do MVP (zostają niżej jako opis rezerwy); uproszczone US-09, US-10, US-11, US-12. Demo gra 1 telefon (S24) i PWA na drugim laptopie jako „telefon A”.

Format: **Jako** [aktor] **chcę** [co] **aby** [po co]. Pod spodem kryteria akceptacji do odhaczania. `Os.` i `h` są zgodne z budżetem w USE_CASES.md.

## Definicja „gotowe” (dotyczy każdej historyjki)
- Działa na telefonie z Androidem w Chrome, **w trybie samolotowym** (tam, gdzie historyjka dotyczy telefonu). Wyjątek: telefon, który wystawia hotspot (S24), ma tylko wyłączone dane komórkowe, bo tryb samolotowy wyłącza hotspot ([WYKONALNOSC.md](WYKONALNOSC.md), B-1).
- Każde tworzone zdarzenie jest podpisane i zapisane w IndexedDB, zanim UI pokaże sukces.
- Interfejs: ciemny motyw o wysokim kontraście, bez zbędnych animacji (oszczędzanie energii, C6), elementy dotykowe co najmniej 48 px, bez tekstu poniżej 16 px.
- Kod jest w `main`, a historyjka sprawdzona na drugim urządzeniu przez inną osobę z zespołu.
- Test na telefonie robimy na buildzie (`vite build` serwowany przez `server/`), bo w `vite dev` PWA nie działa offline.

---

## Zadania techniczne (fundament)

### T-01 · Wspólny model zdarzeń i magazyn lokalny
`Os. 1` · `2h` · wszystkie UC
Pełna specyfikacja: [MODEL_DANYCH.md](MODEL_DANYCH.md). Tutaj tylko to, co trzeba zakodować.
- [ ] `core/events.ts`: typ `Event {id, v, type, author, ts, data, sig}` według [MODEL_DANYCH.md](MODEL_DANYCH.md), pkt 1, i typy `data` dla każdego typu zdarzenia (pkt 3). `id` = hash treści, więc to samo zdarzenie ma zawsze ten sam `id`.
- [ ] Treść do hasha to `{v, type, author, ts, data}` zserializowane jako **JSON z posortowanymi kluczami**, w podpisanej treści tylko liczby całkowite (pozycja w mikrostopniach). `id` = SHA-256 tej treści (`@noble/hashes`) jako hex, `sig` = podpis Ed25519 nad 32 surowymi bajtami tego hasha. CBOR tylko w paczce QR (US-09).
- [ ] Import odrzuca zdarzenia z nieznanym `v`, z `ts` ponad 5 min w przyszłości i z `data` powyżej ~1 KB (MODEL_DANYCH.md, pkt 1).
- [ ] Typy zdarzeń (B5, po decyzjach B6 i C8):
  - **DEMO:** `POINT`, `SOS`, `HAZARD {category}`, `SURVEY {ref, injured}` (przycisk „Są ranni”), `LOCATION_UPDATE`, `STOCK_DELTA {ref, resource, delta}` (także liczba osób jako `resource: people`), `POINT_STATUS`, `ASSIGN {ref}` bez ekipy (B25).
  - **MVP:** `LOCATION_CONFIRM`, `PROXIMITY_FIX`, `CONFIRM` i `DENY` (UC-07), `SURVEY` (pełna ankieta, UC-49), `CLOSE` (UC-10), `TEAM`, `ASSIGN` z `team` (UC-38), `TASK_STATUS` (UC-44, UC-45, UC-15), `HEARTBEAT` (R-09 w [HISTORIE_RANNY.md](HISTORIE_RANNY.md)).
  - Poziom baterii (UC-50) to pole w `data` zdarzeń `SOS` i `HAZARD`, a nie osobny typ.
- [ ] Funkcje `createEvent(type, data)` (podpis kluczem urządzenia) i `verifyEvent(e)` z 5 warunkami z MODEL_DANYCH.md, sekcja 1 (wersja, `id`, podpis, `ts` ≤ 5 min w przyszłości, `data` ≤ ~1 KB).
- [ ] `core/store.ts`: interfejs `EventStore {put, has, all, remove}` (B22) i `MemoryStore` do testów.
- [ ] `ASSIGN {ref, team?}` jest w typach DEMO (B25), bez `team`.
- [ ] Telefon: `DexieStore` jako skrzynka nadawcza (`outbox`) + tabele `snapshot` i `meta`, subskrypcja zmian (`liveQuery`), żeby UI odświeżał się po każdym imporcie.
- [ ] Węzeł: `SqliteStore` przez `node:sqlite` (zapas: `JsonlStore`).
- [ ] Moduł `core/` wspólny dla PWA i serwera węzła (Node).

### T-02 · HTTPS i WebSocket w sieci bez internetu
`Os. 1` · `2h` · UC-17, UC-18, UC-05 · **punkt kontrolny 18:00** (B25)
- [ ] Laptop łączy się z hotspotem Galaxy S24 (B13), a serwer Node serwuje PWA i `wss://` z certyfikatem `mkcert`.
- [ ] Główny certyfikat `mkcert` zainstalowany na S24 i na drugim laptopie, który gra „telefon A” (B25). Instrukcja krok po kroku w `docs/DEMO_SETUP.md`.
- [ ] Port węzła inny niż 8443 (zajęty przez Dockera). Zapora sprawdzona z S24 przy obecnym profilu sieci (B13).
- [ ] Telefon bez internetu otwiera PWA z laptopa, ma dostęp do kamery i geolokalizacji, a połączenie `wss://` działa.
- [ ] Plan awaryjny przetestowany: flaga `unsafely-treat-insecure-origin-as-secure`.

### T-03 · Dane startowe
`Os. 3` · `1h` · UC-12, UC-26, UC-32, UC-33, UC-37
- [ ] `seed.json`: 8–10 punktów w wybranej dzielnicy (woda, ładowanie, schron, apteka) z zapasami i liczbą osób.
- [ ] Normy zużycia: woda 3 l/os./dobę, żywność 1 racja/os./dobę, paliwo 2 l/h na agregat.
- [ ] Szpital polowy jako drugi odcięty obiekt: `kind: 'shelter'`, `generator: true`, zapas leków (B23).
- [ ] Obrazek dzielnicy (PNG z atrybucją OSM) i jego granice dla `L.imageOverlay` (B25). Jeśli go nie będzie do 20:00, mapa bez podkładu.
- [ ] 2 ekipy terenowe (pod MVP) i stałe pozycje telefonów A, B i C na potrzeby demo (`demoPhones` w `seed.json`, konfiguracja, a nie zdarzenia; B24).
- [ ] Dane wczytywane jako zdarzenia podpisane kluczem „seed” (`seed/seed.key`, hex, B24), żeby przechodziły tę samą ścieżkę co reszta.
- [ ] Jedno zgłoszenie `HAZARD` ze starą pozycją (fix sprzed 14 min), żeby na mapie sztabu było widać okrąg niepewności (C8). Opis w `seed.json` (`staleHazard`), a zdarzenie tworzy `npm run demo:stale` tuż przed pokazem, z `ts` = teraz (B24). Nie trafia do pierwszej migawki, bo przy stałym `ts` okrąg rósłby z każdą godziną od buildu.
- [ ] Z tych samych zdarzeń przy budowaniu PWA liczona jest pierwsza migawka dołączona do aplikacji (B22).

### T-04 · Powłoka aplikacji
`Os. 2` · `1,5h` · B9, B18, B19, A13 (B25)
- [ ] Ekran główny według szkicu z B9: pasek stanu (UC-25), SOS ≥ 1/3 ekranu z podpisem „dla ciebie lub osoby obok” (B18), „Zgłaszam” i „Mapa” po ≥ 25% wysokości, mały pasek `⇄ Przekaż QR · ⇄ Odbierz · ⚙` (B19).
- [ ] Ustawienia (⚙): rola (mieszkaniec, operator punktu, sztab), adres węzła, tryb demo pozycji (wybór telefonu A, B albo C z `demoPhones`, T-03).
- [ ] Rola i ustawienia zapisane w `meta` i zachowane po ponownym uruchomieniu.
- [ ] Ta sama PWA działa w Chrome na laptopie jako „telefon A” (B25).

---

## UC-05 · Wyślij SOS

### US-01 · SOS jednym przytrzymaniem
`Os. 2` · `1,5h`

**Jako** mieszkaniec w niebezpieczeństwie **chcę** wezwać pomoc, przytrzymując jeden duży przycisk, **aby** w stresie nie musieć niczego pisać ani szukać w menu.
- [ ] Przycisk SOS zajmuje co najmniej 1/3 ekranu głównego i jest czerwony.
- [ ] Przytrzymanie pokazuje pierścień postępu. Puszczenie przed upływem 2 s niczego nie wysyła.
- [ ] Po 2 s powstaje zdarzenie `SOS` z pozycją, czasem i podpisem, a telefon wibruje.
- [ ] Ekran potwierdzenia: „SOS zapisane, wyślemy je przy pierwszej okazji” i licznik zdarzeń w kolejce. Dalsze statusy („dotarło do sztabu”, „pomoc w drodze”) pokazuje US-22.
- [ ] Działa w trybie samolotowym (S24: bez danych komórkowych).

### US-02 · Cofnięcie przypadkowego SOS
`Os. 2` · `0,5h`

**Jako** mieszkaniec **chcę** móc cofnąć SOS w ciągu 5 sekund, **aby** przypadkowe wezwanie nie angażowało służb.
- [ ] Po wysłaniu przez 5 s widać duży przycisk „Cofnij” z odliczaniem.
- [ ] Nowe zdarzenie trafia do kolejki synchronizacji (WebSocket i QR) dopiero po 5 s. „Cofnij” usuwa je z bazy lokalnej, więc nigdy nie opuszcza telefonu. Ta sama zasada dotyczy zgłoszenia zagrożenia (US-04).
- [ ] Po 5 s przycisk znika, a zdarzenie można już tylko zamknąć (UC-10, MVP).

### US-03 · SOS bez fixu GPS
`Os. 2` · `1h` (wersja uproszczona, C8)

**Jako** mieszkaniec w budynku bez zasięgu GPS **chcę**, żeby SOS i tak zostało wysłane, **aby** brak satelitów nie opóźniał wezwania pomocy.

**Dlaczego tak:** stara pozycja bez obróbki jest myląca. W 14 minut można przejść ~1,2 km. Bez sieci SOS i tak czeka w kolejce na kuriera albo węzeł, więc pozycja liczy się w chwili wysyłki, a nie w chwili naciśnięcia przycisku.

- [ ] Aplikacja czeka na fix najwyżej 3 s. Potem używa ostatniej znanej pozycji.
- [ ] Każda pozycja ma **promień niepewności**: `r = dokładność GPS + wiek × 1,4 m/s` (tempo marszu). Przykład: pozycja sprzed 14 min ma r ≈ 1,2 km.
- [ ] Pozycja starsza niż 15 min jest oznaczona jako „ostatnio widziany tutaj”, czyli wskazówka do szukania, a nie cel dla ekipy.
- [ ] Po wysłaniu SOS aplikacja dalej szuka fixu (`watchPosition`), dopóki jest otwarta. Każdy dokładniejszy fix tworzy zdarzenie `LOCATION_UPDATE` powiązane z SOS. GPS z fixem sprzed kilku minut jest „ciepły”, więc na zewnątrz nowy fix zwykle przychodzi w ciągu sekund.
- [ ] *(MVP, C8)* Gdy pozycja jest starsza niż 2 min, po SOS pojawia się pytanie **„Czy jesteś w tym miejscu?” [Tak] [Pomiń]**. „Tak” tworzy `LOCATION_CONFIRM` i zeruje wiek pozycji, a promień wraca do dokładności GPS. Pominięcie niczego nie blokuje. Wskazanie miejsca na mapie to UC-11 (P1).
- [ ] Gdy nie ma żadnej znanej pozycji, SOS idzie bez pozycji z flagą `noLocation`.
- [ ] W trybie demo pozycja pochodzi z T-03.

## UC-06 · Zgłoś zagrożenie

### US-04 · Zgłoszenie zagrożenia dwoma dotknięciami
`Os. 2` · `2h` (z przyciskiem „Są ranni”, B6)

**Jako** świadek zdarzenia **chcę** zgłosić zagrożenie dwoma dotknięciami, **aby** szybko przekazać informację i wrócić do własnego bezpieczeństwa.
- [ ] Ekran główny ma przycisk „Zgłaszam”, który otwiera siatkę 2×3 z 6 kategoriami z dużymi ikonami (B3): 🔥 Pożar, 🌊 Zalanie, 🏚️ Zawalenie, ☣️ Wyciek gazu, 🚧 Blokada drogi, 🚗 Wypadek. Kody w danych: `fire`, `flood`, `collapse`, `gas`, `roadblock`, `accident`.
- [ ] Dotknięcie kategorii od razu tworzy zdarzenie `HAZARD {category}` z pozycją (jak w US-03). Nie ma ekranu potwierdzenia.
- [ ] Po zapisie przez 5 s widać duży przycisk „Cofnij” z odliczaniem (jak w US-02). Z siatki kategorii można wrócić bez tworzenia zdarzenia.
- [ ] Na tym samym ekranie jest duży, opcjonalny przycisk **„🩹 Są ranni”** (B6). Dotknięcie tworzy `SURVEY {ref: id zgłoszenia, injured: true}`, a przycisk zmienia się w „✓ Zaznaczono rannych”. Pominięcie niczego nie blokuje.
- [ ] Zgłoszenie pojawia się na mapie telefonu (US-05) od razu, przed synchronizacją.

## UC-12 · Mapa zasobów

### US-05 · Mapa punktów bez internetu
`Os. 2` · `2h` (bez kafelków, B25)

**Jako** mieszkaniec bez internetu **chcę** zobaczyć na mapie najbliższe punkty z wodą, prądem, schronieniem i lekami, **aby** wiedzieć, dokąd iść.
- [ ] Mapa Leaflet z jednym obrazkiem dzielnicy (`L.imageOverlay`, T-03) albo bez podkładu (ciemne tło i siatka), B25. Bez internetu renderuje się tak samo.
- [ ] Punkty pochodzą z migawki: pierwszej, dołączonej do aplikacji (T-03), a potem z ostatniego sync z węzłem (B22). Każdy typ ma własną ikonę i kolor, a na ekranie jest legenda.
- [ ] Dotknięcie punktu pokazuje nazwę, typ, status (otwarty, pełny, zamknięty) i stan zapasów.
- [ ] Widać własną pozycję oraz własne zgłoszenia.

### US-06 · Filtr typów punktów
`Os. 2` · `1h` · **MVP (rezerwa, B25)**

**Jako** mieszkaniec **chcę** jednym dotknięciem pokazać tylko jeden typ punktu, np. wodę, **aby** nie szukać na zatłoczonej mapie.
- [ ] Nad mapą są przełączniki typów (woda, prąd, schron, apteka), wszystkie domyślnie włączone.
- [ ] Przełączenie od razu ukrywa lub pokazuje punkty danego typu.
- [ ] Wybór filtrów jest zapamiętany po ponownym uruchomieniu aplikacji.

## UC-17 · Automatyczny sync z węzłem brzegowym

### US-07 · Telefon sam oddaje dane po dotarciu do schronu
`Os. 1` (węzeł, 1,5h) + `Os. 2` (klient sync na telefonie, 1,5h) · `3h` (podział B25)

**Jako** wolontariusz, który dotarł do schronu, **chcę**, żeby telefon sam przekazał zebrane zgłoszenia po połączeniu z Wi-Fi schronu, **aby** nie musieć nic klikać ani wiedzieć, jak działa sync.
- [ ] Aplikacja próbuje połączyć się z węzłem co 10 s oraz od razu po zdarzeniu `online`. Adres węzła jest zapisany w konfiguracji.
- [ ] Wymiana danych według B22 (MODEL_DANYCH.md, sekcja 7): `hello` → telefon wysyła skrzynkę (`push`) → węzeł odpowiada `ack` (telefon usuwa przyjęte ze skrzynki) albo `reject` → węzeł odsyła migawkę dla roli telefonu.
- [ ] Skrzynka trafia do węzła, a migawka wraca na telefon w < 5 s od połączenia z hotspotem, bez akcji użytkownika.
- [ ] Ponowne połączenie niczego nie duplikuje (`id` jako klucz na węźle), a zerwanie w trakcie nie psuje bazy: niepotwierdzone zdarzenia zostają w skrzynce.
- [ ] Zdarzenia wysyłane są w kolejności z UC-21.
- [ ] *(MVP, C8)* **Pozycja z połączenia:** przy połączeniu węzeł zapisuje zdarzenie `PROXIMITY_FIX` z promieniem 50 m wokół schronu, tylko dla zdarzeń, których autorem jest ten telefon.

### US-08 · Węzeł rozsyła aktualny stan na żywo
`Os. 1` · `2h`

**Jako** koordynator **chcę**, żeby węzeł przyjmował zdarzenia od wielu telefonów naraz i od razu rozsyłał nowy stan (migawkę) do wszystkich podłączonych, **aby** każdy w schronie widział aktualny stan.
- [ ] Do węzła podłączone są S24, „telefon A” (przeglądarka na laptopie) i dashboard. Po zdarzeniu z telefonu A węzeł przelicza migawkę i rozsyła ją (`snapshot`) do B, C i dashboardu w < 2 s (B22: rozsyłamy migawkę, a nie surowe zdarzenia).
- [ ] Węzeł zapisuje zdarzenia w SQLite przez `node:sqlite` (zapas: JSONL), więc restart nie gubi danych.
- [ ] Węzeł weryfikuje podpisy przy imporcie (UC-30).
- [ ] Migawka liczona osobno dla każdego połączenia: widok `resident` dostaje `mine` dla urządzenia z `hello` (B25, MODEL_DANYCH.md, pkt 5). Funkcję `snapshot()` pisze Os. 3, węzeł tylko ją wywołuje.

## UC-18 · Sync P2P przez animowany QR

### US-09 · Nadawanie danych animowanym kodem QR
`Os. 1` · `1,5h` (przejęte od Os. 2, decyzja C1; bez Wake Lock, B25)

**Jako** mieszkaniec z zebranymi zgłoszeniami **chcę** wyświetlić je jako animowany kod QR, **aby** przekazać je osobie obok, gdy nie ma żadnej sieci.

**Na demo nadaje „telefon A”, czyli PWA w Chrome na drugim laptopie**, a odbiera S24 (B25).
- [ ] Przycisk „Przekaż dalej” buduje paczkę: zawartość skrzynki nadawczej (B22) posortowana według UC-21, maks. ~8 KB, serializacja CBOR (bez `id`, `author` i `sig` jako surowe bajty, MODEL_DANYCH.md, pkt 7) i deflate.
- [ ] Paczka jest dzielona na klatki po ≤ 400 B z nagłówkiem `(ID paczki, nr, K, hash paczki)`.
- [ ] Klatki są wyświetlane w pętli z prędkością 5 fps, z korekcją błędów M.
- [ ] Aplikacja podpowiada „podkręć jasność”. Wake Lock w MVP (na laptopie zbędny, B25).
- [ ] Na ekranie widać liczbę zdarzeń i klatek.

### US-10 · Odbiór danych z animowanego kodu QR
`Os. 2` · `2h` (bez `jsQR`, B25)

**Jako** kurier **chcę** zeskanować animowany kod QR i widzieć postęp odbioru, **aby** wiedzieć, kiedy mam już wszystko i mogę iść dalej.
- [ ] Przycisk „Odbierz” otwiera tylną kamerę i skanuje przez `BarcodeDetector` na S24 (sprawdzić `getSupportedFormats()` w T-02). `jsQR` w Web Workerze w MVP (B25).
- [ ] Pasek postępu „X/K klatek” rośnie przy każdej nowej klatce. Duplikaty są ignorowane, a brakujące klatki łapane są w kolejnych obiegach pętli.
- [ ] Po zebraniu K klatek aplikacja sprawdza hash paczki, rozpakowuje ją, przelicza `id`, weryfikuje podpisy i dopisuje zdarzenia do **swojej skrzynki** (`via: 'qr'`), więc od tej chwili niesie je dalej (B22).
- [ ] Na koniec telefon wibruje i pokazuje podsumowanie, np. „Odebrano 20 zdarzeń (3 SOS)”.
- [ ] 20 zdarzeń przechodzi z ekranu laptopa na S24 w < 30 s, także przy ~20% zgubionych klatek. Test: zasłanianie ekranu ręką.
- [ ] *(MVP, C8)* **Pozycja z przekazania:** skanowanie QR wymaga odległości ~1 m. Po odbiorze odbiorca tworzy zdarzenie `PROXIMITY_FIX {subject: klucz nadawcy, pos: pozycja odbiorcy, radius, via: 'qr'}` (MODEL_DANYCH.md, pkt 3) z promieniem 5 m + dokładność GPS odbiorcy. Nadawca w paczce przekazuje swój klucz publiczny. Fix dotyczy tylko zdarzeń, których autorem jest nadawca (C8). To często dokładniejsza pozycja niż stary GPS nadawcy.

### US-11 · Odrzucanie sfałszowanych danych
`Os. 1` · `0,5h`

**Jako** koordynator **chcę**, żeby zdarzenia ze złym podpisem przesłane przez QR zostały odrzucone, **aby** nikt nie mógł podrzucić fałszywych zgłoszeń.
- [ ] Test jednostkowy: zmiana bajtu w treści jednego zdarzenia po podpisaniu powoduje odrzucenie przy imporcie z QR i z WebSocketu (B25: zamiast przełącznika deweloperskiego).
- [ ] Odbiorca pokazuje np. „Odebrano 19, odrzucono 1 (zły podpis)” i loguje odrzucenie, a odrzucone zdarzenie nie trafia do bazy. Przełącznik „uszkodź” na scenie w MVP.

## UC-21 · Kolejka priorytetów

### US-12 · Najpierw to, co ratuje życie
`Os. 1` · `1h` (uproszczone, B25)

**Jako** osoba wzywająca pomocy **chcę**, żeby przy słabym kanale moje SOS szło przed mniej ważnymi danymi, **aby** dotarło nawet wtedy, gdy przejdzie tylko część danych.
- [ ] Funkcja `prioritize(events, budgetBytes?)` sortuje zdarzenia: SOS, potem medyczne (`SURVEY` z `injured: true` i `HAZARD`, do którego się odnosi, zgłoszenie przed ankietą; B6, B24), potem zasoby, potem reszta. W obrębie kategorii starsze idą pierwsze według `(ts, id)`.
- [ ] Z budżetem bajtów funkcja zwraca najdłuższy prefiks, który się mieści.
- [ ] Z budżetu korzysta paczka QR (~8 KB, B16).
- [ ] Jeden test jednostkowy: przy 1 KB wychodzą wszystkie SOS przed czymkolwiek innym.
- [ ] Z funkcji korzystają QR (US-09) i WebSocket (US-07).

## UC-22 · Scalanie bez konfliktów

### US-13 · Zmiany zapasów sumują się zamiast nadpisywać
`Os. 1` · `1,5h`

**Jako** operator punktu **chcę**, żeby zmiany zapasów wprowadzone offline przez dwie osoby zsumowały się po synchronizacji, **aby** żadna zmiana nie zginęła.
- [ ] Zmiana zapasu to zdarzenie `STOCK_DELTA {ref, resource, delta}` (`ref` = ID punktu, czyli `id` zdarzenia `POINT`), a stan to stan początkowy plus suma zmian.
- [ ] Scenariusz: woda 100 l, telefon A offline −10 l, telefon B offline −5 l. Po synchronizacji w dowolnej kolejności oba urządzenia i dashboard pokazują 85 l.
- [ ] Ponowna synchronizacja tych samych zdarzeń nie zmienia wyniku.

### US-14 · Spójny status punktu
`Os. 1` · `0,5h` · **MVP (rezerwa, B25)**. W DEMO `points()` liczy status prostym „ostatni zapis wygrywa”, bez testu konfliktu.

**Jako** mieszkaniec **chcę**, żeby status punktu (otwarty, pełny, zamknięty) po synchronizacji był taki sam na każdym urządzeniu, **aby** nie dostawać sprzecznych informacji.
- [ ] Status to zdarzenie `POINT_STATUS`. Wygrywa najnowsze, a remis rozstrzyga porównanie `(ts, author)`.
- [ ] Test: dwa sprzeczne statusy zapisane offline dają po synchronizacji ten sam wynik na wszystkich urządzeniach.

## UC-26 · Deduplikacja i klastrowanie

### US-15 · Jeden incydent zamiast wielu zgłoszeń
`Os. 3` · `2h`

**Jako** koordynator **chcę** widzieć jeden incydent zamiast pięciu zgłoszeń o tym samym, **aby** nie wysłać dwóch ekip w jedno miejsce.
- [ ] Zgłoszenia przetwarzane są w kolejności `(ts, id)` (MODEL_DANYCH.md, pkt 6). Zgłoszenie dołącza do incydentu tej samej kategorii, jeśli jest ≤ 200 m od jego pierwszego zgłoszenia i mieści się w oknie czasowym od ostatniego: **30 min** dla `fire`, `gas`, `accident`, **6 h** dla `flood`, `collapse`, `roadblock` (C9, B25). W przeciwnym razie tworzy nowy incydent.
- [ ] Do łączenia używamy najlepszej znanej pozycji zgłoszenia (najmniejszy promień spośród zgłoszenia i `LOCATION_UPDATE`; w MVP także `LOCATION_CONFIRM` i `PROXIMITY_FIX`, C8).
- [ ] **Zgłoszenie z promieniem niepewności > 200 m nie jest łączone automatycznie.** Tworzy osobny incydent oznaczony „pozycja niepewna”. Gdy później przyjdzie dokładniejsza pozycja, klastrowanie liczy się od nowa.
- [ ] Incydent pokazuje liczbę zgłoszeń i czas od pierwszego zgłoszenia.
- [ ] Testy:
  - dwa „zalania” 50 m od siebie dają 1 incydent,
  - „pożar” w tym samym miejscu daje osobny incydent,
  - „zalanie” 1 km dalej daje osobny incydent,
  - „zalanie” z pozycją sprzed 14 min (r ≈ 1,2 km) obok innego „zalania” daje osobny incydent z oznaczeniem „pozycja niepewna”,
  - przetasowanie kolejności napływu zdarzeń daje ten sam wynik,
  - dwa „zalania” w tym samym miejscu 2 h od siebie dają 1 incydent, dwa „pożary” 2 h od siebie dają 2 (C9).

## UC-27 · Ocena wiarygodności

### US-16 · Wskaźnik wiarygodności incydentu
`Os. 3` · `1,5h`

**Jako** koordynator **chcę** widzieć, na ile incydent jest wiarygodny i dlaczego, **aby** najpierw reagować na potwierdzone zgłoszenia i nie tracić ludzi na fałszywe alarmy.
- [ ] Punktacja: +1 za każde unikalne urządzenie zgłaszające, +1 za każde unikalne potwierdzenie, +0,5 jeśli potwierdzający był ≤ 300 m od incydentu, −1 za każde zaprzeczenie.
- [ ] Kolory: ≥ 2 zielony (zweryfikowane), 0 < wynik < 2 żółty (niepewne), ≤ 0 szary (prawdopodobny fałszywy alarm).
- [ ] Popup markera incydentu pokazuje jednym zdaniem powód, np. „2 niezależne zgłoszenia, 0 zaprzeczeń” (pełne szczegóły: US-20, MVP).
- [ ] Testy: 1 zgłoszenie daje niepewne, 2 urządzenia dają zweryfikowane, 1 zgłoszenie i 1 zaprzeczenie dają fałszywy alarm.

## UC-32 · Aktualizacja zapasów i liczby osób

### US-17 · Szybka zmiana stanu zapasów
`Os. 3` · `1,5h`

**Jako** operator schronu **chcę** zmienić stan zapasu albo liczbę osób w najwyżej 3 kliknięciach, **aby** dane były aktualne, mimo że mam pełne ręce roboty.
- [ ] Widok operatora jest w PWA, po przełączeniu roli w ustawieniach (T-04). Musi działać na telefonie offline, bo wymaga tego krok 5 demo.
- [ ] Wybór zasobu otwiera przyciski −10, −1, +1, +10 i pole „inna wartość”. Każde dotknięcie zapisuje zdarzenie `STOCK_DELTA`.
- [ ] Liczba osób zmienia się tymi samymi przyciskami.
- [ ] Nowy stan i prognoza (US-18) aktualizują się od razu.

## UC-33 · Prognoza czasu przetrwania

### US-18 · Na ile starczy zasobów
`Os. 3` · `1,5h`

**Jako** operator schronu **chcę** widzieć, na ile godzin wystarczy każdego zasobu, **aby** z wyprzedzeniem prosić o dostawę.
- [ ] Woda i żywność: zapas ÷ (norma na osobę na godzinę × liczba osób). Paliwo: zapas ÷ zużycie agregatu na godzinę, niezależnie od liczby osób.
- [ ] Prognoza punktu to najkrótszy czas spośród zasobów, z nazwą zasobu, który kończy się pierwszy, np. „6h: paliwo”.
- [ ] Poniżej 12 h punkt jest czerwony, poniżej 24 h żółty.
- [ ] Zmiana liczby osób od razu zmienia prognozę wody i żywności, ale nie paliwa.

## UC-37 · Obraz sytuacji

### US-19 · Mapa sytuacji w sztabie
`Os. 3` · `2,5h` (bez kafelków, B25)

**Jako** koordynator **chcę** mieć jedną mapę z incydentami i punktami, **aby** w kilka sekund ocenić sytuację w dzielnicy.
- [ ] Dashboard na laptopie (przeglądarka, bez własnego magazynu: pokazuje migawkę `staff` od węzła, B22). Podkład jak w US-05 (obrazek dzielnicy albo brak, B25).
- [ ] Incydenty mają kolor według US-16. SOS mają osobną, pulsującą ikonę.
- [ ] Incydent z niepewną pozycją jest rysowany jako **półprzezroczysty okrąg** o promieniu niepewności zamiast pinezki. Pozycje starsze niż 15 min mają etykietę „ostatnio widziany”. Okrąg kurczy się, gdy przyjdzie dokładniejsza pozycja.
- [ ] Punkty mają znaczek z prognozą według US-18.
- [ ] Panel boczny: lista incydentów posortowana według priorytetu (SOS najpierw) i wiarygodności, przy każdym ikona ✅ ❔ ⚠️ i jednozdaniowy powód, np. „połączono 2 zgłoszenia w 1” (B7). Incydenty i SOS z `assigned` mają znaczek „🚑 pomoc wysłana” (US-21).
- [ ] Zmiany pojawiają się na żywo (nowa migawka przez WebSocket, US-08), bez przeładowania strony.
- [ ] Ciemny motyw o wysokim kontraście, czytelny z kilku metrów, czyli z projektora na scenie.

### US-20 · Szczegóły incydentu
`Os. 3` · `1h` · **MVP (rezerwa, B25)**. W DEMO zamiast panelu jedno zdanie w popupie markera (US-16).

**Jako** koordynator **chcę** kliknąć incydent i zobaczyć jego szczegóły, **aby** podjąć decyzję bez szukania informacji.
- [ ] Panel szczegółów pokazuje kategorię, czas pierwszego i ostatniego zgłoszenia, liczbę zgłoszeń, rozbicie wiarygodności, wiek pozycji (z `pos.fixTs`) oraz drogę danych z `via` i `receivedAt` w migawce (B24): „na żywo” (`ws`) albo „przez kuriera, X min temu” (`relay`, `qr`).
- [ ] Źródło pozycji (GPS, potwierdzona przez osobę, z przekazania QR, z połączenia ze schronem) dopiero w MVP, razem z `LOCATION_CONFIRM` i `PROXIMITY_FIX` (C8, B24).
- [ ] Miejsce na odpowiedzi z ankiety (UC-49) i poziom baterii (UC-50), które wypełnią się po zrobieniu MVP.


## UC-38 · Przydział pomocy (wersja okrojona, B25)

### US-21 · Sztab wysyła pomoc
`Os. 3` · `1h`

**Jako** koordynator **chcę** jednym kliknięciem oznaczyć, że do SOS albo incydentu jedzie pomoc, **aby** proces kończył się reakcją, a nie samym zgłoszeniem.
- [ ] Przy SOS i incydencie na dashboardzie (popup markera i lista w panelu) jest przycisk **„🚑 Wyślij pomoc”**.
- [ ] Kliknięcie tworzy `ASSIGN {ref}` (`ref` = `id` SOS albo `Incident.id`, B15) podpisany kluczem dashboardu i wysyła go do węzła (`push`). Bez wyboru ekipy (ekipy w MVP, UC-38).
- [ ] Po nowej migawce SOS lub incydent ma `assigned: true` i znaczek „🚑 pomoc wysłana”, a przycisk znika. Drugie kliknięcie nie tworzy duplikatu.
- [ ] Test jednostkowy w `core/`: `ASSIGN` na najstarsze zgłoszenie incydentu ustawia `assigned` całego incydentu; `ASSIGN` na SOS nie zmienia innych SOS (B14).

## UC-15 · Status zgłoszenia (wersja okrojona, B25)

### US-22 · Widzę, że pomoc jedzie
`Os. 2` · `1h`

**Jako** osoba, która wysłała SOS albo zgłoszenie, **chcę** zobaczyć, czy dotarło do sztabu i czy ktoś jedzie, **aby** wiedzieć, czy czekać na miejscu, czy szukać pomocy sama.
- [ ] Ekran główny ma listę „Moje zgłoszenia” (najnowsze na górze, maks. 3) ze statusem:
  - „⏳ czeka w telefonie”: zdarzenie jest w skrzynce (także po przekazaniu QR, bo nadawca niczego nie usuwa, MODEL_DANYCH.md, pkt 7),
  - „✅ dotarło do sztabu”: `id` jest w `mine` ze statusem `received` albo przyszło `ack`,
  - „🚑 pomoc w drodze”: `id` jest w `mine` ze statusem `assigned`.
- [ ] Status pochodzi z migawki `resident` (`mine`, B25), więc działa też dla zgłoszenia dostarczonego przez kuriera: autor zobaczy je przy własnym połączeniu z węzłem.
- [ ] Zmiana na „🚑 pomoc w drodze” wibruje telefonem (jeśli API jest dostępne).
- [ ] Bez połączenia status zostaje taki, jak w ostatniej migawce (offline-first).

---

## Podsumowanie

Po przebudowie B25. Szczegóły i uzasadnienie: [DECYZJE.md](DECYZJE.md), B25.

| Os. | Historyjki i zadania | h |
|---|---|---|
| 1 · dane i węzeł | T-01 (2), T-02 (2), US-07 węzeł (1,5), US-08 (2), US-09 (1,5), US-11 (0,5), US-12 (1), US-13 (1,5), UC-01 praca offline PWA (1,5) | 13,5 |
| 2 · telefon mieszkańca | T-04 (1,5), US-01 (1,5), US-02 (0,5), US-03 (1), US-04 (2), US-05 (2), US-07 klient sync (1,5), US-10 (2), US-22 (1), UC-25 w ekranie głównym (0,5) | 13,5 |
| 3 · sztab i schron | T-03 (1,5), US-15 (2), US-16 (1,5), US-17 (1,5), US-18 (1,5), US-19 (2,5), US-21 (1), `points()` i `snapshot()` w `core/` (1) | 12,5 |
| **Razem** | 4 zadania techniczne + 19 historyjek DEMO (US-06, US-14, US-20 w rezerwie MVP) | **39,5** |

Suma zgadza się z budżetem w USE_CASES.md. Prezentację przygotowujemy wspólnie.

**Nadal bez zapasu:** ~39,5 h kodu i 5 h integracji na ~36 h realnie dostępnych do 09:00 (WYKONALNOSC.md). Kto skończy wcześniej, najpierw pomaga przy integracji. Gdy o 00:30 przepływ zgłoszenie → węzeł → dashboard nie działa, tniemy w kolejności: QR w całości (US-09, US-10; tylko wideo) → US-13 tylko jako test → okrąg niepewności tylko na dashboardzie.

## Kolejność realizacji
1. **Do 18:00:** szkielet repo i `core/events.ts` (osoba 1), test HTTPS, zapory i `BarcodeDetector` na S24 (T-02), `seed.json` (osoba 3). Osoba 2 w tym czasie składa T-04 i ekrany telefonu na danych z T-03.
2. **Do 00:00:** US-01, US-04, US-05, US-07, US-08, US-15, US-19 (podstawowy przepływ: zgłoszenie z telefonu na dashboardzie). **00:30:** decyzja „QR albo wideo”.
3. **Do 04:00:** US-09, US-10, US-21, US-22 i pozostałe, przejście scenariusza demo 1–6.

## Pokrycie scenariusza demo
| Krok demo | Historyjki |
|---|---|
| 1. Internet wyłączony, „schron” poza zasięgiem | T-02, T-04, US-05 |
| 2. A (laptop) i B (S24) zgłaszają zalanie | US-03, US-04, US-15, US-16 |
| 3. A wysyła SOS i przekazuje dane na S24 przez QR | US-01, US-02, US-09, US-10, US-11, US-12 |
| 4. S24 wraca w zasięg węzła, sztab się zapełnia | US-07, US-08, US-18, US-19 |
| 5. Dwie zmiany zapasów offline scalają się | US-13, US-17 |
| 6. Sztab wysyła pomoc, telefon pokazuje „pomoc w drodze” | US-21, US-22 |
