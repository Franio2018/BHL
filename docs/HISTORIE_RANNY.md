# Historyjki osoby rannej i przepływ danych (ISKRA)

> Przepisana wersja dokumentu z wersji 1 (tag `v1-pwa`, ostatnio gałąź `docs/przebudowa-demo`). Tamta wersja opisywała PWA, animowany QR i skrzynkę nadawczą (B22). Ta opisuje **ISKRĘ**: torbę, plotkę przez Nearby, `NODE_ACK`, `ASSIGN`, migawkę i drabinę kanałów.
>
> **Ten plik niczego nie rozstrzyga.** Źródła prawdy: [MODEL_DANYCH.md](MODEL_DANYCH.md) → [PROTOKOL_MESH.md](PROTOKOL_MESH.md) → [DECYZJE.md](DECYZJE.md) → [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md), [ARCHITEKTURA.md](ARCHITEKTURA.md) pkt 5, [PLAN.md](PLAN.md). Przywrócenie dokumentu z wersji 1 wymaga decyzji zespołu (CLAUDE.md). Nowe ryzyka (sekcja 4) i sprzeczności (sekcja 5) są propozycjami do decyzji.
>
> Stan na 5.12.2026 wieczorem: `main` @ `5a0b76a` (spike S-1 z ponownym szukaniem po rozłączeniu). Dwa Androidy (Galaxy S24, Galaxy A3 z Androidem 7.0), na hackathon obowiązuje **wersja minimalna** z PLAN.md, pkt 0.

## Cztery sytuacje

|  | **GPS działa** | **Brak GPS** (budynek, piwnica, brak zgody, GPS wyłączony) |
|---|---|---|
| **Może nacisnąć SOS** (przytomna, ma telefon z ISKRĄ) | **A**: najprostszy przypadek | **B**: SOS działa, ale nie wiadomo dokładnie gdzie |
| **Nie może zgłosić** (nieprzytomna, uwięziona, telefon zniszczony lub rozładowany, nie ma aplikacji) | **C**: pomóc mogą tylko inni ludzie albo „ślady” w systemie | **D**: najtrudniejszy przypadek |

---

## 1. Historyjki R-01…R-20 po zmianie projektu

Treść historyjek („Jako ranny chcę…”) jest w wersji 1. Tu tylko to, co się zmieniło. Etapy według [PLAN.md](PLAN.md); **Hack** = wersja minimalna na 6.12.

| # | Historyjka | Co się zmieniło względem PWA | Etap / Hack |
|---|---|---|---|
| R-01 | SOS jednym przytrzymaniem | Bez zmian: przytrzymanie 2 s, „Cofnij (5)” (N-04). | E1 / ✅ |
| R-02 | SOS jak najszybciej | Skrót z manifestu PWA znika. Natywnie: skrót aplikacji („App Shortcut”) i ekran główny z SOS na ⅓ ekranu. Ekran blokady: tylko systemowe SOS Androida. | E6 / ❌ |
| R-03 | Stan bez pisania | Ankieta po SOS jako osobne `SURVEY` (INTERFEJS.md pkt 3). | E1 / częściowo |
| R-04 | Wiem, co się dzieje z moim SOS | Nowe etapy: „zapisane” → „przekazano N telefonom” → „✓ Sztab otrzymał” (`NODE_ACK`) → „🚑 Ekipa w drodze” (`ASSIGN`) → „zamknięte” (`CLOSE`). W wersji minimalnej ✓ i 🚑 widzi tylko telefon, który sam dotarł do węzła (sekcja 2, krok 9). | E2–E3 / częściowo |
| R-05 | Telefon wytrzyma | Zastąpione trybami pracy (PROTOKOL_MESH.md pkt 5) i harmonogramem drabiny (DALEKI_ZASIEG.md pkt 0). | E2 / ❌ (ekran nie gaśnie) |
| R-06 | Mój SOS zabierze każdy, kto mnie mija | **QR usunięty** (A8). Zastępuje go **latarnia BLE** (N-21, N-22): przechodzień z ISKRĄ zabiera SOS bez dotykania telefonu. Osoba **bez** ISKRY nie może już nic przenieść; zostaje 112 i pozycja do podyktowania. | E5 / slajd |
| R-07 | „Jestem tutaj”: dźwięk i światło | Bez zmian, nie ma w FUNKCJE.md. Natywnie da się to zrobić także przy zgaszonym ekranie. | brak / ❌ |
| R-08 | Mój stan się zmienił | „Jestem bezpieczny” = `CLOSE {reason: safe}`. „Jest gorzej” nie ma typu zdarzenia: wymaga decyzji (np. nowe `SURVEY`). | E1 / częściowo |
| R-09 | „Nadal czekam” | `HEARTBEAT` (E6). Docelowo działa w `MeshService` w tle, bez Wake Locka. | E6 / ❌ |
| R-10 | SOS nie czeka na GPS | `noLocation`, potem `LOCATION_UPDATE` (N-04). | E1 / ✅ |
| R-11 | Adres i piętro | Nadal brak pola w `d`. Każde nowe pole w `SOS` trzeba sprawdzić testem rozmiaru (≤ 220 B). | brak / ❌ |
| R-12 | „Czy jesteś w tym miejscu?” | **`LOCATION_CONFIRM` nie istnieje** w tabeli typów (MODEL_DANYCH.md pkt 3). Historyjka bez pokrycia. | brak / ❌ |
| R-13 | Brak zgody na lokalizację | SOS wychodzi z `noLocation`. **Nowe ryzyko:** na Androidzie ≤ 11 Nearby wymaga zgody na lokalizację, więc odmowa może wyłączyć cały mesh (R-D3). | E1 / do sprawdzenia w S-1 |
| R-14 | Świadek zgłasza za mnie | „Zgłaszam → Wypadek → Są ranni” (`HAZARD` + `SURVEY {injured}`), krok 1–2 demo. | E1 / ✅ |
| R-15 | Dane medyczne | Bez kodu: „Informacje alarmowe” w Androidzie. Bez zmian. | — |
| R-16 | Sztab widzi brak odpowiedzi | Zależy od R-09 (`HEARTBEAT`). | E6 / ❌ |
| R-17 | Bliscy zgłaszają brak kontaktu | Bez zmian, sprawa prywatności. Teraz ostatni ślad to też `PROXIMITY_FIX` z latarni. | P1 / ❌ |
| R-18 | Ktoś bez ISKRY | Tylko przez świadka (R-14). | — |
| R-19 | Ekipa potwierdza, że mnie znalazła | Na razie „Zamknij” na dashboardzie (`CLOSE resolved` od węzła). `TASK_STATUS` w E6. | E3 / ✅ (dashboard) |
| R-20 | Wykrycie upadku | Odrzucone. Natywnie technicznie możliwe, ale fałszywe alarmy zostają. | ❌ |

