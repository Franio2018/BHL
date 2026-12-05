# Historyjki: perspektywa osoby rannej

> Uzupełnienie [USER_STORIES.md](USER_STORIES.md) (5.12). Historyjki mają oznaczenia `R-xx`, żeby nie myliły się z `US-xx`. Przy każdej jest sytuacja (A–D) i priorytet. **DEMO/US** oznacza, że historyjka już istnieje.
>
> **Priorytety to propozycje.** Historyjki bez odpowiednika w USE_CASES.md (R-02, R-05, R-06, R-07, R-09, R-11, R-13) nie mają godzin w budżecie ani miejsca na liście rezerwy MVP (DECYZJE A18). „DEMO” przy R-13 też jest propozycją: w USER_STORIES.md jest tylko `noLocation` z US-03.
>
> Powiązane: [MODEL_DANYCH.md](MODEL_DANYCH.md) (kontrakt danych, B22), [DECYZJE.md](DECYZJE.md) (B4, B5, B14, B16, B18, B22, C9), [JAKOSC_DANYCH.md](JAKOSC_DANYCH.md).
>
> **Aktualizacja 5.12 (~15:30):** sekcje 4 i 5 dostosowane do MODEL_DANYCH.md (B22): telefon ma skrzynkę nadawczą i migawkę od węzła zamiast pełnego dziennika, sync to `push` → `ack` zamiast wymiany list `id`, węzeł trzyma dziennik w SQLite. Przy okazji wyszły dwie luki w drodze powrotnej (sekcja 4, „Luki”).

## Cztery sytuacje

|  | **GPS działa** | **Brak GPS** (budynek, piwnica, brak zgody, GPS wyłączony) |
|---|---|---|
| **Może nacisnąć SOS** (przytomna, ma telefon z ISKRĄ) | **A**: najprostszy przypadek | **B**: SOS działa, ale nie wiadomo dokładnie gdzie |
| **Nie może zgłosić** (nieprzytomna, uwięziona, telefon zniszczony lub rozładowany, nie ma aplikacji) | **C**: pomóc mogą tylko inni ludzie albo „ślady” w systemie | **D**: najtrudniejszy przypadek |

---

## 1. Ranny może nacisnąć SOS (A i B)

### R-01 · SOS jednym przytrzymaniem
`A, B` · DEMO (US-01, US-02)

**Jako** ranny **chcę** wezwać pomoc jednym przytrzymaniem, **aby** nie musieć nic pisać.
- [ ] Jak w US-01 i US-02. Doprecyzowanie: przycisk działa przy drżącej ręce. Liczy się całe przytrzymanie, a nie dokładne trafienie w środek.

### R-02 · SOS jak najszybciej po odblokowaniu telefonu
`A, B` · rezerwa MVP · ~0,5 h

**Jako** ranny **chcę** dojść do SOS w jak najmniejszej liczbie kroków, **aby** zdążyć, zanim stracę siły.
- [ ] Skrót „SOS” w manifeście PWA: przytrzymanie ikony ISKRY na ekranie głównym od razu otwiera ekran SOS.
- [ ] Ekran SOS otwiera się przy starcie aplikacji, a nie mapa.
- ⚠️ Ograniczenie PWA: nie działa na ekranie blokady i nie reaguje na przyciski głośności. Na slajd: systemowe SOS Androida (5× przycisk zasilania dzwoni na 112) jako uzupełnienie.

### R-03 · Opisanie swojego stanu bez pisania
`A, B` · rezerwa MVP (UC-49)

**Jako** ranny **chcę** dotknięciami powiedzieć, co mi jest, **aby** ratownicy wiedzieli, z czym jadą.
- [ ] Pytania po SOS: *Co się stało?* [Jestem ranny] [Jestem uwięziony] [Ranna osoba obok] · *Ile osób?* [1] [2–5] [więcej] · *Czy możesz się ruszać?* [Tak] [Nie].
- [ ] Każda odpowiedź to osobne zdarzenie. Można przerwać w dowolnym momencie, a SOS i tak jest wysłane.

### R-04 · Wiem, co się dzieje z moim SOS
`A, B` · częściowo rezerwa MVP (UC-15)

**Jako** ranny **chcę** widzieć, na jakim etapie jest moje wezwanie, **aby** wiedzieć, czy czekać, czy szukać pomocy inaczej.
- [ ] Etapy pokazywane uczciwie, tylko to, co telefon naprawdę wie: „📱 zapisane na telefonie” → „🤝 przekazane dalej (QR / schron)” → „✅ sztab przyjął” → „🚑 pomoc w drodze”.
- [ ] Etapy „sztab przyjął” i „pomoc w drodze” pojawiają się dopiero wtedy, gdy odpowiedź sztabu wróci na telefon (zob. R-21, kroki 9–11).
- [ ] Do tego czasu komunikat: „Nie wiemy jeszcze, czy SOS dotarło. Pokaż ekran QR osobie obok (R-06)”.

### R-05 · Telefon wytrzyma, dopóki nie przyjdzie pomoc
`A, B` · rezerwa MVP · ~1 h (łączy się z C6)

