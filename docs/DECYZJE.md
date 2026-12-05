# Decyzje projektowe (DEMO i MVP)

> Jedna lista decyzji i otwartych pytań. Zebrana z [USE_CASES.md](USE_CASES.md), [USER_STORIES.md](USER_STORIES.md), [PROPOZYCJE.md](PROPOZYCJE.md), [README](../README.md) i [RESEARCH.md](RESEARCH.md). Scala dawny plik `OTWARTE_PYTANIA.md`: numer pytania stamtąd jest podany w nawiasie, np. *(Q5)*.
>
> - **A:** decyzje zapisane w dokumentach.
> - **B:** sprawy do rozstrzygnięcia. ✅ oznacza decyzję już podjętą i wpisaną do dokumentów. Linie **„Propozycja:”** i **„Uzupełnienie:”** to propozycje do zatwierdzenia, a nie decyzje: obowiązuje dopiero wpis w polu „Decyzja”.
> - **C:** uwagi do decyzji z części A, każda z propozycją zmiany.
>
> Po podjęciu decyzji wpisujemy ją tutaj i przenosimy do USE_CASES.md / USER_STORIES.md.

---

## 0. Organizacja
- [x] **Nazwa drużyny:** **jjBOSS**
- [x] **Mail z linkiem do repo** na adres z treści zadania, tytuł `[BHL][SW][jjBOSS]`, **do 14:00**. Wysłany.
- [x] Repo publiczne (sprawdzone 5.12, ~15:00). Jury musi mieć dostęp do kodu w preeliminacjach 12:00–13:00 w niedzielę.
- [ ] **Ile mamy telefonów z Androidem?** Demo potrzebuje 3 telefonów i laptopa, a jeśli hotspot wystawia telefon (B13), to 4 urządzeń. **Na razie potwierdzony 1 (Galaxy S24, wystawia też hotspot).** Do ustalenia: jakie telefony mają pozostali. Jeśli iPhone'y, zmienia się A4 i flaga Chrome odpada (iOS jej nie ma), więc `mkcert` jest obowiązkowy.
- [ ] **Kto przenosi decyzje do USE_CASES.md i USER_STORIES.md:** ______

---

## A. Decyzje podjęte

| # | Obszar | Decyzja | Źródło |
|---|---|---|---|
| A1 | Model danych | Dziennik podpisanych, niezmiennych zdarzeń. Scalanie to suma zbiorów (G-Set). Zapasy jako zmiany +/− (PN-Counter), status punktu jako „wygrywa najnowszy” z remisem `(ts, author)` (LWW-Register). **Bez Automerge.** Po B22: pełny dziennik i scalanie są na węźle, telefon tworzy i podpisuje zdarzenia, ale nie przechowuje cudzej historii. | USE_CASES, założenie 1; PROPOZYCJE pkt 3; B22 |
| A2 | ID zdarzenia | Hash treści zdarzenia, więc to samo zdarzenie z dwóch kanałów się nie dubluje. | USER_STORIES T-01 |
| A3 | Magazyn i podpisy | IndexedDB przez Dexie na telefonie (po B22: skrzynka nadawcza i migawka; na węźle SQLite, zob. B22); Ed25519 przez `@noble/ed25519` (działa bez secure context). | USE_CASES, założenie 1 |
| A4 | Platforma demo | Android + Chrome. iOS tylko na slajd. | USE_CASES, założenie 2 |
| A5 | HTTPS | `mkcert` na laptopie, certyfikat CA na telefonach demo. Awaryjnie flaga Chrome `unsafely-treat-insecure-origin-as-secure`. Test w pierwszych 3 h. | USE_CASES, założenie 3 |
| A6 | GPS i niepewna pozycja | Czekamy najwyżej 3 s, potem ostatnia znana pozycja albo `noLocation`. Pozycja to okrąg: `r = dokładność GPS + wiek × 1,4 m/s`; starsza niż 15 min to „ostatnio widziany”. Uzupełnienia: `LOCATION_UPDATE` (nowy fix), `LOCATION_CONFIRM` („Czy jesteś w tym miejscu?” przy pozycji starszej niż 2 min; MVP, C8), `PROXIMITY_FIX` (z przekazania QR: 5 m; z połączenia ze schronem: 50 m; MVP, C8). | USE_CASES, założenie 4; US-03, US-07, US-10 |
| A7 | Protokół sync | ~~Telefon wysyła listę znanych `id`, węzeł odsyła brakujące i prosi o swoje.~~ Zmienione przez B22: telefon wysyła skrzynkę nadawczą (`push`), węzeł odpowiada `ack` / `reject` i odsyła migawkę stanu (MODEL_DANYCH.md, pkt 7). Próba co 10 s i po zdarzeniu `online`. | UC-17, US-07, B22 |
| A8 | QR | CBOR + deflate, klatki ≤ 400 B z nagłówkiem `(ID paczki, nr, K, hash)`, 5 fps, korekcja M, Wake Lock. Skan: `BarcodeDetector`, zapas `jsQR` w Web Workerze. **Luby Transform w P1.** | UC-18, US-09, US-10 |
| A9 | Kolejka priorytetów | SOS → medyczne → zasoby → reszta, w kategorii starsze najpierw. | UC-21 |
| A10 | Deduplikacja | Ta sama kategoria, ≤ 200 m od pierwszego zgłoszenia, ≤ 30 min od ostatniego, liczone z najlepszej znanej pozycji. Zgłoszenie z promieniem niepewności > 200 m nie jest łączone automatycznie („pozycja niepewna”). Wynik niezależny od kolejności napływu. | UC-26, US-15 |
| A11 | Prognoza przetrwania | Woda 3 l/os./dobę, żywność 1 racja/os./dobę, paliwo 2 l/h niezależnie od liczby osób. Prognoza = minimum. Czerwony < 12 h, żółty < 24 h. | UC-33, US-18 |
| A12 | SOS | Przytrzymanie 2 s, potem 5 s na „Cofnij”. | UC-05 |
| A13 | Role | W MVP przełącznik w ustawieniach. Tokeny ról w P1. | UC-03 |
| A14 | Mapa | Leaflet + kafelki jednej dzielnicy (zoom 12–17) w aplikacji. Bez masowego pobierania z serwerów OSM. Źródło kafelków: B12. | UC-12 |
| A15 | Dane startowe | `seed.json` z 8–10 punktami, wczytywany jako zdarzenia podpisane kluczem „seed”. | T-03 |
| A16 | Zakres | W planie: DEMO (12 UC) + UC-01 i UC-25. Reszta MVP to rezerwa robiona dopiero, gdy o 04:00 działa cały scenariusz demo. Demo kończy się na kroku 5. SMS, reputacja, zdjęcia, LoRa poza zakresem. | USE_CASES |
| A17 | Harmonogram | Punkty kontrolne 16:00 / 20:00 (szkic prezentacji) / 22:00 / 04:00 / 09:00 (zamrożenie kodu) / 11:45 (prezentacja). | USE_CASES |
| A18 | Kolejność rezerwy i cięcia | Rezerwa MVP: UC-07 → UC-49/50 → UC-10/51 → UC-38/44/45/15. Cięcie DEMO, gdy o 22:00 jesteśmy w tyle: US-06 → US-20 → US-14 → uproszczenie US-03. | USE_CASES |
| A19 | Podział pracy | **3 osoby.** Os. 1: dane i węzeł (model zdarzeń, podpisy, HTTPS, sync, kolejka, scalanie, nadawanie QR według C1), prowadzi integrację; Os. 2: telefon mieszkańca (SOS, zgłoszenia, pozycja, mapa, odbiór QR); Os. 3: sztab i schron (dane startowe, deduplikacja, wiarygodność, zapasy, prognoza, dashboard, praca offline PWA). Prezentację robimy wspólnie. | USE_CASES |

---

## B. Do rozstrzygnięcia

### 🔴 Przed 16:00 (blokują fundament)

#### B1. Próg „zweryfikowane” w ocenie wiarygodności *(Q6)*
UC-27 i US-16 mówiły **≥ 2**, a lista „Hot” w PROPOZYCJACH **≥ 3** (z „niepewne” = 1–2,5). Przy progu ≥ 3 dwa zgłoszenia w kroku 2 demo nie dadzą zielonego incydentu.
- **Kto:** Os. 3 · **Decyzja:** ✅ **≥ 2** (zweryfikowane), 0 < wynik < 2 (niepewne), ≤ 0 (fałszywy alarm). Wpisane do PROPOZYCJE.md.

#### B2. Zgłoszenie zagrożenia: z ekranem potwierdzenia czy bez *(Q7)*
US-04 miała ekran potwierdzenia z przyciskiem „Zgłoś” (3 dotknięcia). PROPOZYCJE: zapis od razu po dotknięciu kafelka i 5 s na cofnięcie.
- **Kto:** Os. 2 · **Decyzja:** ✅ **2 dotknięcia** („Zgłaszam” + kafelek), bez ekranu potwierdzenia, „Cofnij” przez 5 s, jak przy SOS. Wpisane do UC-06, US-04 i README.

#### B3. Kategorie zagrożeń *(Q8)*
UC-06 i US-04: pożar, zalanie, zawalenie, gaz, blokada drogi (**5**). PROPOZYCJE dodają 🚗 wypadek (**6**, siatka 2×3).

**Wypadek nakłada się na inne kategorie.** Dla sztabu liczy się skutek, a nie przyczyna: wypadek, który zamyka drogę, to „blokada drogi”, a wypadek z rannymi to sprawa medyczna. Osobny „wypadek” rozbija jedno zdarzenie na dwie kategorie, a deduplikacja łączy tylko tę samą kategorię, więc powstaną dwa incydenty.