---

## 2. R-21 · Przepływ danych: od zgłoszenia do dyspozytora i z powrotem

`A, B, C, D` · E1–E3 · **Hack: kroki 1–7, 9–10; krok 8 i 11 z rezerwy (N-10, N-14)**

**Jako** ranny **chcę**, żeby moje zgłoszenie dotarło do dyspozytora każdą dostępną drogą, bez zgubienia, podwojenia ani podrobienia, a odpowiedź wróciła do mnie, **aby** pomoc przyszła i żebym wiedział, że przyjdzie.

**Co się zmieniło względem wersji 1:**
- Telefon ma **torbę**, a nie skrzynkę nadawczą: niesie własne **i cudze** zdarzenia, aż przyjdzie `NODE_ACK`. Kurier nie musi nic robić: każdy telefon z ISKRĄ jest kurierem (UC-20 wbudowane w protokół).
- Przekazanie jest **automatyczne przez radio** (Nearby, plotka `hello` / `have` / `want` / `events`), bez skanowania QR.
- Format na łączu to **CBOR**, `id` = SHA-256 bajtów `body`, podpis nad `id`. Pośrednik przechowuje i wysyła **te same bajty** (`raw`).
- Droga powrotna **istnieje**: `NODE_ACK`, `ASSIGN` i migawka są podpisane przez zaufany węzeł, więc płyną przez mesh jak zwykłe zdarzenia. Luki „`mine`” i „`receipts`” z wersji 1 są zamknięte.

### Diagram (demo na 2 telefony, SCENARIUSZE.md pkt 3)

```mermaid
sequenceDiagram
    autonumber
    participant A as Telefon A (ranny / świadek)
    participant B as Telefon B (sąsiad)
    participant W as Węzeł (laptop, :5080)
    participant D as Dashboard sztabu

    A->>A: Przytrzymanie 2 s: SOS (CBOR, id = SHA-256(body), podpis Ed25519)
    A->>A: Zapis w torbie (own, holdUntil = teraz + 5 s), potem ekran „Cofnij (5)”
    Note over A: Przez 5 s nic nie wychodzi z telefonu
    A->>A: Po 5 s: tryb aktywny, SURVEY i LOCATION_UPDATE z ref do SOS
    A->>B: Nearby: hello, have [id8…]
    B->>A: want [id8…]
    A->>B: events [[raw, hops=1]…] (SOS pierwsze)
    B->>B: Ingest: rozmiar, id, podpis, ts, limity → torba (via=mesh, hops=1)
    Note over B: B przechodzi w tryb aktywny na 10 min i rozsyła dalej (plotka gorliwa)
    B->>W: POST /api/sync {role, items: [raw…], snaps}
    W->>W: Weryfikacja, INSERT do SQLite (id = klucz główny), NODE_ACK podpisany kluczem węzła
    W-->>B: {acks: [NODE_ACK], snap, out: [ASSIGN…]}
    B->>B: Cudze zdarzenia → nagrobek 48 h, usunięte z torby
    W->>D: WebSocket: migawka staff (< 2 s)
    D->>W: „Wyślij pomoc” → {t: 'assign', ref, team}
    W->>W: ASSIGN {ref, team, also≤2} podpisany kluczem węzła
    B->>W: kolejny /api/sync (co 10 s w sieci węzła)
    W-->>B: out: [ASSIGN]
    B->>A: (rezerwa N-10) Nearby: events [NODE_ACK, ASSIGN]
    A->>A: Ingest: zaufany węzeł → „✓ Sztab otrzymał”, „🚑 Ekipa w drodze”
```

### Kroki szczegółowo