**Jako** ranny czekający na pomoc **chcę**, żeby telefon zużywał jak najmniej baterii, **aby** nie stracić kontaktu przed przyjazdem ratowników.
- [ ] Po SOS aplikacja przechodzi w **tryb czekania**: czarny ekran z dużym statusem, bez animacji, sync rzadziej, GPS co 5 min zamiast ciągle.
- [ ] Widoczny stan baterii i szacowany czas pracy. Poziom baterii trafia do zdarzeń (UC-50).

### R-06 · Mój SOS może zabrać każdy, kto mnie mija
`A, B` · rezerwa MVP · ~1 h

**Jako** ranny bez sieci **chcę** pokazać przechodniowi lub ratownikowi kod z moim wezwaniem, **aby** przekazał je dalej, nawet jeśli nie ma ISKRY.
- [ ] Na ekranie SOS duży przycisk **„Pokaż mój SOS”** wyświetla kod QR.
- [ ] **Kod jest czytelny bez naszej aplikacji:** zwykły aparat pokazuje tekst, np. `SOS ISKRA 14:32 · RANNY · 2 os. · Wołoska 12, piwnica · 52.2031,21.0012 ±25m · bateria 18%`. Jeśli przechodzień ma ISKRĘ, skanuje pełną, podpisaną paczkę (US-10).
- [ ] Skanujący z ISKRĄ automatycznie dopisuje swoją pozycję jako `PROXIMITY_FIX` rannego (typ z poziomu MVP w MODEL_DANYCH.md). Działa także w sytuacji B.
- [ ] To **inny kod niż paczka sync z US-09**: paczka sync to binarny CBOR + deflate, którego zwykły aparat nie odczyta. Kod „Pokaż mój SOS” to tekst czytelny dla człowieka, a na końcu podpisane zdarzenie SOS (np. base64url), które ISKRA odczyta także ze zdjęcia kodu.

### R-07 · „Jestem tutaj”: ratownicy mnie usłyszą i zobaczą
`A, B` · rezerwa MVP · ~1 h

**Jako** ranny uwięziony w gruzach albo w ciemności **chcę**, żeby telefon dawał sygnał dźwiękiem i światłem, **aby** ratownicy w pobliżu mogli mnie znaleźć, gdy pozycja jest niedokładna.
- [ ] Przycisk **„Jestem tutaj”** uruchamia sygnał dźwiękowy (3 krótkie dźwięki co kilka sekund, międzynarodowy sygnał alarmowy), miganie ekranu i, jeśli telefon pozwala, latarki.
- [ ] Działa w seriach, np. 30 s sygnału i 2 min przerwy, żeby oszczędzać baterię (R-05).
- Przy niedokładnej pozycji (B) to często jedyny sposób na ostatnie metry. GPS mówi „ten budynek”, a dźwięk mówi „ta ściana”.

### R-08 · Mój stan się zmienił
`A, B` · rezerwa MVP · ~0,5 h

**Jako** ranny **chcę** zgłosić, że jest mi gorzej albo że jestem już bezpieczny, **aby** sztab wiedział, czy podnieść priorytet, czy odwołać pomoc.
- [ ] Przyciski [Jest gorzej] i [Jestem bezpieczny]. Pierwszy podnosi priorytet incydentu, drugi to UC-10.
- [ ] Nowe zdarzenie z tego samego telefonu ma `ref` do SOS i aktualizuje jego stan zamiast tworzyć nowe wezwanie. Nowy `SOS` zawsze jest osobny, bo SOS się nie łączą (B14, `sosList` w MODEL_DANYCH.md).

### R-09 · „Nadal czekam”: sygnał, że żyję
`A, B` i przejście do `C` · rezerwa MVP · ~1,5 h

**Jako** ranny, który może stracić przytomność, **chcę**, żeby telefon sam co jakiś czas wysyłał znak, że nadal czekam, **aby** sztab zauważył, gdy przestanę odpowiadać.
- [ ] W trybie czekania co ~10 min telefon tworzy zdarzenie `HEARTBEAT` z baterią i ostatnią pozycją.
- [ ] Opcjonalnie pyta „Czy jesteś przytomny? [Tak]”. Brak odpowiedzi trafia do kolejnego `HEARTBEAT`.
- [ ] Sztab widzi „❗ brak kontaktu od 30 min” i podnosi priorytet. To obejmuje najgroźniejszy przypadek: najpierw SOS, potem utrata przytomności.
- ⚠️ Działa tylko przy otwartej aplikacji (Wake Lock), bo PWA nie działa w tle. Kosztem jest bateria, więc z odstępami jak w R-05.

## 2. Ranny bez GPS (B i D), elementy dodatkowe

### R-10 · SOS nie czeka na GPS
`B` · DEMO (US-03)
- [ ] Jak w US-03: najwyżej 3 s czekania, potem ostatnia znana pozycja z promieniem albo `noLocation`.

### R-11 · Podanie miejsca słowami: adres i piętro
`B` (także `A`) · rezerwa MVP · ~2 h razem z listą adresów