**„Gaz” jest niejasny.** Chodzi o wyciek gazu: zapach gazu, uszkodzona instalacja lub butla, typowe po zawaleniu, wybuchu albo powodzi. Wymaga ewakuacji i odcięcia dopływu, a nie tylko ominięcia miejsca. Nazwa na kafelku: „Wyciek gazu”.
- **Opcja 1:** 5 kategorii, „Gaz” → „Wyciek gazu”.
- **Opcja 2:** 6 kategorii, szósta to 🩹 **„Ranni”** zamiast „Wypadek”. Daje pełną siatkę 2×3 i rozwiązuje B6.
- **Opcja 3:** 6 kategorii z 🚗 **„Wypadkiem”**, „Gaz” → „Wyciek gazu”, a „ranni” jako szczegół (B6, opcja 3).
- **Rekomendacja:** ~~opcja 2~~ → **opcja 3.** „Ranni” to nie kategoria, tylko cecha zdarzenia, czyli poziom 3 z PROPOZYCJE pkt 2 („jak jest źle”), a nie poziom 2 („co się dzieje”). Jako kafelek łamie to ten sam model, o który chodziło przy „Wypadku”: przy zalaniu z rannymi trzeba wybierać między „Zalanie” i „Ranni”, a dwa dotknięcia dają dwa incydenty. „Wypadek” zostaje, bo ludzie w panice myślą przyczyną („był wypadek”), a kilka zgłoszeń wypadku w tym samym miejscu i tak się połączy. „Wyciek gazu” to tylko jaśniejszy napis, bez dodatkowego kroku.

```
🔥 Pożar         🌊 Zalanie          🏚️ Zawalenie
☣️ Wyciek gazu   🚧 Blokada drogi    🚗 Wypadek
```
- **Kto:** Os. 2 · **Decyzja:** ✅ **opcja 3**: 6 kafelków w siatce 2×3, jak na szkicu wyżej. Kody: `fire`, `flood`, `collapse`, `gas`, `roadblock`, `accident` (zgodne z `HazardCategory` w MODEL_DANYCH.md, pkt 2). Na kafelku „Wyciek gazu”, w danych dalej `gas`. Ranni to szczegół zgłoszenia (B6), a nie kategoria. Wpisane do UC-06, US-04 i README.

#### B4. „Cofnij” kontra dziennik, z którego nic się nie usuwa *(Q5)*
US-02 usuwała zdarzenie z bazy, ale węzeł rozsyła zdarzenia w < 2 s (US-08), więc często byłoby już za późno.
- **Kto:** Os. 1 + Os. 2 · **Decyzja:** ✅ nowe zdarzenie trafia do kolejki sync (WebSocket i QR) **dopiero po 5 s**, więc „Cofnij” nigdy nie dotyczy zdarzenia, które wyszło z telefonu. Po 5 s zostaje tylko zamknięcie (`CLOSE`). Zdarzenie `CANCEL` z Q5 nie jest potrzebne. Wpisane do UC-05, US-02.

#### B5. Format zdarzenia, podpis i lista typów *(Q3, Q4)*
Zdarzenia płyną przez WebSocket (JSON) i przez QR (CBOR). Podpis musi dać się sprawdzić po każdej konwersji, a trzy osoby piszą do tych samych typów.
- **Kto:** Os. 1 · **Decyzja:** ✅ podpis i `id` liczone z `{v, type, author, ts, data}` (pole `v` z B22) jako **JSON z posortowanymi kluczami**; `id` = SHA-256; CBOR tylko w paczce QR. Wpisane do T-01 i [MODEL_DANYCH.md](MODEL_DANYCH.md) razem z listą typów (po decyzjach B6 i C8):
- **Uzupełnienie (doprecyzowane w [MODEL_DANYCH.md](MODEL_DANYCH.md), pkt 1–2):** treść do hasha to `{v, type, author, ts, data}`, z polem `v` (wersja formatu, B22); `sig` to podpis Ed25519 nad 32 surowymi bajtami SHA-256, a nie nad JSON-em ani tekstem hex; w podpisanej treści są tylko liczby całkowite (pozycja w mikrostopniach), żeby `id` nie zmieniało się po przejściu przez CBOR. Import odrzuca nieznane `v`, `ts` > 5 min w przyszłości i `data` > ~1 KB. Uzupełnienie nie zmienia zasady z decyzji, tylko ją doprecyzowuje.

| Poziom | Typy zdarzeń |
|---|---|
| **DEMO** | `POINT` (punkt z danych startowych), `SOS`, `HAZARD {category}`, `SURVEY {ref, injured}` (przycisk „Są ranni”, B6), `LOCATION_UPDATE`, `STOCK_DELTA` (zapasy i liczba osób), `POINT_STATUS` |
| **MVP** | `LOCATION_CONFIRM`, `PROXIMITY_FIX` (C8), `CONFIRM`, `DENY`, `SURVEY` (pełna ankieta UC-49), `CLOSE`, `TEAM`, `ASSIGN`, `TASK_STATUS` (przyjęte / w drodze / zamknięte), `HEARTBEAT` (R-09) |

Poziom baterii to pole w `SOS` i `HAZARD`.

**Do potwierdzenia (z Q3 i Q4):**
- [x] `author` to pełny klucz publiczny Ed25519 (32 B), zapisany jako hex (64 znaki).
- [x] Pole `ref` w zdarzeniach, które odnoszą się do innych (`LOCATION_*`, `PROXIMITY_FIX`, `CONFIRM`, `DENY`, `SURVEY`, `CLOSE`, `ASSIGN`, `TASK_STATUS`, `STOCK_DELTA`, `POINT_STATUS`, `HEARTBEAT`).
- [x] Typy i ich pola spisane w [MODEL_DANYCH.md](MODEL_DANYCH.md): `ts` z zegara urządzenia, ID punktu = `id` zdarzenia `POINT`, żywność w racjach, leki w sztukach, pozycja `lat/lon + acc + fixTs`.
- [ ] Os. 1 przenosi je do `core/events.ts` do 16:00.

#### B6. „Ranny” w scenariuszu demo i poziom „medyczne” w kolejce *(Q9)*
W kroku 2 telefony zgłaszają „zalana ulica, ranny”, ale w DEMO nie ma jak zapisać, że ktoś jest ranny, a kolejka priorytetów nie ma czego uznać za „medyczne”. Ankieta (UC-49) jest w rezerwie MVP.
- **Opcja 1:** zmieniamy tekst scenariusza na samo „zalana ulica”, a poziom „medyczne” zaczyna działać z ankietą (`SURVEY` z odpowiedzią „są ranni”).
- **Opcja 2:** kafelek „Ranni” z B3: „medyczne” = `HAZARD {category: injured}` już w DEMO. Krok 2: telefon A zgłasza „Zalanie”, telefon B „Zalanie” i „Ranni”.
- **Opcja 3:** przycisk „są ranni” przy zgłoszeniu zagrożenia (~0,5 h).
- **Rekomendacja:** ~~opcja 2~~ → **opcja 3**, razem z opcją 3 w B3. Duży, opcjonalny przycisk **🩹 SĄ RANNI** na ekranie „Cofnij”, który i tak jest widoczny przez 5 s po zgłoszeniu (B4). Zgłoszenie bez rannych to dalej 2 dotknięcia, z rannymi 3. Przycisk dopisuje małe zdarzenie z `ref` do zgłoszenia (np. `SURVEY {ref, injured: true}`, czyli jedno pytanie z UC-49 przeniesione do DEMO), a kolejka priorytetów traktuje takie zgłoszenie jako „medyczne”. Krok 2 demo: telefon A zgłasza „Zalanie”, telefon B „Zalanie” i dotyka „Są ranni”.

```
┌──────────────────────────────────┐
│ ✓ Zgłoszono: Zalanie             │
│        [ 🩹 SĄ RANNI ]            │
│        [ Cofnij (5) ]            │
└──────────────────────────────────┘
```
- **Koszt:** ~0,5 h dla Os. 2, a `SURVEY` przechodzi z MVP do DEMO w B5.
- **Kto:** cały zespół · **Decyzja:** ✅ **opcja 3**: przycisk „Są ranni” na ekranie „Cofnij” tworzy `SURVEY {ref, injured: true}`. `SURVEY` w DEMO, a zgłoszenie z `injured` to „medyczne” w kolejce priorytetów. Krok 2 demo: telefon A „Zalanie”, telefon B „Zalanie” i „Są ranni”. Wpisane do B5, UC-06, US-04, US-12, scenariusza demo i [MODEL_DANYCH.md](MODEL_DANYCH.md). Liczba i nazwy kafelków zależą od B3.