| # | Gdzie | Co się dzieje | Dane | Co widzi ranny | Hack |
|---|---|---|---|---|---|
| 1 | Telefon A | Przytrzymanie 2 s tworzy `SOS`. Pozycja: fix albo `noLocation`. Bateria z `BatteryManager`. | `body = {v:1, t:2, a, ts, d:{pos?, noLocation?, battery?, ch?}}`, `Wire = [body, sig]`, ~190 B | pierścień, wibracja | ✅ |
| 2 | Telefon A | Zapis do torby **przed** pokazaniem sukcesu, z `holdUntil = teraz + 5 s`. SOS i własne zdarzenia nigdy nie wypadają przez limit torby. | wiersz `bag` (`own=1`, `via=self`, `hops=0`, `expiresAt=null`) | „Cofnij (5)” | ✅ (torba w Dexie zamiast Room) |
| 3 | Telefon A | Po 5 s: ankieta (`SURVEY`, każda odpowiedź osobno), `LOCATION_UPDATE` po lepszym fixie. Scheduler przechodzi w tryb aktywny. Jeśli jest sieć węzła albo internet: od razu `/api/sync` (krok 6). | `SURVEY {ref, injured?, people?, what?}` | ekran czekania ze stanem kanałów | ✅ (bez trybów, ekran stale włączony) |
| 4 | A ↔ B | Sesja plotki przez Nearby: `hello` → `have` (krótkie id w kolejności `prioritize`) → `want` → `events`. Nowe zdarzenia idą od razu do wszystkich połączonych (plotka gorliwa). | ramki CBOR, `events.items = [[raw, hops]…]`, ≤ 30 KB na ramkę | „przekazano 1 telefonowi” | ✅ (sesja w TS, cienka wtyczka `Nearby`) |
| 5 | Telefon B | `Ingest`: rozmiar ≤ 1024 B, `id` z otrzymanych bajtów, nagrobek?, duplikat?, podpis, `ts ≤ teraz + 5 min`, zaufanie, limity autora (60/h, 5 SOS/h). Zapis w torbie, `SURVEY.injured` podnosi priorytet. Telefon B sam przechodzi w tryb aktywny na 10 min. | wiersz `bag` (`via=mesh`, `hops=1`) | — (na B: wypadek na mapie z „📡 z sieci telefonów”) | ✅ |
| 6 | B → węzeł | B łączy się z Wi-Fi węzła. `POST /api/sync` z całą torbą do rozsyłania (własne i cudze), **bez** zdarzeń zaufanych węzłów. | `{role, items:[raw…], snaps:[[node8, gen]…]}`, ≤ 256 KB | — | ✅ (adres węzła na sztywno, bez mDNS) |
| 7 | Węzeł | Weryfikacja (też schemat `d`), `INSERT` do `events` (duplikat odrzuca klucz główny), odrzucenia do `rejects`. `NODE_ACK` dla nowych `id`, dla już potwierdzonych **ten sam** `raw` `NODE_ACK` (tabela `acks`). Przeliczenie migawki. | `{acks:[raw NODE_ACK], reject:[[id8, powód]], snap?, out:[raw ASSIGN…]}` | na B: „✓ dotarło do sztabu” | ✅ |
| 8 | Telefon B | `NODE_ACK` przez `Ingest`: cudze zdarzenia z torby → nagrobek 48 h, własne → `deliveredAt`. `NODE_ACK` zostaje w torbie (48 h), żeby zanieść je dalej. | `tombstone(id8, until)` | — | ⚠️ w wersji minimalnej B czyści torbę, ale nie niesie `NODE_ACK` dalej |
| 9 | Węzeł → dashboard | Migawka `staff` przez WebSocket w < 2 s. SOS nigdy nie są łączone (`sosList`), zgłoszenia `HAZARD` tak (`incidents`, 200 m, okno kategorii). Przy pozycji: kanał (`via`), przeskoki, wiek pozycji. | `SignedSnapshot` `view: staff` | — | ✅ |
| 10 | Dashboard → węzeł → B | „Wyślij pomoc”: dashboard prosi węzeł, węzeł tworzy `ASSIGN {ref, team, also≤2}` swoim kluczem. B dostaje go w `out` przy najbliższym `/api/sync` (co 10 s). | `ASSIGN` ~209 B | na B (autor zgłoszenia w `ref`/`also`): „🚑 Ekipa w drodze” | ✅ |
| 11 | B → A (mesh) | B wraca do A. Plotka przenosi `NODE_ACK`, `ASSIGN` i migawkę `resident`. A przyjmuje je tylko od klucza z `seed/nodes.json`. | ramki `events`, `snap` | na A: „✓ Sztab otrzymał (14:02)”, „🚑 Ekipa w drodze (14:07)” | ⚠️ rezerwa (N-10, N-14) |

### Gwarancje i ich granice

| Gwarancja | Jak zapewniona | Granica |
|---|---|---|
| **Nic nie ginie po drodze** | Zdarzenie jest w torbie każdego, kto je niesie, aż do `NODE_ACK`. SOS nie ma TTL i nie wypada przez limit. Ranny niczego nie usuwa sam. | Telefon zniszczony **zanim** SOS wyjdzie choć raz (5 s „Cofnij” + czas do pierwszego sąsiada) = zgłoszenie przepada. `HAZARD` bez potwierdzenia znika po 24 h. |
| **Nic się nie podwaja** | `id` = hash bajtów. To samo SOS z trzech stron to jeden wiersz w torbie i w SQLite. | — |
| **Nikt nie zmieni treści** | Podpis sprawdzany przy każdym przyjęciu, na każdym telefonie i na węźle. Pośrednik nie koduje ponownie. | Nie chroni przed fałszywymi zgłoszeniami z nowych kluczy (Sybil). |
| **Nikt nie uciszy SOS** | `NODE_ACK`, `ASSIGN`, `CLOSE resolved` i migawka tylko od zaufanego węzła; `CLOSE` poza tym tylko od autora `ref`. | Jeden klucz węzła na wszystko, bez odwołania do E6 (R-C1). |
| **Najważniejsze idzie pierwsze** | `prioritize` w `have`, `events`, `/api/sync`; na LoRa, SMS i latarni tylko klasa 0–1. | Klasa 0–1 wycina ankietę bez rannych (R-E2). |
| **Przerwanie w połowie nic nie psuje** | Sesja plotki i `/api/sync` są idempotentne; zapis na węźle w transakcji. | — |
| **Ranny wie, co się dzieje** | Status z torby (`deliveredAt`) i z `ASSIGN`, przez dowolny kanał. | W wersji minimalnej tylko telefon, który sam był przy węźle (R-B1). |