**Jako** ranny w budynku **chcę** podać adres i piętro, **aby** ratownicy wiedzieli, gdzie szukać, bo GPS nie zna piętra.
- [ ] Adres z podpowiedziami z lokalnej listy adresów dzielnicy (zob. JAKOSC_DANYCH.md). Uwaga: `Pos` w MODEL_DANYCH.md ma tylko `lat/lon + acc + fixTs`, bez źródła pozycji. Adres wymaga dodania pola (np. `src` albo `addr`) w wersji `v: 2` koperty, do uzgodnienia z osobą od modelu danych.
- [ ] **Szybkie przyciski miejsca w budynku:** [Piwnica] [Parter] [1] [2] [3+] [Klatka schodowa]. Przydatne także przy działającym GPS (A), bo GPS nigdy nie mówi, które to piętro.
- [ ] Ewentualnie krótki opis do 30 znaków, bez polskich znaków (zgodność z SMS w P2).

### R-12 · „Czy jesteś w tym miejscu?”
`B` · MVP (US-03, `LOCATION_CONFIRM`, decyzja C8)
- [ ] Jak w US-03. Jedno dotknięcie zamienia starą pozycję w potwierdzoną.

### R-13 · Brak zgody na lokalizację
`B` · DEMO · ~0,5 h

**Jako** ranny, który kiedyś odmówił aplikacji dostępu do lokalizacji, **chcę** wiedzieć, co tracę, i mimo to wysłać SOS.
- [ ] Komunikat „Bez lokalizacji ratownicy nie wiedzą, gdzie jesteś” z przyciskami [Włącz lokalizację] [Wyślij mimo to] [Podaj adres (R-11)].
- [ ] SOS zawsze wychodzi z `noLocation` i nigdy nie jest blokowane.

## 3. Ranny nie może zgłosić (C i D)
Historyjki są pisane z perspektywy rannego, ale **realizują je inni ludzie albo system**. Ranny nic nie robi.

### R-14 · Świadek zgłasza za mnie
`C, D` · DEMO lub MVP (B6, B18: „Zgłaszam → Są ranni”)

**Jako** nieprzytomny ranny **chcę**, żeby osoba obok mogła wezwać dla mnie pomoc swoim telefonem, **aby** pomoc przyszła, mimo że ja nic nie mogę zrobić.
- [ ] „Zgłaszam → Są ranni” z liczbą osób. Pozycja pochodzi z GPS świadka, który jest blisko, więc w sytuacji D to najlepsze dostępne źródło pozycji.
- [ ] Liczba rannych jako przedział, bez mnożenia przez liczbę świadków (JAKOSC_DANYCH.md).

### R-15 · Moje informacje medyczne są dostępne bez mojego udziału
`C, D` · bez kodu lub P2 (UC-04)

**Jako** ranny, który może stracić przytomność, **chcę**, żeby ratownik znał moje leki, uczulenia i kontakt alarmowy, **aby** nie zaszkodził mi leczeniem.
- [ ] **Bez kodu, od razu:** przy pierwszym uruchomieniu ISKRA podpowiada „Uzupełnij *Informacje alarmowe* w ustawieniach Androida”. Są widoczne na ekranie blokady, czego PWA nie potrafi.
- [ ] P2: profil ICE w aplikacji dołączany do SOS i do kodu QR z R-06.

### R-16 · Sztab zauważa, że przestałem odpowiadać
przejście `A/B → C/D` · rezerwa MVP (R-09)
- [ ] To R-09 widziany od strony sztabu. Jedyny sposób, żeby system sam zauważył rannego, który stracił przytomność po wysłaniu SOS.

### R-17 · Bliscy mogą zgłosić, że nie mam kontaktu
`C, D` · P1 (rozszerzenie UC-16)

**Jako** ranny, którego nikt nie widzi, **chcę**, żeby rodzina mogła zgłosić moje zaginięcie, a system podpowiedział, gdzie byłem ostatnio, **aby** ratownicy mieli od czego zacząć.
- [ ] Rodzina wpisuje mój numer telefonu (wzór Japonia 171) i widzi albo zgłasza „brak kontaktu”.
- [ ] Sztab widzi ostatni ślad: ostatnie zdarzenie z mojego telefonu, ostatni `PROXIMITY_FIX`, ostatni `HEARTBEAT`. Pozycja oznaczona jako „ostatnio widziany”.
- ⚠️ Wymaga powiązania numeru telefonu z urządzeniem, a to sprawa prywatności (UC-52).

### R-18 · Ktoś bez telefonu albo bez ISKRY (dziecko, osoba starsza)
`C, D`

**Jako** ranny bez aplikacji **chcę**, żeby ktoś mógł mnie zgłosić albo zarejestrować, **aby** system o mnie wiedział.
- [ ] Zgłoszenie przez świadka (R-14).
- [ ] Rejestracja w schronie przez operatora (UC-35, P2).

### R-19 · Ekipa potwierdza, że mnie znalazła
wszystkie · rezerwa MVP (UC-45)

**Jako** ranny, którego bliscy szukają, **chcę**, żeby ekipa po znalezieniu mnie zapisała mój stan i dokąd mnie zabrała, **aby** sztab i rodzina wiedzieli, co się ze mną stało.
- [ ] Zamknięcie incydentu z polami: znaleziono [tak/nie], liczba osób, [na miejscu] [ewakuowano do: …].