#### B13. Sieć demo: kto wystawia hotspot i stały adres laptopa *(Q1, Q2)*
Windows zwykle nie włączy „Hotspotu mobilnego”, jeśli laptop sam nie ma żadnego połączenia. Certyfikat `mkcert` i flaga Chrome są wystawione na konkretny IP, a PWA jest zapisana w cache telefonu pod adresem, z którego została zainstalowana. Jeśli laptop dostanie inny IP, certyfikat przestaje pasować i aplikacja offline przepada.
- **Rekomendacja:** hotspot wystawia telefon z wyłączonymi danymi komórkowymi albo mały router. Laptop i telefony demo łączą się z nim jako klienci. Laptop ma stały IP w tej sieci i nigdy go nie zmieniamy. Sprawdzić w pierwszym teście z T-02. Pozostałe ryzyka połączenia: C7.
- **Uwaga:** nowsze Androidy **losują podsieć hotspotu przy każdym włączeniu**, więc „stały IP laptopa” przy hotspocie z telefonu może się nie utrzymać.
- **Propozycja:** jeśli ktoś ma mały router podróżny, to najlepsza opcja. Jeśli nie: hotspot z telefonu włączony raz i **nie wyłączany do końca demo**, a na telefonach flaga Chrome zamiast mkcert (C2), bo flagę da się przestawić na nowy IP w minutę.
- **Kto:** Os. 1 · **Decyzja:** ✅ hotspot wystawia Galaxy S24 Franka (dane komórkowe wyłączone na demo, na czas pracy włączone dla `npm install`). Laptop dostał przez DHCP `10.197.44.29`. **Hotspotu nie wyłączamy do końca demo**, bo Android przy restarcie losuje pulę adresów. Stałego IP w Windowsie nie ustawiamy: przy nowej puli odciąłby laptop od sieci. Certyfikat `mkcert` dla `10.197.44.29` i `localhost` jest w `certs/` (poza repo). Przy zmianie IP: nowy certyfikat poleceniem `mkcert`, główny certyfikat na telefonach zostaje. ⚠️ Windows oznaczył sieć hotspotu jako **publiczną**. ~~Przed testem zmienić na prywatną.~~ Audyt wykonalności (B-4) pokazał, że reguły zapory dla `node.exe` obowiązują tylko w profilu publicznym, więc przełączenie na prywatny mogłoby zablokować węzeł. Najpierw test z telefonu przy profilu publicznym; w razie blokady reguła dla portu węzła z profilem „Dowolny”. ⚠️ **S24 nie może wejść w tryb samolotowy**, bo to wyłącza hotspot (audyt, B-1). Zob. [WYKONALNOSC.md](WYKONALNOSC.md).

#### B20. Struktura repo, narzędzia i praca z gitem
Nikt jeszcze nie napisał linijki kodu, a 3 osoby zaczną równolegle. Bez wspólnego szkieletu każdy postawi projekt po swojemu, a o 22:00 integracja zamieni się w przepisywanie.
- **Propozycja:**
  - jedno repo, **npm workspaces**: `core/` (czysty TypeScript: zdarzenia, podpisy, scalanie, kolejka, deduplikacja, wiarygodność, prognoza), `app/` (Vite + React PWA: widoki telefonu, operatora i sztabu), `server/` (Node: HTTPS/HTTP, WebSocket, SQLite przez `node:sqlite`, zapas JSONL, zob. B12),
  - TypeScript wszędzie, testy w **Vitest** (od razu dla `core/`: scalanie 100 − 10 − 5 = 85, deduplikacja, wiarygodność, kolejka),
  - wspólna wersja Node (LTS) zapisana w `.nvmrc`,
  - git: pracujemy na `main`, małe commity, **przed każdym pushem `git pull --rebase`**, każdy edytuje głównie swój katalog. Bez pull requestów, bo nie ma na nie czasu. Dokumenty edytuje naraz jedna osoba.
  - szkielet stawia Os. 1 **jako pierwszą rzecz** (~30 min), zanim reszta zacznie pisać kod.
- **Kto:** Os. 1 · **Decyzja:** ✅ **struktura i narzędzia jak w propozycji** (npm workspaces `core/` + `app/` + `server/`, TypeScript, Vite + React z `vite-plugin-pwa`, Node 24, Vitest), bez .NET: serwer w Node pozwala współdzielić kod `core/` z telefonem. **Praca z gitem: lekkie PR-y** zamiast pushy na `main`: gałąź na zadanie, PR co 1–2 h, autor scala sam, review tylko przy zmianach w `core/`. Zasady dla ludzi i agentów: [CLAUDE.md](../CLAUDE.md).

#### B22. Telefon trzyma skrzynkę nadawczą i migawkę stanu, a nie cały dziennik
Teraz każdy telefon dostaje wszystkie zdarzenia (README „data mule”, A7, US-08, B16) i nigdy ich nie usuwa: G-Set tylko rośnie, „Cofnij” działa przez 5 s, UC-24 jest w P2, a `navigator.storage.persist()` chroni całą bazę. Na demo to nie przeszkadza, ale przy realnym wdrożeniu dane zapchają system już w trakcie jednego kryzysu:
- **Skala:** dzielnica z 50 tys. telefonów, 2 tygodnie, 1–10 zdarzeń na osobę dziennie (zgłoszenia, potwierdzenia, `STOCK_DELTA`, `LOCATION_UPDATE`, `HEARTBEAT` z R-09) daje 0,7–7 mln zdarzeń, czyli 0,3–3 GB na **każdym** telefonie.
- **Sync (A7):** lista wszystkich znanych `id` przy każdym połączeniu. Przy ~10 tys. zdarzeń to ~0,6 MB na telefon, więc kilkadziesiąt telefonów zapycha hotspot schronu.
- **Nie da się sprzątać:** telefon, który usunie stare zdarzenia, przy następnym sync dostanie je z powrotem jako „brakujące”.
- **Zalewanie:** jeden telefon może wygenerować dowolnie dużo podpisanych zdarzeń, a sieć rozniesie je wszystkim (zob. C4).
- **Bateria i CPU:** weryfikacja podpisów i przeliczanie stanu z całego dziennika na telefonie.
- **Prywatność:** cudze SOS i pozycje na każdym telefonie bez końca (zob. „Decyzje świadomie odłożone”).

Ten sam błąd zatopił Secure Scuttlebutt: pełna replikacja logów, których nie da się skracać, pierwszy sync trwający godzinami i lata prób dorobienia replikacji częściowej. Łatanie (checkpointy, horyzonty czasowe, reconciliation zakresami) to ta sama droga, więc proponujemy zmienić podział ról.

- **Propozycja:**

| | Węzeł (schron, sztab) | Telefon |
|---|---|---|
| Co trzyma | Pełny dziennik (G-Set, PN-Counter, LWW bez zmian), zapis na dysku | **Skrzynkę nadawczą:** własne i niesione cudze zdarzenia, których węzeł jeszcze nie potwierdził. **Migawkę stanu:** incydenty, punkty, zapasy, statusy, policzone przez węzeł |
| Rozmiar | Rośnie, ale to laptop; stare dane archiwizujemy | Ograniczony: skrzynka ma TTL (`stale`, wzór CoT z JAKOSC_DANYCH.md) i limit rozmiaru, a migawka odpowiada bieżącej sytuacji, a nie całej historii |
| Sync | Węzeł ↔ węzeł: pełny dziennik (UC-23, P1) | Telefon → węzeł: skrzynka. Węzeł → telefon: lista przyjętych `id` (telefon usuwa je ze skrzynki) i świeża migawka |

  - **Zmiany w podjętych decyzjach:**
    - **A1:** dziennik i scalanie CRDT działają na węzłach. Telefon tworzy i podpisuje zdarzenia jak dotąd, ale nie przechowuje cudzej historii.
    - **A7 / US-07:** zamiast wymiany list `id` w obie strony: telefon wysyła skrzynkę, a węzeł odsyła potwierdzenia i migawkę. To mniej kodu niż obecny protokół.
    - **US-08:** węzeł rozsyła na żywo nową migawkę (albo jej zmianę), a nie każde surowe zdarzenie.
    - **B16:** bez zmian. QR i tak nadaje tylko zdarzenia, których węzeł nie ma, czyli zawartość skrzynki.
    - **B17:** flaga `atNode` przestaje być potrzebna. „Czeka” w pasku stanu to rozmiar skrzynki, a potwierdzone zdarzenia znikają z telefonu.
    - **B8 / C5:** deduplikacja na telefonie liczona z migawki i zdarzeń ze skrzynki, tym samym kodem z `core/`.
  - **Magazyny danych:** jedna baza na urządzenie, jeden wspólny kod.

    | Gdzie | Magazyn | Co trzyma |
    |---|---|---|
    | Telefon (mieszkaniec, kurier, operator, ekipa) | IndexedDB przez Dexie (A3, bez zmian) | skrzynka nadawcza i migawka |
    | Węzeł (laptop w schronie lub sztabie) | **jedna** baza SQLite przez `node:sqlite` (B12), zapas: JSONL | pełny dziennik, źródło prawdy dla tego węzła |
    | Dashboard sztabu (przeglądarka na laptopie lub innym komputerze w sieci schronu) | **brak własnego magazynu** | pokazuje stan przysłany przez węzeł i dostaje zmiany na żywo (US-08); swoje akcje (np. przydział ekipy) wysyła do węzła jako zdarzenia |

    Dashboard to widok w tej samej PWA (B12), a PWA ma kod Dexie. Bez tej zasady przeglądarka na laptopie zbudowałaby drugą kopię danych w IndexedDB obok bazy węzła i obie mogłyby się rozjechać. Kilka węzłów to nadal kilka baz, po jednej na laptop, bo schrony też są od siebie odcięte; wymieniają zdarzenia przez UC-23 (P1).

    IndexedDB na węźle nie wchodzi w grę, bo to API przeglądarki, a węzeł jest serwerem Node. SQLite na telefonie (WASM + OPFS) jest możliwe, ale dodaje ~1 MB do aplikacji i wymaga Web Workera, a skrzynka i migawka są małe, więc SQL nic tam nie daje.

    Wspólny jest kod, a nie silnik bazy. Format zdarzenia, podpisy, weryfikacja, scalanie, deduplikacja i liczenie migawki są w `core/`. Zapis idzie przez jeden interfejs:
    ```ts
    // core/store.ts
    interface EventStore {
      put(events: Event[]): Promise<string[]>   // id przyjętych (nowych lub już znanych)
      has(id: string): Promise<boolean>
      all(): Promise<Event[]>
      remove(ids: string[]): Promise<void>      // usuń potwierdzone przez węzeł albo przeterminowane (`stale`)
    }
    // app/:    DexieStore   → IndexedDB na telefonie (to jest skrzynka nadawcza)
    // server/: SqliteStore  → node:sqlite na węźle (zapas: JsonlStore)
    // testy:   MemoryStore  → Vitest dla core/
    ```
    - **Na telefonie** `EventStore` to skrzynka nadawcza. `remove` woła sync po odpowiedzi węzła (lista przyjętych `id`) i sprzątanie przeterminowanych zdarzeń. Na węźle `remove` nie jest używane, bo dziennik węzła tylko rośnie; archiwizacja starych danych to osobna sprawa przy wdrożeniu.
    - **Migawka** nie przechodzi przez `EventStore`, bo to gotowy stan od węzła, a nie zdarzenia. Na telefonie to osobna tabela w Dexie, zastępowana w całości przy każdym sync.
  - **Przy okazji, w formacie zdarzenia (B5), bo później zmiana rozjedzie hashe:** pole `v` (wersja formatu) w podpisanej treści; przy imporcie odrzucać zdarzenia z `ts` więcej niż 5 min w przyszłości (inaczej wygrywają LWW na zawsze, zob. B10) i z `data` powyżej ~1 KB.