### Kryteria akceptacji
- [ ] **Bezpośrednio (A w sieci węzła):** od końca „Cofnij” do SOS na dashboardzie < 5 s; SOS na A ma `deliveredAt`.
- [ ] **Przez sąsiada (A bez sieci):** SOS z A jest na B w ≤ 20 s (N-08), a po wejściu B do sieci węzła na dashboardzie w ≤ 10 s. A nadal ma SOS w torbie bez `deliveredAt`.
- [ ] To samo SOS oddane przez A i B daje **jeden** wiersz w SQLite i **jeden** wpis na dashboardzie, z najmniejszą liczbą przeskoków.
- [ ] Zmieniony bajt, fałszywy `NODE_ACK` i fałszywy `ASSIGN` są odrzucone na pierwszym telefonie i na węźle, widoczne w licznikach (T-FORGE).
- [ ] Restart węzła w trakcie demo nie gubi zdarzeń.
- [ ] „Wyślij pomoc” → „🚑 Ekipa w drodze” na B w ≤ 15 s (sync co 10 s).
- [ ] *(rezerwa)* Po powrocie B do A: na A „✓” i „🚑”, a B przestaje nieść SOS A (licznik „niosę” spada).

---

## 3. Drogi informacji

### Mapa dróg

```mermaid
flowchart LR
    P([Poszkodowany])
    S([Świadek])
    T1[Telefon z ISKRĄ]
    T2[Kolejny telefon]
    X[Przechodzień / kierowca z ISKRĄ]
    L[Moduł LoRa poszkodowanego]
    G[Bramka LoRa przy węźle]
    B[Bramka SMS]
    W[Węzeł lokalny]
    I[Węzeł w internecie]
    D([Dyspozytor])
    E{{112 głosowo, poza ISKRĄ}}

    P -- "1 · internet" --> I
    P -- "2 · Wi-Fi węzła" --> W
    P -- "3 · mesh (Nearby)" --> T1
    T1 -- "plotka" --> T2
    T1 -- "Wi-Fi / internet" --> W
    T2 -- "Wi-Fi / internet" --> W
    P -- "4 · LoRa (BLE do modułu)" --> L
    L -- "km" --> G
    G -- "/api/ingest" --> W
    P -- "5 · SMS (też satelita operatora)" --> B
    B -- "NodeLink" --> W
    P -- "6 · latarnia BLE" --> X
    X -- "później: Wi-Fi / internet / mesh" --> W
    S -- "7 · zgłasza za poszkodowanego, drogi 1–6" --> T1
    W --> D
    I -. "węzeł ↔ węzeł (E6)" .-> W
    P -. "8 · jeśli działa sieć głosowa" .-> E
```

### Drogi od poszkodowanego do dyspozytora

| # | Droga | Kiedy działa | Opóźnienie | Co przenosi | Status |
|---|---|---|---|---|---|
| 1 | **Internet** (`NodeLink`, HTTPS) | jest zasięg danych | sekundy | całą torbę | slajd (O-7: bez VPS na demo) |
| 2 | **Wi-Fi węzła** (`NodeLink`, HTTP, mDNS albo adres z plakatu) | w schronie / przy laptopie | sekundy (sync co 10 s) | całą torbę | ✅ Hack (adres na sztywno) |
| 3 | **Mesh** (Nearby, plotka) | inny telefon z ISKRĄ w 10–100 m | kilka–kilkadziesiąt s na przeskok; łańcuch = suma odcinków i czasu, w którym ktoś niesie | całą torbę, każdy typ | ✅ Hack (2 telefony) |
| 4 | **LoRa** (Meshtastic, `PRIVATE_APP`) | poszkodowany ma moduł sparowany przez BLE | sekundy–minuty, powtórka co 5 min | tylko klasa 0–1, 1 zdarzenie = 1 pakiet ≤ 220 B | E4, slajd (brak modułów) |
| 5 | **SMS** (`ISK1` + base64url, 2 części) | choć śladowy zasięg komórkowy | sekundy–minuty, co 10 min, maks. 6× | tylko klasa 0–1 | E4, slajd |
| 6 | **Latarnia BLE** (ogłoszenia rozszerzone, Coded PHY) | ktoś z ISKRĄ przejdzie / przejedzie w kilkaset m | minuty–godziny (czekanie na przechodnia + jego droga do sieci) | **tylko samo `SOS`** (bez `SURVEY`, `LOCATION_UPDATE`); na Androidzie < 8 i bez BT 5 tylko 8 B krótkiego id | E5, slajd; A3 nie nadaje |
| 7 | **Świadek** („Zgłaszam → Są ranni”) | poszkodowany nie może sam (C, D) | jak drogi 1–6 | `HAZARD` + `SURVEY` świadka | ✅ Hack |
| 8 | **112** | działa sieć głosowa | natychmiast | pozycja do podyktowania | przycisk zawsze widoczny |

Drogi działają **równolegle** do `NODE_ACK` (DALEKI_ZASIEG.md pkt 0). To samo SOS z kilku dróg to jedno zdarzenie; dyspozytor widzi wszystkie kanały w `via`.