### R-20 · Automatyczne wykrycie upadku albo uderzenia
`C` · ❌ odrzucone
Wykrywanie przez akcelerometr wymaga ciągłej pracy w tle, czego PWA nie potrafi, i daje dużo fałszywych alarmów. Na slajd: „w wersji natywnej (Capacitor) z systemowym wykrywaniem wypadków”.

---

## 4. R-21 · Przepływ danych: od zgłoszenia do dyspozytora i z powrotem
`A, B, C, D` · DEMO (kroki 1–8), rezerwa MVP (kroki 9–11)

**Jako** ranny **chcę**, żeby moje zgłoszenie dotarło do dyspozytora w sztabie każdą dostępną drogą, bez zgubienia, podwojenia ani podrobienia, a odpowiedź wróciła do mnie, **aby** pomoc przyszła i żebym wiedział, że przyjdzie.

Kroki opisują model z [MODEL_DANYCH.md](MODEL_DANYCH.md) (B22): **pełny dziennik jest tylko na węźle**, telefon ma **skrzynkę nadawczą** (zdarzenia, których węzeł jeszcze nie potwierdził) i **migawkę** (gotowy obraz sytuacji policzony przez węzeł).

### Diagram

```mermaid
sequenceDiagram
    autonumber
    participant R as Telefon rannego
    participant K as Telefon kuriera / przechodnia
    participant W as Węzeł w schronie (laptop)
    participant S as Dashboard dyspozytora

    R->>R: Przytrzymanie 2 s: zdarzenie SOS (v: 1, id = SHA-256, podpis Ed25519)
    R->>R: Zapis do skrzynki nadawczej (Dexie, via: self), status „zapisane”
    R->>R: 5 s na „Cofnij”, zdarzenie jeszcze nie wychodzi z telefonu
    alt Telefon rannego jest w sieci węzła
        R->>W: hello, potem push: zawartość skrzynki w kolejności prioritize
        W-->>R: ack: przyjęte id, telefon usuwa je ze skrzynki
    else Brak sieci
        R->>K: QR: zawartość skrzynki (CBOR, maks. ~8 KB)
        K->>K: Weryfikacja każdego zdarzenia, dopisanie do własnej skrzynki (via: qr)
        Note over R: Ranny NIE usuwa SOS, bo nie dostał ack
        Note over K: Kurier idzie do schronu, może po drodze przekazać dalej
        K->>W: push skrzynki po połączeniu z hotspotem
        W-->>K: ack: kurier usuwa zdarzenia ze swojej skrzynki
    end
    W->>W: Weryfikacja (5 reguł), INSERT do SQLite (id jako klucz odrzuca duplikat)
    W->>W: Przeliczenie migawki funkcjami z core/
    W->>S: snapshot (widok staff) na żywo, < 2 s
    S->>W: Dyspozytor: „Wyślij pomoc”, push zdarzenia ASSIGN
    W-->>R: snapshot przy następnym połączeniu rannego, status własnego SOS w polu mine (B25)
```

### Kroki szczegółowo