- **Wpływ na demo:** żaden widoczny. Krok 3 (QR) przenosi skrzynkę jak dotąd. W kroku 4 telefon oddaje skrzynkę i dostaje migawkę, więc mapa i licznik przetrwania wyglądają tak samo. W kroku 5 dwie zmiany `STOCK_DELTA` sumują się na węźle, a oba telefony dostają 85 l w migawce: „scalanie bez konfliktów” zostaje.
- **Co tracimy:** telefon, który nigdy nie był przy węźle, widzi tylko swoje zdarzenia i to, co przyniósł mu kurier. W modelu pełnej replikacji było tak samo.
- **Na slajd (wartość wdrożeniowa):** „telefon nosi tylko to, czego sztab jeszcze nie ma, i aktualny obraz sytuacji; historia jest na węzłach”. Odpowiedź na pytanie jury „co po tygodniu kryzysu w mieście?”.
- **Koszt:** dla Os. 1 raczej oszczędność niż dodatkowa praca (prostszy protokół, bez flagi `atNode`); ~0,5 h na migawkę po stronie węzła. Decyzja musi zapaść **przed 16:00**, bo zmienia T-01, US-07 i US-08.
- **Kto:** Os. 1 (+ Os. 3 przy migawce i B8) · **Decyzja:** ✅ **przyjęte** w całości, razem z `remove(ids)`, polem `v` i limitami importu. Uzupełnienia:
  - pierwsza migawka liczona z `seed.json` jest dołączona do aplikacji, żeby telefon bez kontaktu z węzłem nie miał pustej mapy,
  - migawka ma dwa widoki: `resident` (bez SOS i kluczy autorów) i `staff`,
  - TTL skrzynki według typu: `SOS` i `SURVEY` bez limitu, reszta 24 h, limit ~500 zdarzeń, a SOS nigdy nie jest usuwany.

  Wpisane do [MODEL_DANYCH.md](MODEL_DANYCH.md) (sekcje 1, 5–7).

### 🟡 Do 22:00 (doprecyzowanie logiki)

#### B7. Lista „Hot” w sztabie *(Q10)*
PROPOZYCJE proponują sortowanie po „gorącości” z oznaczeniem „Rośnie: +N w 10 min”. US-19 sortuje według priorytetu i wiarygodności. Lista dobrze pokazuje jury deduplikację, wiarygodność i licznik przetrwania, ale nie ma jej w budżecie.
- **Rekomendacja:** w panelu bocznym US-19 tylko ikony z jednozdaniowym powodem (✅ ❔ ⚠️ i „połączono 6 zgłoszeń w 1”). To mało pracy. „Rośnie” i lista na telefonie mieszkańca: później.
- **Propozycja:** przyjąć rekomendację. „Rośnie” trafia do rezerwy MVP.
- **Kto:** Os. 3 · **Decyzja:** ✅ **przyjęte (5.12, B25):** w panelu bocznym US-19 tylko ikony z jednozdaniowym powodem. „Rośnie” w rezerwie MVP.

#### B8. Gdzie liczymy incydenty *(Q13)*
Według US-19 robi to sztab. PROPOZYCJE chcą jednak ikon wiarygodności także na mapie mieszkańca, a UC-07 wymaga listy incydentów na telefonie. Zob. też C5.
- **Rekomendacja:** kod klastrowania i wiarygodności w `core/`, wspólny dla telefonu i sztabu. Algorytm jest deterministyczny, więc wynik będzie ten sam. Zmienia to podział plików między osobą 1 i osobą 3.
- **Propozycja:** przyjąć i **przenieść do decyzji przed 16:00** razem z C5. Klastrowanie i wiarygodność jako czyste funkcje w `core/`. Os. 3 pisze je w `core/` i korzysta z nich w dashboardzie, a telefon (Os. 2) wywołuje te same funkcje.
- **Kto:** Os. 1 + Os. 3 · **Decyzja:** ✅ **przyjęte (5.12):** klastrowanie, wiarygodność i prognoza jako czyste funkcje w `core/` (`incidents`, `sosList`, `forecast`, MODEL_DANYCH.md, pkt 6). Pisze je Os. 3, a reszta `core/` (zdarzenia, podpisy, `EventStore`, `prioritize`, `points`, `merge`, `snapshot`) zostaje u Os. 1. Wpisane do USE_CASES („Osoby”) i CLAUDE.md. **Zmienione przez B25:** `points` i `snapshot` przechodzą do Os. 3.

#### B9. Rozmiar przycisków na ekranie głównym
US-01: SOS ≥ 1/3 ekranu. PROPOZYCJE: każdy z 3 przycisków ≥ 25% wysokości.
- **Rekomendacja:** SOS ≥ 1/3, pozostałe dwa ≥ 25%. Oba warunki da się spełnić naraz.
- **Propozycja:** przyjąć. Układ ekranu głównego (z B18 i B19):

```
┌──────────────────────────────┐
│ OFFLINE • 3 czeka • sync 4m  │  ← pasek stanu sieci (UC-25)
├──────────────────────────────┤
│      🆘 POTRZEBUJĘ POMOCY     │  ← ≥ 1/3 ekranu, czerwony, przytrzymaj 2 s
│  dla ciebie lub osoby obok   │  ← podpis (B18)
├──────────────────────────────┤
│      ⚠️ ZGŁASZAM              │  ← ≥ 25%, pomarańczowy → 6 kafelków (B3)
├──────────────────────────────┤
│  🗺️ WODA / PRĄD / SCHRONIENIE │  ← ≥ 25%, niebieski → mapa
├──────────────────────────────┤
│  ⇄ Przekaż QR   ⇄ Odbierz   ⚙ │  ← mały pasek (B19)
└──────────────────────────────┘
```
- **Kto:** Os. 2 · **Decyzja:** ✅ **przyjęte (5.12, B25):** układ jak na szkicu. Realizacja w T-04.

#### B10. Zegary urządzeń
Okno 30 min, wiek pozycji i „ostatni zapis wygrywa” zakładają poprawny czas na telefonie.
- **Rekomendacja:** w demo akceptujemy ryzyko: telefony mają czas zsynchronizowany z sieci przed włączeniem trybu samolotowego. Na slajd: zegar Lamporta jako plan rozwoju.
- **Propozycja:** przyjąć rekomendację.
- **Kto:** Os. 1 · **Decyzja:** ✅ **przyjęte przez B24 (5.12):** zegar urządzenia, odrzucanie zdarzeń z `ts` ponad 5 min w przyszłości (MODEL_DANYCH.md, pkt 1), zegar Lamporta na slajd.

#### B11. Prognoza dla leków i to, które punkty mają agregat *(Q16)*
US-18 nie ma normy zużycia leków, a PROPOZYCJE pokazują „Leki na 3 dni”. Nie wiadomo też, które punkty mają agregat i czy pracuje bez przerwy.
- **Rekomendacja:** leki wyłączyć z prognozy i pokazywać tylko ich stan. W `seed.json` dodać pole `generator: true` z założeniem pracy 24/7.
- **Propozycja:** przyjąć rekomendację. Na liście „Hot” w PROPOZYCJE pkt 1 trzeba wtedy zamienić „Leki na 3 dni” na prognozę wody lub paliwa.
- **Kto:** Os. 3 · **Decyzja:** ✅ **przyjęte przez B24 (5.12):** `meds` bez prognozy, pole `generator` w `POINT` (MODEL_DANYCH.md, pkt 2 i 3).