### Co dostaje dyspozytor (zależnie od drogi)

Teraz każde zdarzenie jest **tym samym podpisanym `Wire`** na każdej drodze, więc jakość nie zależy od kanału, tylko od tego, **które zdarzenia** kanał przenosi.

| Informacja | 1–3 Internet, Wi-Fi, mesh | 4–5 LoRa, SMS | 6 Latarnia | 7 Świadek |
|---|---|---|---|---|
| Że ktoś potrzebuje pomocy (SOS, czas) | ✅ | ✅ | ✅ (31 B: dopiero po sesji mesh) | ✅ |
| Pozycja z dokładnością i wiekiem | ✅ + każdy `LOCATION_UPDATE` | ✅ (`LOCATION_UPDATE` dziedziczy klasę 0) | ✅ z chwili SOS + (E6) `PROXIMITY_FIX` przechodnia ±300 m | pozycja świadka |
| Ankieta: ranny, ile osób, co się stało | ✅ | ⚠️ tylko `SURVEY {injured: true}`; „ile osób” bez rannych to klasa 2 i **nie idzie** | ❌ | „są ranni” |
| Bateria | ✅ | ✅ | ✅ z chwili SOS | ❌ |
| „Jestem bezpieczny” (`CLOSE safe`) | ✅ | ✅ (klasa 1) | ❌ | ❌ |
| Sygnał życia (`HEARTBEAT`, E6) | ✅ | ❌ (klasa > 1) | ❌ | ❌ |
| Droga i wiek informacji (`via`, `hops`, `receivedAt`, `ts`) | ✅ | ✅ | ✅ | ✅ |
| Podpis | ✅ | ✅ | ✅ | ✅ (podpis świadka) |

**Najważniejsza różnica:** drogi 1–3 dają **obraz na bieżąco** (każde nowe zdarzenie rannego), drogi 4–6 dają **SOS i najważniejsze zmiany**, a latarnia tylko **jedno zdjęcie z chwili SOS**. Dashboard musi pokazać wiek: „pozycja sprzed 47 min, przez latarnię”.

### Drogi z powrotem: od dyspozytora do poszkodowanego

| Droga | Co dociera | Realność |
|---|---|---|
| **Internet / Wi-Fi węzła** | `NODE_ACK` (w odpowiedzi), `ASSIGN` (`out`), migawka | od razu, jeśli poszkodowany sam jest w sieci |
| **Mesh** | `NODE_ACK`, `ASSIGN`, migawka `resident` plotką, aż trafią na telefon autora | działa, jeśli ktoś z ISKRĄ wraca od węzła w stronę poszkodowanego. Nikt nie kieruje „kurierów” do konkretnej osoby. **Hack: rezerwa.** |
| **LoRa** | `NODE_ACK` i `ASSIGN` z bramki | tylko dla SOS, które przyszło przez LoRa (DALEKI_ZASIEG.md pkt 3) |
| **SMS** | tekst „ISKRA: ekipa w drodze…” + `ISK1` z `NODE_ACK` / `ASSIGN` | tylko dla SOS, które przyszło SMS-em; najlepsza droga, gdy jest GSM |
| **Latarnia** | **nic**: latarnia tylko nadaje | odpowiedź przychodzi meshem, gdy ktoś zbliży się na zasięg Nearby (tryb latarni nadal szuka) |
| **Migawka** | pole `acked` (≤ 500 id) i `assigned` incydentów | inni zgłaszający ten sam incydent (poza 2 w `also`) dowiadują się tylko z migawki |

**Uczciwy wniosek:** droga powrotna jest nadal **słabsza** niż droga do sztabu, ale teraz jest tym samym mechanizmem (podpisane zdarzenie w torbie), a nie osobnym protokołem. Status na telefonie nie może sugerować, że ktoś wie o zgłoszeniu, dopóki nie wróci `NODE_ACK`.

### Co wie poszkodowany (na swoim telefonie)

| Status | Kiedy | Skąd | Pewność |
|---|---|---|---|
| 📱 Zapisane | od razu | torba (`own`) | pewne |
| ↩️ Cofnij (5) | 0–5 s | `holdUntil` | nic nie wyszło |
| 🤝 Przekazano N telefonom | po każdej udanej ramce `events` | licznik sesji Nearby | pewne, że dane opuściły telefon; **nie** że dotrą |
| ✅ Sztab otrzymał (godzina) | `NODE_ACK` z dowolnej drogi albo `acked` w migawce | `deliveredAt` | pewne |
| 🚑 Ekipa w drodze (ekipa, godzina) | `ASSIGN` z `ref`/`also` = moje zdarzenie albo `assigned` incydentu z migawki | `assignments()`, `merge()` | pewne, z opóźnieniem |
| ✔️ Zamknięte | `CLOSE resolved` od węzła albo własne `CLOSE safe` | `sosList()`, `merge()` | pewne |
| ⏳ Nie wiemy, czy dotarło | między „przekazano” a `NODE_ACK` | — | ekran czekania: stan kanałów, przycisk 112, pozycja do podyktowania |

---

## 4. Ryzyka przepływu danych

Ryzyka z [PLAN.md](PLAN.md) pkt 0.4 i 7 oraz z [PRZEGLAD_SPOJNOSCI.md](PRZEGLAD_SPOJNOSCI.md) są tu tylko wtedy, gdy dotyczą drogi danych; **nowe** są oznaczone 🆕. Kolumna **Demo** mówi, czy ryzyko może zepsuć jutrzejszy scenariusz (SCENARIUSZE.md pkt 3).