| # | Gdzie | Co się dzieje | Dane | Co widzi ranny |
|---|---|---|---|---|
| 1 | Telefon rannego | Przytrzymanie 2 s tworzy zdarzenie `SOS`. Pozycja według US-03 (fix ≤ 3 s, ostatnia znana albo `noLocation`). Bateria (UC-50). | `{v: 1, id, type: 'SOS', author, ts, data: {pos: {lat, lon, acc, fixTs}, battery}, sig}`. Pozycja w mikrostopniach (liczby całkowite). `id` = SHA-256 z kanonicznego JSON `{v, type, author, ts, data}`, podpis nad tymi 32 bajtami. | Pierścień postępu, wibracja |
| 2 | Telefon rannego | Zapis do **skrzynki nadawczej**, zanim interfejs pokaże sukces. `navigator.storage.persist()` chroni bazę przed usunięciem. SOS nie ma terminu ważności w skrzynce i nigdy nie jest z niej wypychany przez limit. | Wiersz w `outbox` z `via: 'self'` | „📱 SOS zapisane na telefonie” |
| 3 | Telefon rannego | Przez 5 s zdarzenie **nie wychodzi z telefonu**, więc „Cofnij” po prostu usuwa je ze skrzynki (B4). Potem „Są ranni” (`SURVEY`) i `LOCATION_UPDATE` z `ref` do SOS. | `SURVEY`, `LOCATION_UPDATE` | Przycisk „Cofnij” z odliczaniem |
| 4a | Telefon → węzeł | **Jest sieć węzła:** `hello {device, role}`, potem `push` z zawartością skrzynki w kolejności `prioritize` (SOS pierwsze). Sync co 10 s, po zdarzeniu `online` i od razu po dodaniu zdarzenia (po oknie „Cofnij”). | JSON przez `wss://` | — |
| 4b | Telefon → kurier | **Brak sieci:** QR (US-09, US-10). Paczka to zawartość skrzynki w CBOR (bez `id`, `author` i `sig` jako surowe bajty), maks. ~8 KB w kolejności `prioritize`. Kurier przelicza `id`, weryfikuje każde zdarzenie i dopisuje je do **swojej** skrzynki z `via: 'qr'`. **Ranny niczego nie usuwa**, bo nie wie, czy zdarzenia dotrą. | Paczka CBOR + deflate w klatkach QR ≤ 400 B | „🤝 przekazane dalej” |
| 5 | Kurier → (kolejny kurier) → węzeł | Kurier niesie zdarzenia (UC-20). Może przekazać je dalej przez QR kolejnej osobie. Po połączeniu z hotspotem robi `push` jak w 4a, dostaje `ack` i usuwa je ze swojej skrzynki. | To samo zdarzenie, ten sam `id`, ten sam podpis | — |
| 6 | Węzeł | **Przyjęcie:** weryfikacja według 5 reguł z MODEL_DANYCH.md (wersja, `id`, podpis, `ts` nie dalej niż 5 min w przyszłości, rozmiar `data`). Dobre zdarzenia: `INSERT` do SQLite w transakcji, a `id` jako klucz główny sam odrzuca duplikaty. Odpowiedź: `ack` z przyjętymi `id` (nowymi albo już znanymi) albo `reject` z powodem. Restart węzła nie gubi danych. | Wiersz w tabeli `events` (SQLite) z lokalnymi `receivedAt` i `via` | Telefon, który się połączył: „czeka: 0” (UC-25 = liczba zdarzeń w skrzynce) |
| 7 | Węzeł → wszyscy | Węzeł przelicza migawkę czystymi funkcjami z `core/` i rozsyła ją **w całości** do wszystkich podłączonych w < 2 s (US-08). Dashboard dostaje widok `staff` (z listą SOS), telefony mieszkańców widok `resident` (bez SOS i bez kluczy autorów). | `{t: 'snapshot', snapshot}` | — |
| 8 | Dashboard | **Wyświetlenie migawki `staff`.** Dashboard niczego nie przelicza ani nie zapisuje (B22). SOS nigdy nie są łączone (`sosList`, B14), zgłoszenia zagrożeń są połączone w incydenty z wiarygodnością (`incidents`). Promień pozycji liczony przy wyświetlaniu z `acc` i `fixTs`, więc SOS, który godzinę czekał u kuriera, pokazuje się jako duży okrąg. | Migawka | — |
| 9 | Dashboard → węzeł | *(DEMO od B25, bez ekipy)* Dyspozytor klika **„Wyślij pomoc”**: dashboard wysyła `push` ze zdarzeniem `ASSIGN {ref: id SOS}` (`team` w MVP). Węzeł zapisuje je jak każde inne i rozsyła nową migawkę. | `ASSIGN` | — |
| 10 | Węzeł → telefon rannego | *(DEMO od B25)* Ranny dowiaduje się o `ASSIGN` z migawki, **gdy sam połączy się z węzłem**: pole `mine` ma status jego SOS (`received` / `assigned`, MODEL_DANYCH.md, pkt 5). | `snapshot` z `mine` | „✅ dotarło do sztabu · 🚑 pomoc w drodze” (R-04, US-22) |
| 11 | Kurier → telefon rannego | *(MVP)* Przez kuriera status **dziś nie wraca wcale**: kurier niesie tylko swoją skrzynkę (zdarzenia, których węzeł nie ma), a `ASSIGN` powstał na węźle. Zob. „Luki”, punkt 2. | — | — |

### Luki w drodze powrotnej

> **Stan po B25:** punkt 1 (`mine`) przyjęty do DEMO i wpisany do MODEL_DANYCH.md. Punkt 2 (`receipts`) zostaje w MVP.
Model B22 dobrze rozwiązuje drogę **do** sztabu. Droga **z powrotem** do rannego ma dwie dziury:

1. **Migawka mieszkańca nie zawiera statusu jego własnych zgłoszeń.** Widok `resident` celowo nie ma listy SOS (prywatność), więc telefon rannego nie dowie się o `ASSIGN` nawet przy połączeniu z węzłem.
   **Propozycja:** węzeł dokłada do migawki pole tylko dla urządzenia z `hello`, np. `mine: { id, status: 'received' | 'assigned' | 'closed' }[]` dla zgłoszeń, których to urządzenie jest autorem. Bez danych innych osób, więc prywatność zostaje. To też jedyne pewne źródło statusu „✅ dotarło do sztabu” dla zgłoszeń, które wyszły przez kuriera: ranny po połączeniu zobaczy je w `mine`, choć `ack` dostał kurier.
2. **Kurier nie niesie odpowiedzi sztabu.** Paczka QR to wyłącznie skrzynka nadawcza, a odpowiedzi sztabu nie ma w żadnej skrzynce.
   **Propozycja:** migawka dostaje krótką listę `receipts: { id, status }[]` dla aktywnych SOS. Same `id` (hash) i status, bez pozycji, więc nie zdradza, kto i gdzie. Kurier dołącza ją do paczki QR (kilkaset bajtów), a telefon rannego szuka na niej `id` swojego SOS. Wtedy droga powrotna działa tak samo jak droga do sztabu.

Bez tych zmian demo i tak działa (kroki 1–8), ale „pomoc w drodze” zobaczy tylko ranny, który sam połączy się z węzłem, i to dopiero po wdrożeniu punktu 1.

### Gwarancje i ich granice