#### B12. Drobne decyzje techniczne *(m.in. Q17)*
| Kwestia | Opcje | Rekomendacja | Kto | Decyzja |
|---|---|---|---|---|
| Kafelki mapy *(Q17)* | skąd i jaka biblioteka | wyciąg Protomaps (PMTiles) dla jednej dzielnicy i plugin `protomaps-leaflet`, jedna konfiguracja dla telefonu i dashboardu. Dzielnicę wybiera Os. 3 w T-03: ______ | Os. 2 + Os. 3 | ✅ **zmienione przez B25:** bez PMTiles; jeden obrazek dzielnicy (`L.imageOverlay`) albo brak podkładu. Dzielnicę nadal wybiera Os. 3 w T-03. |
| Zapis na węźle | SQLite / JSONL | **SQLite przez wbudowany `node:sqlite`**: nic nie trzeba instalować ani kompilować, `id` jako klucz główny załatwia duplikaty, transakcje chronią przed uciętym zapisem, zapytania przydają się do migawki (B22). Os. 1 sprawdza przy szkielecie (B20), czy `node:sqlite` działa w wersji z `.nvmrc`. Jeśli nie: JSONL. **Nie** `better-sqlite3` (kompilacja na Windowsie). Zapis zamknięty w `EventStore` (B22), więc zamiana to jeden plik. | Os. 1 | ✅ przez B22 (węzeł: jedna baza SQLite przez `node:sqlite`, zapas JSONL). `node:sqlite` działa w Node 24.20 (WYKONALNOSC.md, S-1). |
| Sync: lista `id` czy hash per autor | lista / hash | lista `id` (przy setkach zdarzeń wystarczy). **Nieaktualne po B22 ✅:** wymiany list `id` nie ma, sync to `push` → `ack` + migawka (MODEL_DANYCH.md, pkt 7). | Os. 1 | — (nieaktualne po B22) |
| Dashboard | osobna aplikacja / widok w PWA | widok w tej samej PWA, serwowany przez węzeł, bez własnego magazynu: stan bierze z węzła (B22) | Os. 3 | ✅ przez B22 (dashboard bez własnego magazynu, migawka `staff`) |
| `docs/DEMO_SETUP.md` | — | piszemy przy T-02 | Os. 1 | |
| Wideo zapasowe z QR | tak / nie | tak, nagrać po punkcie 04:00 | Os. 2 | |

**Propozycja:** wszystkie rekomendacje z tabeli przyjąć.

#### B14. Czy zgłoszenia SOS się łączą? *(Q11)*
Deduplikacja (US-15) łączy zgłoszenia tej samej kategorii, a SOS nie ma kategorii.
- **Rekomendacja:** SOS nigdy nie jest łączony, bo każda osoba to osobne wezwanie. Łączymy tylko zgłoszenia zagrożeń.
- **Propozycja:** przyjąć rekomendację.
- **Kto:** Os. 3 · **Decyzja:** ✅ **przyjęte przez B24 (5.12):** `sosList` nigdy nie łączy SOS (MODEL_DANYCH.md, pkt 6).

#### B15. Stałe ID incydentu *(Q12)*
Klastrowanie przelicza się od nowa, gdy przyjdzie dokładniejsza pozycja, więc skład incydentu może się zmieniać. Potwierdzenia (UC-07) i przydział ekipy (UC-38) muszą się do czegoś trwale odwoływać.
- **Rekomendacja:** ID incydentu to `id` jego pierwszego zgłoszenia. Potwierdzenia i przydziały wskazują konkretne zgłoszenie (`ref`), a nie incydent.
- **Propozycja:** przyjąć, z doprecyzowaniem: „pierwsze” to najstarsze według `(ts, id)`, żeby przy identycznym czasie wynik nie zależał od kolejności napływu (jak w C6).
- **Kto:** Os. 3 · **Decyzja:** ✅ **przyjęte z doprecyzowaniem przez B24 (5.12):** `Incident.id` = `id` najstarszego zgłoszenia według `(ts, id)`; `CONFIRM`, `DENY` i `ASSIGN` wskazują konkretne zgłoszenie (MODEL_DANYCH.md, pkt 3 i 5).

#### B16. Co nadaje QR *(Q14)*
Po synchronizacji z węzłem telefon ma u siebie wszystkie zdarzenia, nie tylko 20 z demo. Paczka QR może urosnąć do setek zdarzeń i K przestanie wynosić ~9.
- **Rekomendacja:** QR nadaje tylko zdarzenia, których węzeł jeszcze nie ma (flaga z B17), z limitem ~8 KB w kolejności z UC-21.
- **Propozycja:** przyjąć rekomendację. Zgodnie z C1 (✅) nadawanie QR (US-09) przejmuje Os. 1, więc ta decyzja też przechodzi do niej.
- **Po B22 ✅:** flagi z B17 nie ma. Paczka QR to zawartość skrzynki nadawczej, maks. ~8 KB w kolejności `prioritize` (MODEL_DANYCH.md, pkt 7).
- **Kto:** Os. 2 · **Decyzja:** ✅ **przez B22** („B16: bez zmian”): QR nadaje zawartość skrzynki nadawczej, maks. ~8 KB w kolejności `prioritize`. Nadawanie robi Os. 1 (C1).

#### B17. Co oznacza „czeka” w pasku stanu (UC-25) *(Q15)*
W dzienniku zdarzeń nie ma potwierdzeń dostarczenia.
- **Rekomendacja:** lokalnie oznaczamy zdarzenia, które węzeł już ma. „Czeka” to wszystkie pozostałe. Tej samej flagi używa QR w B16.
- **Propozycja:** przyjąć, z doprecyzowaniem: flaga „węzeł już to ma” jest **tylko lokalna**, trzymana poza podpisaną treścią zdarzenia (osobna kolumna w Dexie). Gdyby była w treści, zmieniłby się hash, czyli `id`, a podpis przestałby pasować.
- **Po B22 ✅:** flaga `atNode` nie jest potrzebna. „Czeka” to liczba zdarzeń w skrzynce nadawczej, a potwierdzone przez węzeł (`ack`) znikają z telefonu (MODEL_DANYCH.md, pkt 5).
- **Kto:** Os. 1 · **Decyzja:** ✅ **przez B22:** flagi nie ma, „czeka” to liczba zdarzeń w skrzynce nadawczej.

#### B18. SOS czy „Zgłaszam → Są ranni”?
Po B6 są dwie drogi, żeby zgłosić rannych. Bez podpowiedzi ludzie będą wybierać przypadkowo.
- **Propozycja:** zasada „**ja** jestem w niebezpieczeństwie → SOS, **widzę** zagrożenie → Zgłaszam, **szukam** pomocy → mapa”. Pod przyciskiem SOS mały podpis „dla ciebie lub osoby obok”. Ranny albo osoba przy rannym wybiera SOS. Świadek zdarzenia z rannymi wybiera „Zgłaszam” i dotyka „Są ranni”. Ten podział (3 pytania → 3 przyciski) pokazujemy też na prezentacji przy kryterium „intuicyjność bez instrukcji”.
- **Kto:** Os. 2 · **Decyzja:** ✅ **przyjęte (5.12, B25):** zasada „ja → SOS, widzę → Zgłaszam, szukam → mapa” i podpis pod SOS „dla ciebie lub osoby obok” (US-01, T-04).

#### B19. Gdzie są przyciski QR i ustawienia
US-09 i US-10 mówią tylko o przyciskach „Przekaż dalej” i „Odbierz”, a przełącznik roli (A13) jest „w ustawieniach”, ale nie wiadomo, gdzie one są.
- **Propozycja:** mały pasek na dole ekranu głównego: `⇄ Przekaż QR · ⇄ Odbierz · ⚙` (zob. szkic w B9). To akcje wolontariusza, a nie osoby w panice, więc nie zabierają miejsca trzem głównym przyciskom. Ustawienia (⚙) mają przełącznik roli: mieszkaniec, operator punktu, sztab, ekipa.
- **Kto:** Os. 2 · **Decyzja:** ✅ **przyjęte (5.12, B25):** pasek `⇄ Przekaż QR · ⇄ Odbierz · ⚙` na dole ekranu głównego, w ustawieniach rola, adres węzła i tryb demo pozycji (T-04).

#### B21. Kto co robi na scenie
Demo trwa 5 minut, ma 3 telefony i laptopa. Jury nie zobaczy ekranów telefonów z widowni.
- **Propozycja:**
  - jedna osoba mówi, dwie obsługują urządzenia (telefony A i B / telefon C i laptop),
  - ekran telefonu na projektorze przez **`scrcpy`** (kabel USB, działa bez internetu), obok dashboard sztabu,
  - scenariusz z dokładnymi kliknięciami spisany do 09:00 i przećwiczony co najmniej 3 razy ze stoperem,
  - wideo zapasowe (B12) gotowe na laptopie; jeśli krok z QR nie zadziała w ciągu 20 s, puszczamy wideo i idziemy dalej.
- **Kto:** cały zespół · **Decyzja:** ______

#### B23. Nie tylko schron: szpital polowy i kampus z treści zadania
Zadanie (czwarte wyzwanie) mówi o czasie przetrwania „odciętego od świata obiektu (np. szpitala polowego lub kampusu)”, a nie o schronie. Model danych jest już uniwersalny: ogólny `POINT` z rodzajem `water | power | shelter | pharmacy`, `forecast(point)` działa dla każdego punktu, a węzeł to po prostu laptop z hotspotem w dowolnym miejscu. Pisane „pod schron” są natomiast opisy: „operator schronu”, „Wi-Fi schronu” i „Sztab i schron” w USE_CASES i USER_STORIES, przykład „Schron SP 12” w MODEL_DANYCH i „hotspot schronu” w scenariuszu demo. Szpital polowy pada tylko w PROPOZYCJE pkt 1, kampusu nie ma w ogóle. Jury może nie połączyć „licznika przetrwania schronu” z czwartym wyzwaniem.
- **Rekomendacja:**
  1. **Dane startowe (T-03), bez zmiany kontraktu:** dodać do `seed.json` punkt „Szpital polowy” jako `kind: 'shelter'` z `generator: true` i zapasem leków, żeby licznik przetrwania na demo pokazywał go obok schronu.
  2. **Język na prezentacji i w pigułce:** mówić „punkt pomocy / odcięty obiekt (schron, szpital polowy, kampus)” zamiast samego „schronu”. Pigułka ([PIGULKA_MENTOR.md](PIGULKA_MENTOR.md)) jest już tak napisana.
  3. **Osobny rodzaj `hospital`** w `PointKind` (ikona i filtr na mapie) **nie w DEMO**: to zmiana `core/events.ts` i MODEL_DANYCH.md, więc tylko za zgodą Os. 1.