### 4.1 Pięć najważniejszych na 6.12

| # | Ryzyko | Skutek na scenie | Co robimy | Kto |
|---|---|---|---|---|
| 1 | 🆕 **Zegar telefonu** (R-A4). Telefon w trybie samolotowym nie ma NTP. Galaxy A3 po rozładowaniu może mieć zły czas. | Zegar **do przodu** > 5 min: wszystkie jego zdarzenia odrzucane na B i na węźle („`ts` w przyszłości”). Zegar **do tyłu**: zgłoszenia A i B nie łączą się w incydent (okno 30 min), brak „zweryfikowany”. | Przed demo ustawić czas automatyczny z sieci na obu telefonach. Węzeł zwraca swój czas w `/api/sync`, telefon pokazuje ostrzeżenie przy różnicy > 1 min. | Os. 1 + Os. 3 |
| 2 | **Nearby nie łączy się ponownie** po oddaleniu (S-1, commit `946fe28`). | Krok 5 demo (B wraca do A) się nie uda. | Przenieść poprawkę ze spike'a do wtyczki `Nearby`: restart szukania po rozłączeniu i co 15 s bez sąsiadów. | Os. 2 |
| 3 | **Nearby przełącza się na Wi-Fi Direct / hotspot** i zrywa połączenie B z Wi-Fi węzła (PRZEGLAD_SPOJNOSCI.md). | Krok 3: B nie oddaje torby, dashboard pusty. | Sprawdzić w S-1; jeśli zrywa: przed `/api/sync` zatrzymać Nearby, a po nim wznowić. Zapas: węzeł jako hotspot na laptopie, B łączy się po zakończeniu sesji. | Os. 2 |
| 4 | **Droga powrotna do A tylko z rezerwy** (R-B1). | A nie zobaczy „✓” ani „🚑”, a jury zapyta „skąd ranny wie?”. | Na scenie pokazać B (autor drugiego zgłoszenia) jako odbiorcę „🚑”. Ekran A uczciwie: „przekazano 1 telefonowi, czekamy na potwierdzenie”. N-10 jako pierwsza rzecz po 04:00. | Os. 3 |
| 5 | **Galaxy A3 (Android 7.0, 2016)**: stare Usługi Google Play, wolny Bluetooth, brak BT 5 (R-D1). | Brak drugiego telefonu = brak meshu na scenie. | S-1 na A3 dziś; jeśli nie przejdzie: plan awaryjny (PLAN.md 0.5). Wideo zapasowe zaraz po pierwszym udanym przejściu. | Os. 2 |

### 4.2 A · Dostarczenie do sztabu

| # | Ryzyko | Skutek | Co robimy |
|---|---|---|---|
| R-A1 | Telefon zniszczony albo rozładowany, zanim SOS wyjdzie choć raz (5 s „Cofnij” + czas do pierwszego sąsiada). | SOS przepada, nikt o nim nie wie. | Bez zmian z wersji 1, nie do usunięcia. Krótkie „Cofnij”, plotka gorliwa od razu po 5 s, latarnia po 2 min. Na slajdzie wprost. |
| R-A2 | Wersja minimalna działa tylko przy **włączonym ekranie** (WebView, `keepAwake`). | Telefon w kieszeni niczego nie przekazuje; „telefon jest przekaźnikiem” działa tylko na scenie. | Uczciwie na slajdzie: `MeshService` w tle to następny krok (P3). Nie mówić „działa w kieszeni”. |
| R-A3 | 🆕 Torba w **IndexedDB w WebView** (wersja minimalna). Android może wyczyścić dane WebView przy braku miejsca, a użytkownik przez „Wyczyść dane”. | Utrata niesionych cudzych SOS i własnego klucza (nowy autor = nowe `id`, stary SOS już nie jest „mój”). | `navigator.storage.persist()`; klucz też w `@capacitor/preferences`. W pełnym planie Room + Keystore (N-02, N-03). |
| R-A4 | 🆕 Zegar (zob. 4.1, nr 1). | Odrzucenia i brak łączenia. | jw. W pełnym planie: `ts` z zegara po synchronizacji z węzłem, jeśli dostępny. |
| R-A5 | Torby się nie zrównują (odrzucenie, eksmisja), więc skróty w `endpointInfo` zawsze różne (PRZEGLAD_SPOJNOSCI.md). | Ponowne łączenie co 60 s bez końca, bateria. | Pamięć „już oferowane temu sąsiadowi”. |
| R-A6 | Po 48 h nagrobki wygasają, a dostarczone zgłoszenia mogą znowu trafić do `have` (PRZEGLAD_SPOJNOSCI.md). | Stare zgłoszenia krążą i wracają do węzła. | „Do rozsyłania” = bez `deliveredAt` i po `holdUntil`; węzeł i tak deduplikuje. |
| R-A7 | Migawka (do 24 KB) nie przechodzi przez `Ingest` (limit 1024 B). | Migawka przez mesh odrzucana. | Osobna ścieżka `acceptSnapshot` z tym samym sprawdzeniem zaufania. |
| R-A8 | 🆕 **Zajęte miejsca w Nearby.** Auto-akceptacja + limit 4 połączeń: telefon, który się łączy i rozmawia (albo kilka takich), zajmuje wszystkie miejsca. | Pokój odcięty od świadka (DoS bez łamania podpisów). | Rozłączać sąsiada po N odrzuconych zdarzeniach i po 15 s bez nowych danych; kolejka oczekujących z rotacją. Pomiar w S-2. |
| R-A9 | Spam SOS z wielu kluczy (Sybil): SOS nie wypada z torby, a cudze niepotwierdzone SOS trzyma tryb aktywny (PRZEGLAD_SPOJNOSCI.md). | Zapchane torby (1 MB), rozładowane baterie w całej okolicy. | Okno 10 min trybu aktywnego także dla cudzych SOS; limit cudzych SOS w torbie (np. 50, najstarsze od niezaufanych wypadają). Zmiana P9: do decyzji. |