| Gwarancja | Jak zapewniona | Granica |
|---|---|---|
| **Nic nie ginie po drodze** | Zdarzenie jest w skrzynce każdego, kto je niesie, aż do jego własnego `ack` od węzła. SOS nie ma terminu ważności i nie jest wypychany przez limit skrzynki. | **Jeśli telefon rannego zostanie zniszczony, zanim zdarzenie opuści go choć raz, zgłoszenie przepada.** Dlatego R-06 (QR dla przechodnia) jest tak ważne. `HAZARD`, `STOCK_DELTA` i `POINT_STATUS` wygasają w skrzynce po 24 h. |
| **Nic się nie podwaja** | `id` = hash treści. To samo SOS dostarczone dwiema drogami (QR i hotspot) to jeden wiersz w SQLite. Kolejne `push` tego samego zdarzenia dostają zwykły `ack`. | — |
| **Nikt nie zmieni treści po drodze** | Podpis Ed25519 sprawdzany przy każdym imporcie: przez kuriera (QR) i przez węzeł. | Podpis nie chroni przed sztucznym tłumem ani przed zmianą danych przez osobę bez uprawnień (C4, decyzje odłożone). |
| **Najważniejsze idzie pierwsze** | `prioritize` w każdym kanale (WebSocket, QR, limit skrzynki). | — |
| **Ranny wie, co się dzieje** | „Zapisane” (krok 2), „przekazane dalej” (krok 4b), „dotarło” (`ack`, krok 6, tylko droga 1). | „Sztab przyjął” i „pomoc w drodze” wymagają uzupełnień z „Luk”. Do tego czasu status mówi wprost: „nie wiemy, czy dotarło” (R-04). |
| **Przerwanie w połowie nic nie psuje** | `push` i import QR są idempotentne, zapis na węźle jest w transakcji. | — |

### Kryteria akceptacji
- [ ] **Droga bezpośrednia (A, telefon w sieci węzła):** od końca okna „Cofnij” do pojawienia się SOS na dashboardzie mija < 5 s, a SOS znika ze skrzynki rannego po `ack`.
- [ ] **Droga przez kuriera (B, brak sieci):** SOS z telefonu A trafia przez QR do skrzynki telefonu C, a po połączeniu C z hotspotem pojawia się na dashboardzie w < 5 s od połączenia. Telefon A nadal ma SOS w skrzynce.
- [ ] To samo SOS dostarczone obiema drogami tworzy w SQLite **jeden** wiersz i na dashboardzie **jeden** wpis.
- [ ] Zdarzenie z naruszonym podpisem zostaje odrzucone na pierwszym urządzeniu, które je otrzyma (kurier albo węzeł z `reject`), i nie trafia na dashboard.
- [ ] Restart węzła w trakcie demo nie gubi żadnego zdarzenia.
- [ ] *(rezerwa MVP, po decyzji o „Lukach”)* Po kliknięciu „Wyślij pomoc” telefon rannego po najbliższym połączeniu z węzłem pokazuje „pomoc w drodze”.

---

## 5. Drogi informacji: jak stan poszkodowanego dociera do dyspozytora

R-21 opisuje jeden przebieg krok po kroku. Ta sekcja zbiera **wszystkie** drogi, którymi informacja o stanie poszkodowanego może dotrzeć do dyspozytora i wrócić, oraz to, co każda ze stron wie na każdej z nich.

### Mapa dróg

```mermaid
flowchart LR
    P([Poszkodowany])
    S([Świadek])
    K1[Kurier z ISKRĄ]
    K2[Kurier 2]
    X[Przechodzień bez ISKRY]
    W[Węzeł schronu]
    W2[Inny węzeł]
    B[Bramka SMS]
    D([Dyspozytor w sztabie])
    E{{112 głosowo, poza ISKRĄ}}

    P -- "1 · Wi-Fi schronu" --> W
    P -- "2 · QR" --> K1
    K1 -- "3 · QR" --> K2
    K1 -- Wi-Fi --> W
    K2 -- Wi-Fi --> W
    P -- "4 · QR tekstowy (zdjęcie kodu / ustnie)" --> X
    X -- "zdjęcie zeskanowane przez ISKRĘ / operator" --> W
    P -- "5 · SMS" --> B
    B --> D
    S -- "7 · zgłasza za poszkodowanego, dalej drogami 1–5" --> W
    W -- "6 · węzeł–węzeł" --> W2
    W2 --> D
    W --> D
    P -. "8 · jeśli działa sieć głosowa" .-> E
```

### Drogi od poszkodowanego do dyspozytora