- **Powiązane:** B11 (prognoza dla leków). Dla szpitala polowego leki są kluczowym zasobem, więc jeśli przyjmiemy pkt 1, warto pokazać przynajmniej stan leków.
- **Propozycja:** przyjąć pkt 1 i 2, pkt 3 odłożyć do P1.
- **Kto:** Os. 3 (dane startowe) + cały zespół (prezentacja), Os. 1 (pkt 3) · **Decyzja:** ✅ **przyjęte (5.12, B25):** pkt 1 i 2 (szpital polowy jako `kind: 'shelter'` z `generator: true` i lekami w `seed.json`, T-03; język „punkt pomocy / odcięty obiekt” na prezentacji). Pkt 3 (`hospital` w `PointKind`) w P1.

#### B24. Pytania do osoby od modelu danych
Zebrane przy przeglądzie spójności dokumentów (PR #6). Wszystkie wymagają zmiany albo doprecyzowania [MODEL_DANYCH.md](MODEL_DANYCH.md), więc rozstrzyga osoba od modelu danych.
1. **US-20: droga danych i źródło pozycji.** US-20 chce pokazać „źródło i wiek pozycji (GPS, potwierdzona przez osobę, z przekazania QR, z połączenia ze schronem) oraz źródło danych: WebSocket albo QR przez kuriera”. Węzeł zapisuje lokalnie `receivedAt` i `via` (MODEL_DANYCH.md, pkt 5), ale `Incident` i `SosState` w migawce ich nie mają, a `Pos` nie ma źródła pozycji. Ta sama uwaga jest w HISTORIE_RANNY.md („Wnioski do planu”, pkt 1).
   - **Opcja a:** dodać `via` i `receivedAt` do `Incident` i `SosState`; źródło pozycji zostaje w MVP (razem z `LOCATION_CONFIRM` i `PROXIMITY_FIX`, C8).
   - **Opcja b:** bez zmian w modelu; US-20 pokazuje tylko wiek pozycji i promień, a drogę danych przenosimy do rezerwy MVP.
2. **Zgłoszenie ze starą pozycją w danych startowych.** C8 ✅ i T-03: w danych startowych jest jedno zgłoszenie `HAZARD` ze starą pozycją, żeby na mapie sztabu było widać okrąg niepewności. MODEL_DANYCH.md, pkt 5: `seed.json` to „lista punktów i ekip”, podpisywana przy budowaniu ze **stałym `ts`**. Do ustalenia:
   - czy `seed.json` zawiera też to zgłoszenie (i stałe pozycje telefonów A, B i C z T-03) i czy jego autorem jest klucz „seed”,
   - jak uzyskać „fix sprzed 14 min” w chwili demo: przy stałym `fixTs` promień `acc + (teraz − fixTs) × 1,4 m/s` rośnie z prawdziwym czasem, więc kilka godzin po zbudowaniu PWA okrąg miałby dziesiątki kilometrów.
3. **Czy `SURVEY` z `injured` jest sam „medyczny” w kolejce.** US-12: „medyczne (`HAZARD` z `SURVEY.injured` oraz sam `SURVEY`, B6)”. MODEL_DANYCH.md, pkt 6, `prioritize`: „medyczne (`HAZARD` z `SURVEY.injured`)”. Jeśli sam `SURVEY` trafi do „reszty”, przy wąskim kanale QR zgłoszenie może przejść bez informacji o rannych. Propozycja: dopisać `SURVEY` z `injured` do „medycznych” w MODEL_DANYCH.md.
4. **Decyzje, na których model już się opiera, a które nie mają wpisu w DECYZJE.md:** B10 (zegar urządzenia), B11 (leki bez prognozy, pole `generator`), B14 (SOS się nie łączą), B15 (ID incydentu = najstarsze zgłoszenie według `(ts, id)`), C6 (QR bez `id`, remis po `id`), C9 (zgłoszenie bez `pos` nie jest łączone). Do potwierdzenia przez osobę od modelu razem z właścicielami (Os. 3 przy B11, B14, B15, C9). Pilne są B15 i C6, bo dotyczą formatu danych.
5. **Klucz „seed” a `.gitignore`.** MODEL_DANYCH.md, pkt 5 i CLAUDE.md: klucz prywatny „seed” leży w repo. `.gitignore` ignoruje `*.pem` i `*-key.pem`, więc klucz zapisany w tym formacie nie trafi do repo (WYKONALNOSC.md, sekcja 8, pkt 5). Trzeba ustalić format i ścieżkę klucza, np. hex w `seed.json` albo wyjątek w `.gitignore`.
- **Powiązane:** HISTORIE_RANNY.md, sekcja 4, „Luki w drodze powrotnej” (pola `mine` i `receipts`) też czekają na tę osobę.
- **Kto:** Os. 1 (model danych) · **Decyzja:** ✅ **(5.12), wpisane do MODEL_DANYCH.md:**
  1. **Opcja a**, z jednym doprecyzowaniem: `Incident` i `SosState` dostają `via` i `receivedAt` najnowszego zdarzenia. Węzeł rozróżnia `ws` (zdarzenie przyszło od autora) i `relay` (przez WebSocket od innego urządzenia, czyli kuriera), porównując `author` z `device` z `hello`. Bez tego zdarzenie przyniesione przez kuriera wyglądałoby na węźle jak „na żywo”. Źródło pozycji zostaje w MVP (C8). US-20 w DEMO pokazuje wiek pozycji i drogę danych.
  2. Zgłoszenia ze starą pozycją **nie ma** w `seed-events.json`. Tworzy je `npm run demo:stale` tuż przed pokazem: klucz „seed”, `ts` = teraz, `fixTs` = teraz − 14 min, opis w `seed.json` (`staleHazard`). Stałe pozycje telefonów A, B i C są w `seed.json` (`demoPhones`) jako konfiguracja trybu demo, a nie zdarzenia.
  3. **Tak.** `SURVEY` z `injured: true` jest „medyczny” w `prioritize`, a `HAZARD`, do którego się odnosi, idzie razem z nim, przed ankietą. Bez zgłoszenia ankieta nie ma pozycji ani kategorii.
  4. B10, B11, B14, B15 (z doprecyzowaniem `(ts, id)`), C6 (`id` poza paczką QR, remis po `id`) i C9 (zgłoszenie bez `pos` nie jest łączone) potwierdzone. Wpisane w polach „Decyzja” tych spraw.
  5. Klucz „seed” to `seed/seed.key`: 64 znaki hex w jednej linii, bez wyjątku w `.gitignore`.
  - `mine` i `receipts` (HISTORIE_RANNY.md, sekcja 4) zostają otwarte: to rezerwa MVP, w DEMO droga powrotna działa tylko przez `ack`. **Aktualizacja (B25):** `mine` wchodzi do DEMO, `receipts` zostaje w MVP.

#### B25. Przebudowa zakresu DEMO po audycie wykonalności (5.12, ~17:00)
Audyt ([WYKONALNOSC.md](WYKONALNOSC.md)) pokazał, że plan się nie mieści (brakuje ≥ 25% czasu), sprzęt demo to 1 telefon będący hotspotem, a kryterium „od zgłoszenia do reakcji” (20%) nie miało nic do pokazania.
- **Kto:** Franek (zlecenie zmian), zmiana kontraktu w pkt 1 **do akceptacji osoby od modelu danych** w PR-ze · **Decyzja:** ✅
1. **Minimalna reakcja w DEMO.** `ASSIGN {ref, team?}` przechodzi do DEMO **bez ekip**: dyspozytor klika „Wyślij pomoc” przy SOS albo incydencie (`ref` = `id` SOS albo `Incident.id`, czyli najstarszego zgłoszenia, B15). `team` wraca w MVP razem z `TEAM`.
   - Migawka `resident` dostaje **`mine`**: status zgłoszeń, których autorem jest urządzenie z `hello` (`received` / `assigned`). Bez danych innych osób. `closed` w MVP (z `CLOSE`).
   - **Reguła statusu dla zgłoszeń scalonych:** `HAZARD` ma status `assigned`, jeśli `ASSIGN` wskazuje **dowolne** zgłoszenie z jego incydentu. SOS ma status `assigned` tylko przy `ASSIGN` na ten SOS (SOS się nie łączą, B14).
   - Zgłoszenie dostarczone przez kuriera: autor zobaczy status przy **własnym** połączeniu z węzłem (`mine` liczony z `author`, nie z tego, kto przyniósł). Przekaz statusu przez kuriera (`receipts`) zostaje w MVP.
   - `Incident` i `SosState` dostają `assigned: boolean` (dashboard pokazuje „pomoc wysłana”).
   - UC-38 i UC-15 przechodzą do DEMO w okrojonych wersjach. Nowe historyjki: **US-21** (sztab wysyła pomoc), **US-22** (mieszkaniec widzi status).
2. **Mapa bez kafelków PMTiles (zamyka B12 „Kafelki”).** Leaflet z jednym obrazkiem dzielnicy (`L.imageOverlay`, PNG z atrybucją OSM) albo, jeśli obrazka nie będzie do 20:00, bez podkładu: ciemne tło i siatka. To samo na telefonie (US-05) i dashboardzie (US-19). Filtr typów (US-06) do MVP.
3. **Jeden telefon w demo.** Role „telefonu A” gra PWA w Chrome na **drugim laptopie** (albo drugi Android, jeśli się znajdzie). QR idzie **laptop → S24** (Chrome na Windows nie ma `BarcodeDetector`). S24 nigdy nie wchodzi w tryb samolotowy: bez internetu = wyłączone dane komórkowe; „poza zasięgiem schronu” = laptop węzła rozłącza Wi-Fi (dashboard działa dalej na `localhost`). Scenariusz demo przepisany w README, USE_CASES i USER_STORIES.
4. **Cięcia** (WYKONALNOSC.md, sekcja 6, poz. 1–4, 6–9; **poz. 5 odrzucona**, bo łamie C8 ✅, więc `LOCATION_UPDATE` zostaje):
   - US-06 (filtr), US-14 (LWW statusu punktu: typ `POINT_STATUS` zostaje, ale bez historyjki i testu konfliktu) i US-20 (szczegóły incydentu: zostaje jednozdaniowy popup markera) → MVP,
   - US-11: zamiast przełącznika „uszkodź” test jednostkowy i log odrzucenia,
   - US-12: samo sortowanie + obcięcie do budżetu bajtów (potrzebne paczce QR, B16), jeden test,
   - UC-25: tylko tekst „N czeka · sync X min temu”,
   - US-10: sam `BarcodeDetector` na S24, bez `jsQR` w Workerze; US-09: bez Wake Lock (nadaje laptop).
5. **Przesunięcia pracy (zmienia B8):** `snapshot()` i `points()` pisze Os. 3 (razem z `incidents`, `sosList`, `forecast`). Klient sync na telefonie (część US-07) robi Os. 2, serwerową część US-07 i `DexieStore` zostawia Os. 1. Dla wyrównania: UC-01 (praca offline PWA, konfiguracja `vite-plugin-pwa` przy szkielecie) przechodzi do Os. 1, a UC-25 (pasek stanu, część ekranu głównego) do Os. 2. Budżet po zmianach: Os. 1 13,5 h, Os. 2 13,5 h, Os. 3 12,5 h (USER_STORIES, „Podsumowanie”).
6. **Nowe zadanie techniczne T-04** (Os. 2): powłoka aplikacji, czyli ekran główny według B9, pasek B19, ustawienia (rola, adres węzła, tryb demo pozycji A/B/C).
7. **Punkty kontrolne:** 18:00 HTTPS i `wss://` na S24, szkielet repo i `core/events.ts` · 20:00 szkic prezentacji (jedna osoba, 30 min) · **00:00** zgłoszenie z telefonu dociera do dashboardu (bez QR) · **00:30** ostatnia decyzja: QR albo tylko wideo · 04:00 scenariusz 1–6 · 09:00 zamrożenie kodu.
- **Ryzyko, które zostaje:** po przebudowie kod to ~40 h na ~36 h realnie dostępnych do 09:00. Zakładamy, że agenci przyspieszą kod szablonowy (podpisy, magazyny, typy). Gdy o 00:30 przepływ nie działa, kolejne cięcia w kolejności: QR w całości (tylko wideo) → US-13 tylko jako test → okrąg niepewności tylko na dashboardzie.

### Decyzje świadomie odłożone
Nie blokują DEMO, ale jury może o nie zapytać:
- **Każdy może zmienić zapasy dowolnego punktu.** Podpis gwarantuje tylko, że nikt nie podmienił treści, a nie że autor miał prawo jej zmienić. Uprawnienia ról (UC-03, UC-55) są w P1. Na pytanie jury odpowiadamy: „tokeny ról w kolejnej wersji”.
- **Sztuczny tłum (atak Sybil).** Każdy może wygenerować wiele kluczy i potwierdzić własny fałszywy alarm (zob. C4).
- **Fałszywy `PROXIMITY_FIX`.** Odbiorca QR podpisuje pozycję innej osoby, więc ktoś mógłby podać nieprawdziwą. Akceptujemy to.
- **Pełny dziennik na każdym telefonie.** Telefony dostają wszystkie zgłoszenia, także cudze SOS, co jest problemem prywatności. Widok zanonimizowany (UC-52) jest w P1. Po przyjęciu B22 telefon trzyma tylko skrzynkę nadawczą i migawkę stanu, a migawka dla mieszkańca może od razu pomijać dane osobowe.

---

## C. Uwagi do podjętych decyzji

Ocena części A i planu. Każda uwaga ma propozycję zmiany do przyjęcia albo odrzucenia.

#### C1. Budżet godzin nie ma zapasu
Przy 3 osobach: 51 h potrzebne przy ~51 h dostępnych, bez rezerwy. Integracja dostała 5 h. Plan zakłada 17 h efektywnej pracy na osobę przez noc.
- **Częściowo przyjęte w `eda3514`:** MVP jest już rezerwą, a nie planem, i jest lista cięcia DEMO.
- **Do rozważenia:** osoba 2 ma 14 h samego DEMO, w tym QR (najbardziej ryzykowny element) i cały interfejs telefonu. Gdy osoba 1 skończy fundament (punkt 16:00), powinna przejąć od niej odbiór QR albo US-03. Zob. też C8.
- **Propozycja:** Os. 1 przejmuje **nadawanie** QR (US-09, 2 h), a nie odbiór. Nadawanie to głównie logika z `core/`: kolejka priorytetów, CBOR, podział na klatki. Odbiór (kamera, pasek postępu) zostaje u Os. 2, która robi cały interfejs telefonu. Razem z C8 Os. 2 zyskuje ~2,5 h.
- **Decyzja:** ✅ **przyjęte (5.12):** Os. 1 robi nadawanie QR (US-09, 2 h), odbiór (US-10) zostaje u Os. 2. Wpisane do A19, US-09, budżetu w USE_CASES, podsumowania USER_STORIES, README i CLAUDE.md.

#### C2. HTTPS: flaga Chrome jako baza, mkcert jako dodatek
Flaga `unsafely-treat-insecure-origin-as-secure` to ~10 min i działa na pewno. mkcert wymaga instalacji certyfikatu CA na każdym telefonie (wymagana blokada ekranu, ostrzeżenia, różnice między wersjami Androida) i kosztuje ~2 h.
- **Propozycja:** odwrócić kolejność z założenia 3: najpierw flaga na wszystkich telefonach demo, mkcert równolegle i tylko wtedy, gdy zadziała przed 16:00.
- **Uzupełnienie:** przyjąć. Przy losowej podsieci hotspotu (B13) flaga jest wręcz koniecznością.
- **Decyzja:** ❌ **odrzucone (5.12), zostaje A5:** `mkcert` jest bazą (certyfikat dla `10.197.44.29` już jest w `certs/`, a B13 ustala hotspot, którego nie wyłączamy), flaga Chrome to zapas.

#### C3. Model wdrożenia „aplikacja z GitHub Pages + węzeł przez `wss://`” ma lukę
Strona z publicznego HTTPS nie dostanie zaufanego certyfikatu dla `192.168.x.x`, a Chrome coraz mocniej blokuje żądania ze stron publicznych do sieci prywatnych (Private Network Access). Jury może o to zapytać.
- **Propozycja:** na slajd: węzeł serwuje aplikację sam (ten sam origin dla strony i `wss://`). W realnym wdrożeniu węzeł ma domenę z certyfikatem wydanym przed kryzysem, np. `schron12.iskra.pl`, wskazującą w sieci lokalnej na węzeł. Poprawić PROPOZYCJE pkt 4.
- **Uzupełnienie:** przyjąć. Na slajd dodatkowo: plakat w schronie z dwoma kodami QR, „połącz z Wi-Fi” i „otwórz ISKRĘ”. Węzeł rozdaje aplikację także tym, którzy nie zainstalowali jej przed kryzysem. To odpowiedź na pytanie „skąd ludzie mają aplikację bez internetu?”.
- **Decyzja:** ✅ **przyjęte (5.12)** razem z uzupełnieniem. Wpisane do PROPOZYCJE pkt 4.

#### C4. Podpisy nie chronią przed sztucznym tłumem (atak Sybil)
Podpis chroni przed *zmianą* cudzego zdarzenia, ale każdy może wygenerować 10 kluczy i potwierdzić własny fałszywy alarm. Wzór „+1 za każde unikalne urządzenie” jest na to bezbronny. README obiecuje, że „nie da się podrobić potwierdzeń”.
- **Propozycja:** w README i na scenie mówić: „podpisy gwarantują, że nikt nie zmieni cudzego zgłoszenia; przed sztucznym tłumem chronią bliskość, tokeny ról i reputacja (plan rozwoju)”.
- **Uzupełnienie:** przyjąć i poprawić zdanie w README od razu, bo jury czyta README jako dokumentację.
- **Decyzja:** ✅ **przyjęte (5.12).** Zdanie w README poprawione.

#### C5. Najważniejszy moment demo jest odroczony
W kroku 2 mówimy „system łączy zgłoszenia”, ale widać to dopiero w kroku 4, bo deduplikację liczy sztab. Jury zapamiętuje to, co widzi.
- **Propozycja:** B8 (ten sam moduł deduplikacji i wiarygodności na telefonie) przenieść do decyzji przed 16:00. Wtedy telefon B od razu pokazuje „to zgłoszenie już istnieje, potwierdziłeś je”.
- **Uzupełnienie:** przyjąć (zob. propozycję w B8). To najlepszy moment demo, więc nie może czekać do kroku 4.
- **Decyzja:** ✅ **przez B22 i B8:** telefon liczy incydenty tym samym kodem z `core/` (`merge(snapshot, outbox)`), więc widzi „to zgłoszenie już istnieje”, jeśli zgłoszenie jest w jego migawce albo skrzynce. Ograniczenie: telefon B bez kontaktu z węzłem nie zna zgłoszenia telefonu A, więc w kroku 2 demo połączenie i tak widać dopiero po kroku 4 (USE_CASES, uwaga pod scenariuszem).

#### C6. Drobne poprawki
| Kwestia | Propozycja | Decyzja |
|---|---|---|
| ID zdarzenia w paczce QR | Nie wysyłać `id`, odbiorca przelicza je z treści: ~32 B mniej na zdarzenie (~18% mniej klatek). | ✅ B24 (MODEL_DANYCH.md, pkt 7) |
| Remis w deduplikacji | Przy identycznym `ts` rozstrzygać po `id`, inaczej wynik może zależeć od kolejności napływu. | ✅ B24 (MODEL_DANYCH.md, pkt 6) |
| Rozmiar mapy | Zmierzyć wagę kafelków dzielnicy (cała paczka idzie przez hotspot przy instalacji). Jeśli to dziesiątki MB, zmniejszyć zakres zoomu. | — (nieaktualne po B25: bez kafelków) |
| Oszczędzanie energii (kryterium 20%) | Ciemny motyw i brak animacji wziąć do DEMO (~0,5 h), resztę UC-46 zostawić w P1. | ✅ B25: ciemny motyw i brak zbędnych animacji w definicji „gotowe” (USER_STORIES) |

**Propozycja:** wszystkie cztery przyjąć. Ciemny motyw w DEMO to tanie punkty za kryterium energii.

#### C7. Połączenie telefonu z laptopem: ryzyka do sprawdzenia w pierwszym teście T-02
| Ryzyko | Co zrobić |
|---|---|
| Android przy Wi-Fi bez internetu wysyła ruch przez dane komórkowe albo rozłącza się z siecią | Na telefonach demo: tryb samolotowy + ręcznie włączone Wi-Fi. Na pytanie „sieć nie ma internetu, pozostać połączonym?” odpowiedzieć „tak” i zaznaczyć „nie pytaj ponownie”. |
| Hotspot Windows nie włącza się, gdy laptop nie ma internetu | Zob. B13. Nie używać Wi-Fi organizatora (izolacja klientów, blokowane porty). |
| Zapora Windows blokuje port serwera Node | Najpierw sprawdzić z telefonu przy obecnym profilu (publicznym): reguły dla `node.exe` obowiązują w profilu publicznym. W razie blokady reguła przychodząca dla portu węzła z profilem „Dowolny”. Nie używać portu 8443 (zajęty przez Dockera). |
| Zmienny adres IP laptopa | Zob. B13. |
| Strona i WebSocket z różnych originów (CORS, mixed content) | Ten sam serwer i port serwuje PWA i `wss://`. |
| `@noble/ed25519` w wersji async używa `crypto.subtle`, którego nie ma poza secure context | W `@noble/ed25519` 3.x ustawić `ed.hashes.sha512 = sha512` (import z `@noble/hashes/sha2.js`) i używać metod synchronicznych; `ed.etc.sha512Sync` to API v2. Sprawdzone spike'iem (WYKONALNOSC.md, S-2). |
| Dane nie są szyfrowane, tylko podpisywane: paczkę QR może odczytać każdy, kto ją sfilmuje | Na demo akceptujemy. Na slajd: dane kryzysowe są współdzielone z założenia; pola prywatne (profil ICE, UC-04) w przyszłości szyfrowane kluczem publicznym sztabu. |

- **Propozycja:** test robi Os. 1 w ramach T-02, przed 16:00, od razu na wszystkich telefonach demo.
- **Decyzja:** kto robi test połączenia: ✅ **Franek** (właściciel S24), przed 18:00 (B25), wynik do `docs/DEMO_SETUP.md`.

#### C8. Niepewna pozycja (dodana w commicie `e7c5202`)
Pomysł jest dobry: okrąg zamiast pinezki uczciwie pokazuje, czego nie wiemy, i dobrze wygląda na mapie sztabu. Trzy rzeczy do ustalenia:
1. **`PROXIMITY_FIX` mówi o pozycji nadawcy paczki, a nie autora SOS.** Kurier C przekazujący SOS telefonu A przez QR albo hotspot daje pozycję C. Fix wolno stosować tylko do zdarzeń, których autorem jest nadawca, i tylko z wiekiem liczonym od chwili przekazania.
2. **Ponowne klastrowanie zmienia skład incydentów.** Zob. B15.
3. **Budżet.** Na demo pozycje pochodzą z danych startowych, więc większość tej funkcji nie będzie widoczna, a kosztuje 1,5 h przy budżecie na styk. Propozycja: w DEMO tylko wzór na promień i okrąg na mapie sztabu. Pytanie „Czy jesteś w tym miejscu?” i `PROXIMITY_FIX` przenieść do MVP. Jeśli chcemy to pokazać, dodać do danych startowych jedno zgłoszenie ze starą pozycją. (USE_CASES ma już uproszczenie US-03 na liście cięcia DEMO.)
- **Uzupełnienie:** przyjąć punkt 3 od razu, a nie dopiero przy cięciu. W DEMO zostaje wzór na promień, okrąg na mapie sztabu i jedno zgłoszenie ze starą pozycją w danych startowych.
- **Decyzja:** ✅ **wersja uproszczona.** W DEMO: wzór na promień, okrąg na mapie sztabu, `LOCATION_UPDATE` i jedno zgłoszenie ze starą pozycją w danych startowych (T-03). Do MVP: pytanie „Czy jesteś w tym miejscu?” (`LOCATION_CONFIRM`) i `PROXIMITY_FIX` z QR i hotspotu, z zasadą z punktu 1 (fix tylko dla zdarzeń autora-nadawcy). Wpisane do B5, założenia 4, UC-05, US-03, US-07, US-10, US-15 i T-03.

#### C9. Deduplikacja (A10) nie działa dla zgłoszeń ze schronu
A10 zakłada, że zgłoszenie powstaje tam, gdzie jest zagrożenie. Dla świadka na ulicy to prawda, ale w schronie, gdzie zbiera się najwięcej zgłoszeń, przestaje działać. Na demo to nie wpływa (pozycje są z danych startowych), ale jury może o to zapytać.
1. **Pozycja zgłoszenia to pozycja schronu, a nie zagrożenia.** Ludzie w schronie zgłaszają to, co widzieli po drodze, a telefon zapisuje pozycję schronu. Trzy różne pożary zgłoszone ze schronu leżą „w promieniu 200 m”, więc A10 robi z nich jeden incydent w złym miejscu. Reguła „niepewna pozycja się nie łączy” nie pomaga, bo pozycja jest dokładna, tylko dotyczy telefonu. `PROXIMITY_FIX` z hotspotu schronu (50 m) jeszcze to pogarsza.
2. **Zgłoszenia ze schronu nie są niezależne.** Dziesięć osób w schronie powtarza tę samą plotkę, więc wynik to +10 i „zweryfikowane”, choć źródło jest jedno. UC-27 zakłada, że różne urządzenia to różni świadkowie.
3. **Okno 30 min tnie trwałe zagrożenia.** Zalanie czy blokada drogi trwają godzinami, a zgłoszenia przychodzą falami, gdy kurier dotrze do schronu. Przerwa dłuższa niż 30 min tworzy nowy incydent dla tej samej ulicy.

| Problem | Propozycja | Kiedy | Decyzja |
|---|---|---|---|
| Pozycja schronu w zgłoszeniu | `PROXIMITY_FIX` stosować tylko do `SOS` (gdzie jest osoba), nigdy do `HAZARD` (gdzie jest zagrożenie). | DEMO, jedna linijka | ✅ B25 (zasada obowiązuje, gdy `PROXIMITY_FIX` wejdzie z MVP) |
| Zgłoszenie „z pamięci” | `HAZARD` bierze tylko świeży fix GPS (< 2 min). Bez niego zgłoszenie dostaje „miejsce nieznane” i nie jest łączone. Wskazanie miejsca na mapie (UC-11) zostaje w P1. | DEMO, ~0,5 h | ✅ B24: w modelu `HAZARD` bez `pos` nie jest łączony (MODEL_DANYCH.md, pkt 3); próg 2 min ustawia Os. 2 w US-03 |
| Plotka powtarzana w schronie | Zgłoszenia z urządzeń połączonych w chwili zgłoszenia z tym samym węzłem liczyć jako jedno źródło. | P1; na slajd jako znane ograniczenie | ✅ B25: P1, na slajd |
| Trwałe zagrożenia | Okno zależne od kategorii: pożar 30 min; zalanie, zawalenie, blokada drogi np. 6 h. | DEMO, stała w kodzie | ✅ B25: `fire`, `gas`, `accident` 30 min; `flood`, `collapse`, `roadblock` 6 h |

- **Uwaga:** próg „ostatnio widziany” to 15 min (A6, USE_CASES założenie 4, US-03, US-19). Okno deduplikacji w A10 to osobny parametr i nadal wynosi 30 min.
- **Kto:** Os. 3 (deduplikacja) + Os. 2 (pozycja zgłoszenia) · **Decyzja:** ✅ **przyjęte (5.12, B25)** według kolumny „Decyzja” w tabeli. Wpisane do UC-26 i US-15.

---

## Następne kroki
- [ ] Wpisać decyzje do USE_CASES.md, USER_STORIES.md i PROPOZYCJE.md.
- [ ] Punkt kontrolny **16:00**: szkielet repo (B20), HTTPS + `wss://` na telefonie, format zdarzenia ustalony (B5, `core/events.ts`), sieć demo ustalona (B13), decyzja o `core/` dla deduplikacji (B8, C5), decyzja o podziale danych telefon / węzeł (B22).