### 4.3 B · Droga powrotna

| # | Ryzyko | Skutek | Co robimy |
|---|---|---|---|
| R-B1 | Wersja minimalna: węzeł odpowiada tylko telefonowi, który do niego dotarł. | Poszkodowany bez sieci nie dowie się o pomocy. | 4.1, nr 4. |
| R-B2 | `also` ≤ 2: pozostali zgłaszający dowiadują się o `ASSIGN` tylko z migawki, a migawka przez mesh to rezerwa (N-14). | Trzeci świadek nie widzi „🚑”. | Akceptujemy na demo (2 telefony). Później: `ASSIGN` z `also` w kilku pakietach albo `merge()` z migawki. |
| R-B3 | Latarnia jest jednokierunkowa. | Poszkodowany w lesie nie wie, że przechodzień zabrał jego SOS. | Tryb latarni dalej szuka Nearby; SMS zwrotny, jeśli jest GSM. Na slajdzie wprost. |
| R-B4 | 🆕 **Fałszywe poczucie bezpieczeństwa.** „🚑 Ekipa w drodze” może sprawić, że poszkodowany nie dzwoni na 112 ani nie szuka pomocy, a ekipa nie dojedzie (zła pozycja, zmiana przydziału). | Opóźniona pomoc. | Ekran „🚑” zawsze z przyciskiem 112 i pozycją; „Zostań na miejscu, jeśli możesz” zamiast „pomoc na pewno przyjedzie”. |
| R-B5 | 🆕 Zgłoszenie przyszło **kilkoma kanałami**, a odpowiedź idzie tylko tym, którym przyszło (LoRa, SMS). | Jeśli SOS pierwszy dotarł meshem, a poszkodowany ma tylko GSM, `ASSIGN` nie wróci SMS-em. | Bramka SMS odsyła `ASSIGN` dla każdego SOS, które **kiedykolwiek** przyszło SMS-em (`via` w dzienniku). |

### 4.4 C · Integralność, zaufanie, prywatność

| # | Ryzyko | Skutek | Co robimy |
|---|---|---|---|
| R-C1 | 🆕 **Jeden klucz węzła** (`server/data/node.key`) podpisuje `NODE_ACK`, `ASSIGN`, `CLOSE resolved` i migawki; klucz publiczny wkompilowany, bez odwołania do E6 (`NODE_CERT`). | Wyciek klucza = możliwość uciszenia każdego SOS w sieci i fałszywego „🚑”, bez sposobu na odcięcie. | Klucz poza repo (CLAUDE.md), tylko na laptopie demo. Na slajdzie: `NODE_CERT` + odwołanie w E6. |
| R-C2 | Sprawdzanie zaufania przeniesione do TS w wersji minimalnej. | Pominięcie kroku 5 `Ingest` = każdy może wysłać `NODE_ACK`. | T-FORGE na scenie (licznik „odrzucone fałszywki”), test Vitest dla `ack.json`. |
| R-C3 | Rola deklarowana przez telefon (`role` w `/api/sync`), więc każdy może dostać migawkę `staff` z listą SOS i przekazać ją dalej (PRZEGLAD_SPOJNOSCI.md). | Wyciek pozycji wszystkich wzywających pomocy. | Widoku `staff` nie wysyłać przez `snap`; rola bez tokenu = `resident`. |
| R-C4 | Treść jawna dla każdego przekaźnika (O-3); 🆕 klucz autora `a` jest w każdym zdarzeniu, więc losowy identyfikator w `endpointInfo` nic nie daje: kto ma torbę, łączy wszystkie zdarzenia jednej osoby w czasie (ślad przemieszczania). | Śledzenie osoby po kluczu urządzenia. | O-3 (szyfrowanie pozycji). 🆕 Do rozważenia: nowy klucz autora co dobę (kosztem limitów autora i `CLOSE safe`). |
| R-C5 | Sybil: wiele kluczy → „zweryfikowany” fałszywy incydent (wiarygodność liczy autorów). | Ekipa wysłana do fałszywki. | Na slajdzie: bliskość radiowa (`PROXIMITY_FIX`), tokeny ról później. |
| R-C6 | 🆕 **Dziennik węzła rośnie bez końca** i trzyma pozycje osób (dane szczególnie wrażliwe w sytuacji kryzysowej). | RODO: brak okresu przechowywania. | Na slajdzie: retencja (np. 30 dni po zamknięciu incydentu) i anonimizacja kluczy autorów w archiwum. |

### 4.5 D · Dostępność radia na telefonie