| # | Droga | Kiedy działa | Opóźnienie | Status w planie |
|---|---|---|---|---|
| **1** | **Wi-Fi węzła:** telefon jest w zasięgu hotspotu schronu i sam się synchronizuje | Poszkodowany jest w schronie albo w jego pobliżu (~50 m) | sekundy | DEMO (US-07) |
| **2** | **QR do kuriera z ISKRĄ:** ktoś skanuje ekran poszkodowanego i zanosi dane do schronu | Ktoś z aplikacją jest obok | od minut do godzin (czas dojścia kuriera) | DEMO (US-09, US-10) |
| **3** | **Łańcuch kurierów:** kurier przekazuje dane dalej przez QR kolejnej osobie | Jak w 2, przez wiele osób | suma odcinków | działa sam z modelu danych (UC-20). Potwierdzenie dostarczenia: P1 |
| **4** | **QR tekstowy dla osoby bez ISKRY:** zwykły aparat pokazuje opis. Przechodzień robi **zdjęcie kodu** i pokazuje je później w schronie: ISKRA odczyta kod ze zdjęcia na ekranie, z pełnym podpisem. Albo przekazuje informację ustnie operatorowi. | Ktokolwiek z telefonem jest obok | jak w 2 | rezerwa MVP (R-06). Kod musi zawierać tekst **i** podpisaną paczkę. |
| **5** | **SMS:** skompresowany pakiet do bramki SMS sztabu | Działa sieć komórkowa (GSM), nawet bez internetu | sekundy–minuty | P2 |
| **6** | **Węzeł–węzeł:** schron przekazuje dane do sztabu albo do innego schronu | Między węzłami jest jakiekolwiek łącze albo kurier | zależnie od łącza | P1 (UC-23). Na demo węzeł i sztab to ten sam laptop. |
| **7** | **Świadek zgłasza za poszkodowanego** (`Zgłaszam → Są ranni`), dalej drogami 1–5 | Poszkodowany nie może sam (sytuacje C i D) | jak drogi 1–5 | DEMO lub MVP (B6, B18) |
| **8** | **Poza ISKRĄ: telefon na 112** | Działa sieć głosowa | natychmiast | **ISKRA nie zastępuje 112.** Jeśli 112 działa, jest pierwszym wyborem. |

Kilka dróg może działać naraz. To samo zgłoszenie dostarczone drogą 1 i 2 to **jeden** incydent, bo ma ten sam `id`. Dyspozytor widzi „dotarło 2 drogami”, a to także informacja o tym, jak dobrze ktoś jest „widoczny” dla sieci.

### Co dostaje dyspozytor (zależnie od drogi)

| Informacja | 1 Wi-Fi | 2–3 Kurier QR | 4 QR tekstowy | 5 SMS | 7 Świadek |
|---|---|---|---|---|---|
| Że ktoś potrzebuje pomocy (SOS, czas) | ✅ | ✅ | ✅ | ✅ | ✅ (zgłoszenie świadka) |
| Pozycja z promieniem i źródłem | ✅ | ✅ + **pozycja kuriera z chwili skanu (±5 m)** | ✅ ze zdjęcia / ❔ ustnie | ✅ (8 B, mniej dokładnie) | pozycja świadka, zwykle blisko |
| Adres i piętro (R-11) | ✅ | ✅ | ✅ | ❔ tylko indeks adresu, bez piętra | ❔ jeśli świadek poda |
| Stan: ankieta (ranny, uwięziony, ile osób, może się ruszać) | ✅ | ✅ | ✅ | ✅ (kilka bitów) | ❔ tylko „są ranni” i liczba |
| Bateria | ✅ | ✅ (z chwili skanu) | ✅ | ✅ (1 B) | ❌ |
| Zmiany stanu: „jest gorzej”, „jestem bezpieczny” (R-08) | ✅ **na żywo** | tylko te sprzed skanu | tylko sprzed skanu | każda zmiana to nowy SMS | ❌ |
| „Nadal czekam” / „brak kontaktu od 30 min” (R-09) | ✅ | ❌ ostatni sygnał to chwila skanu | ❌ | ❌ | ❌ |
| Dane medyczne (R-15, P2) | ✅ | ✅ | ✅ | ❌ za mało miejsca | ❌ |
| **Metadane jakości:** droga, czas zgłoszenia i czas dotarcia, wiarygodność | ✅ czas zgłoszenia, wiarygodność, droga (`via`) i czas dotarcia (`receivedAt`) w migawce (B24, wniosek 1) | jak w 1 | jak w 1 / ❔ ustnie = niska | jak w 1 | jak w 1 |
| Czy podpis jest prawidłowy | ✅ | ✅ | ✅ ze zdjęcia, ❌ ustnie | ✅ (klucz może być jeszcze nieznany) | ✅ (podpis świadka) |

**Najważniejsza różnica:** droga 1 daje **obraz na żywo**: zmiany stanu, sygnał „nadal czekam”, alarm „brak kontaktu”. Wszystkie pozostałe drogi dają **zdjęcie stanu z jednej chwili**, a dashboard musi to pokazać, np. „stan sprzed 47 min, dotarł przez kuriera”.

### Drogi z powrotem: od dyspozytora do poszkodowanego

| Droga | Co dociera | Realność |
|---|---|---|
| **Wi-Fi węzła** | Migawka. Status własnego SOS („pomoc w drodze”, „zamknięte”) **dopiero po dodaniu pola `mine`** (sekcja 4, „Luki”, punkt 1). Komunikaty sztabu: P1. | Tylko gdy poszkodowany jest w zasięgu schronu. |
| **Kurier wracający w teren** | **W obecnym modelu nic:** kurier niesie tylko swoją skrzynkę nadawczą. Po dodaniu listy `receipts` do migawki i paczki QR (sekcja 4, „Luki”, punkt 2): status SOS przy skanie z poszkodowanym. | Kurier i tak **nie wie, że ma iść do tej konkretnej osoby**. Kierowanie kurierów: P1. |
| **Ekipa, która dotarła** | Telefon ekipy synchronizuje się z telefonem poszkodowanego przez QR | Najpewniejsza droga, ale wtedy pomoc już jest na miejscu. |
| **SMS zwrotny** (P2) | Tekst czytelny dla człowieka: „ISKRA: zgloszenie przyjete, pomoc w drodze” | Najlepsza droga powrotna, gdy działa GSM. |

**Uczciwy wniosek:** droga z powrotem jest **słabsza niż droga do sztabu**. Poza zasięgiem schronu i bez SMS-a poszkodowany często dowie się o pomocy dopiero wtedy, gdy ta przyjdzie. Dlatego status na telefonie nie może sugerować, że ktoś wie o zgłoszeniu, dopóki nie wróci potwierdzenie (R-04).

### Co wie poszkodowany (na swoim telefonie)

| Status | Kiedy się pojawia | Pewność |
|---|---|---|
| 📱 **Zapisane na telefonie** | Od razu po SOS | pewne |
| 🤝 **Przekazane dalej:** „kurierowi o 14:32” | Po skanie QR (drogi 2, 4). SOS zostaje w skrzynce rannego. | pewne, że dane opuściły telefon |
| ✅ **Dotarło do sztabu** | `ack` od węzła (droga 1). Dla zgłoszeń wysłanych przez kuriera: dopiero z pola `mine` albo listy `receipts` (sekcja 4, „Luki”) | pewne |
| 🚑 **Pomoc w drodze** | Status `assigned` w `mine` albo `receipts` (po uzupełnieniu modelu) | pewne, ale z opóźnieniem |
| ✔️ **Zamknięte** | Status `closed` w `mine` albo `receipts`, albo ekipa jest na miejscu | pewne |
| ⏳ **„Nie wiemy, czy dotarło”** | Między „przekazane” a potwierdzeniem | komunikat zachęca: „Pokaż swój kod QR osobie obok, włącz sygnał »Jestem tutaj«” (R-06, R-07) |

### Wnioski do planu
1. **Dashboard musi pokazywać drogę i wiek informacji** przy każdym incydencie: „na żywo” albo „stan sprzed X min, przez kuriera”. Bez tego dyspozytor potraktuje stary stan jak aktualny. ✅ **B24:** `SosState` i `Incident` w migawce mają `via` (`ws` na żywo, `relay` lub `qr` przez kuriera) i `receivedAt`, a US-20 je wyświetla (~0,5 h).
2. **R-06 (QR tekstowy) powinien zawierać i tekst, i podpisane zdarzenie.** Wtedy zdjęcie kodu staje się pełnoprawną drogą 4: każdy telefon może zostać kurierem.
3. ✅ **Węzeł odsyła `ack` z przyjętymi `id`**: jest w MODEL_DANYCH.md. To źródło statusu „dotarło do sztabu” na drodze 1. Na pozostałych drogach potrzebne są `mine` i `receipts` (sekcja 4, „Luki”).
4. **Na scenie:** „ISKRA nie zastępuje 112. Działa wtedy, gdy 112 nie działa, a każdą dostępną drogą próbuje przekazać zgłoszenie dalej”.

---

## Pokrycie sytuacji
| Sytuacja | Co realnie pomaga | Czego system **nie** zrobi |
|---|---|---|
| **A** (może, GPS) | R-01…R-09, R-21 | — |
| **B** (może, brak GPS) | R-10…R-13, a do ostatnich metrów **R-07 (dźwięk i światło)** oraz R-06 (pozycja od przechodnia) | Nie poda piętra ani dokładnego miejsca bez udziału człowieka. |
| **C** (nie może, GPS) | R-14 (świadek), R-16 (brak odpowiedzi po SOS), R-15 (dane medyczne) | **Bez świadka i bez wcześniejszego SOS system nie wie, że ranny istnieje.** |
| **D** (nie może, brak GPS) | R-14 (GPS świadka), R-17 (ostatni ślad) | Jak w C, do tego pozycja jest tylko przybliżona. |

To ograniczenie warto powiedzieć jury wprost. Uczciwe granice systemu są mocniejsze niż obietnica, że „wykryjemy każdego”.

## Rekomendacja priorytetów
Plan nie ma rezerwy, więc najpierw to, co najwięcej daje rannemu przy najniższym koszcie:
1. **R-21 kroki 1–8**: to rdzeń DEMO, już rozpisany w US-01…US-19. Ten dokument pokazuje, jak się łączą.
2. **R-13** (brak zgody na lokalizację, ~0,5 h): luka w DEMO, bez której SOS może się zablokować.
3. **R-21 kroki 9–11, R-04, R-19** (status „pomoc w drodze” i zamknięcie): „reakcja” z kryterium praktycznego zastosowania (20%).
4. **R-07** (dźwięk i światło, ~1 h): najtańszy sposób na brak GPS i mocny moment na scenie.
5. **R-06** (QR czytelny bez aplikacji, ~1 h): rozszerza zasięg poza użytkowników ISKRY.
6. **R-09** (sygnał „nadal czekam”, ~1,5 h): jedyne pokrycie przypadku „SOS, potem utrata przytomności”.

Pozostałe zostają w P1/P2 albo nie wymagają kodu (R-15).