| # | Ryzyko | Skutek | Co robimy |
|---|---|---|---|
| R-D1 | Galaxy A3: Android 7.0, brak BT 5, stare Usługi Google Play. | Brak meshu albo latarni na drugim telefonie. | 4.1, nr 5. |
| R-D2 | Samsung usypia aplikację w tle. | Telefon w kieszeni przestaje nieść. | Pełny plan: foreground service + „nigdy nieusypiane”. Hack: ekran włączony. |
| R-D3 | 🆕 **Zgoda na lokalizację** jest na Androidzie ≤ 11 warunkiem skanowania Bluetooth (Nearby). Użytkownik, który odmówi (R-13), traci też mesh, a nie tylko pozycję. | SOS „bez lokalizacji” nie wychodzi meshem. | Kreator zgód: „bez lokalizacji twoje SOS nie dotrze do ludzi obok”. S-1 sprawdza wariant z wyłączoną lokalizacją (README spike'a, pkt 2.4). |
| R-D4 | Bluetooth albo Wi-Fi wyłączone (tryb samolotowy bez ręcznego włączenia). | Brak meshu, użytkownik nie wie dlaczego. | Pasek sieci: „Bluetooth wyłączony: włącz, żeby przekazywać zgłoszenia”. |
| R-D5 | Telefony bez Usług Google Play (Huawei, część tanich) i iPhone'y. | Nie uczestniczą w meshu. | Na slajdzie; plan awaryjny dla iPhone'ów przez węzeł. |

### 4.6 E · Jakość danych dla dyspozytora

| # | Ryzyko | Skutek | Co robimy |
|---|---|---|---|
| R-E1 | Stara pozycja (SOS jechał w torbie godzinę). | Ekipa jedzie w złe miejsce. | Promień od „teraz” na mapie, „ostatnio widziany” po 15 min (LOGIKA.md pkt 2). |
| R-E2 | 🆕 **Wąskie łącza przenoszą tylko klasę 0–1.** `SURVEY` bez rannych (np. „ile osób: 3–5”, „co się stało”) ma klasę 2 i nie idzie przez LoRa, SMS ani latarnię. | Dyspozytor wie o SOS, ale nie wie, ile osób potrzebuje pomocy. | Propozycja: `SURVEY` z `ref` do `SOS` dziedziczy klasę 0 (jak `LOCATION_UPDATE`). Zmiana LOGIKA.md pkt 1: do decyzji. |
| R-E3 | Na stole wszystkie telefony mają 1 przeskok. | Łańcucha nie widać. | Wariant 2 telefony + symulator (P21). |
| R-E4 | Wiarygodność na telefonie ≠ na węźle (migawka `resident` bez kluczy autorów). | „Już zgłoszono (2 osoby)” na telefonie, a na dashboardzie inna liczba. | Telefon pokazuje przybliżenie, dashboard rozstrzyga; dopisać w LOGIKA.md pkt 7. |
| R-E5 | Zgłoszenia ludzi z jednego pokoju, którzy powtarzają plotkę, liczą się jako niezależne. | Zawyżona wiarygodność. | Na slajdzie (LOGIKA.md pkt 4). |

### 4.7 F · Prawo i zasady dystrybucji

| # | Ryzyko | Co robimy |
|---|---|---|
| R-F1 | `SEND_SMS` ograniczone w Google Play. | APK na demo; przy publikacji wniosek o wyjątek albo link `sms:` (DALEKI_ZASIEG.md pkt 4). |
| R-F2 | 🆕 LoRa `EU_868`: ustawowy limit czasu nadawania (duty cycle). Wiele telefonów powtarzających SOS co 5 min + bramka odsyłająca `NODE_ACK` i `ASSIGN` może go wyczerpać w gęstej sieci. | Firmware pilnuje limitu (pakiety czekają); bramka łączy potwierdzenia w jeden `NODE_ACK` (≤ 8 id). Nie zmieniać regionu ani mocy (CLAUDE.md). |
| R-F3 | Numer bramki SMS w publicznym repo (O-6). | Karta SIM kupiona na demo. |

---

## 5. Sprzeczności i luki do decyzji

Nie rozstrzygamy ich tutaj (CLAUDE.md: sprzeczność zgłoś w PR-ze).

| # | Gdzie | Problem | Propozycja |
|---|---|---|---|
| S-1 | MODEL_DANYCH.md pkt 3 / historyjka R-12 | `LOCATION_CONFIRM` z wersji 1 (decyzja C8) nie ma kodu typu w obecnym modelu, a DECYZJE.md pkt 2 go nie wymienia ani jako zastąpionego, ani jako przeniesionego. | Dopisać w DECYZJE.md pkt 2: usunięte albo przeniesione do E6. |
| S-2 | LOGIKA.md pkt 1 / DALEKI_ZASIEG.md pkt 3 | `SURVEY` bez `injured` (klasa 2) nie przechodzi przez wąskie łącza (R-E2). | `SURVEY` z `ref` do `SOS` w klasie 0. |
| S-3 | PROTOKOL_MESH.md pkt 4 / spike S-1 | Protokół nie opisuje ponownego szukania po rozłączeniu, a S-1 pokazał, że bez niego telefony się nie łączą ponownie. | Dopisać regułę do pkt 4 i do kryteriów N-08. |
| S-4 | MODEL_DANYCH.md pkt 1 / DALEKI_ZASIEG.md pkt 1 | Brak mechanizmu na zły zegar telefonu (R-A4). | Czas węzła w odpowiedzi `/api/sync`, ostrzeżenie w UI. Zmiana kontraktu: do uzgodnienia z Os. 1. |
| S-5 | PLAN.md pkt 0.2 / INTERFEJS.md pkt 3 | Wersja minimalna nie niesie `NODE_ACK` dalej, a ekran czekania obiecuje „✓ Sztab otrzymał” także poszkodowanemu bez sieci. | W wersji minimalnej tekst: „przekazano N telefonom, czekamy na potwierdzenie”. |
| S-6 | brak typu | R-08 „Jest gorzej” nie ma zdarzenia. | `SURVEY {ref, what: 'worse'}` albo poza zakresem. |
