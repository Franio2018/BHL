# Historyjki: perspektywa osoby rannej

> Uzupełnienie [USER_STORIES.md](USER_STORIES.md) (5.12). Historyjki mają oznaczenia `R-xx`, żeby nie myliły się z `US-xx`. Przy każdej jest sytuacja (A–D) i priorytet. **DEMO/US** oznacza, że historyjka już istnieje.
>
> Powiązane: [DECYZJE.md](DECYZJE.md) (B4, B5, B14, B16, B17, B18, C9), [JAKOSC_DANYCH.md](JAKOSC_DANYCH.md).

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
- [ ] Skanujący z ISKRĄ automatycznie dopisuje swoją pozycję jako `PROXIMITY_FIX` rannego. Działa także w sytuacji B.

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
- [ ] Nowe zdarzenie z tego samego telefonu aktualizuje istniejący incydent zamiast tworzyć nowy (B14).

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
- [ ] Adres z podpowiedziami z lokalnej listy adresów dzielnicy (`src: 'address'`, zob. JAKOSC_DANYCH.md).
- [ ] **Szybkie przyciski miejsca w budynku:** [Piwnica] [Parter] [1] [2] [3+] [Klatka schodowa]. Przydatne także przy działającym GPS (A), bo GPS nigdy nie mówi, które to piętro.
- [ ] Ewentualnie krótki opis do 30 znaków, bez polskich znaków (zgodność z SMS w P2).

### R-12 · „Czy jesteś w tym miejscu?”
`B` · DEMO lub MVP (US-03, `LOCATION_CONFIRM`)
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

### Diagram

```mermaid
sequenceDiagram
    autonumber
    participant R as Telefon rannego
    participant K as Telefon kuriera / przechodnia
    participant W as Węzeł w schronie (laptop)
    participant S as Dashboard dyspozytora

    R->>R: Przytrzymanie 2 s: zdarzenie SOS (podpis Ed25519, id = SHA-256)
    R->>R: Zapis w IndexedDB, status „zapisane na telefonie”
    R->>R: 5 s na „Cofnij”, zdarzenie jeszcze nie trafia do kolejki
    alt Telefon rannego jest w sieci węzła
        R->>W: Sync: lista znanych id, brakujące zdarzenia w kolejności UC-21
    else Brak sieci
        R->>K: QR: paczka zdarzeń, których węzeł jeszcze nie ma
        K->>K: Weryfikacja podpisów, zapis, PROXIMITY_FIX rannego
        Note over K: Kurier idzie do schronu, może po drodze przekazać dalej
        K->>W: Kurier łączy się z hotspotem: sync
    end
    W->>W: Weryfikacja podpisu, odrzucenie duplikatów po id, zapis do JSONL
    W->>S: Rozesłanie na żywo przez WebSocket (< 2 s)
    S->>S: Przeliczenie incydentów: klastrowanie, wiarygodność, najlepsza pozycja
    S->>W: Dyspozytor: „Wyślij pomoc”, zdarzenie ASSIGN
    W-->>K: ASSIGN wraca przy kolejnym sync
    K-->>R: …i dalej przez QR lub węzeł: „pomoc w drodze”
```

### Kroki szczegółowo

| # | Gdzie | Co się dzieje | Dane | Co widzi ranny |
|---|---|---|---|---|
| 1 | Telefon rannego | Przytrzymanie 2 s tworzy zdarzenie `SOS`. Pozycja według US-03 (fix ≤ 3 s, ostatnia znana albo `noLocation`). Bateria (UC-50). | `{type: 'SOS', author, ts, data: {loc, battery}}` podpisane kanonicznym JSON (B5). `id` = SHA-256. | Pierścień postępu, wibracja |
| 2 | Telefon rannego | Zapis do IndexedDB, zanim interfejs pokaże sukces (definicja „gotowe”). `navigator.storage.persist()` chroni bazę przed usunięciem. | Wiersz w tabeli `events`, flaga `atNode: false` (B17) | „📱 SOS zapisane na telefonie” |
| 3 | Telefon rannego | Przez 5 s zdarzenie **nie trafia do kolejki wysyłki**, więc „Cofnij” usuwa je bez śladu (B4). Potem ankieta (R-03) i dalsze zdarzenia uzupełniające z `ref` do SOS. | `SURVEY`, `LOCATION_UPDATE` (opcjonalnie) | Przycisk „Cofnij” z odliczaniem |
| 4a | Telefon → węzeł | **Jest sieć węzła:** sync. Telefon wysyła listę znanych `id`, węzeł odsyła brakujące i prosi o swoje. Wysyłka w kolejności UC-21 (SOS pierwsze). | Zdarzenia JSON przez `wss://` | — |
| 4b | Telefon → kurier | **Brak sieci:** QR (US-09, US-10). Nadawane są tylko zdarzenia z `atNode: false`, z limitem ~8 KB, w kolejności UC-21 (B16). Kurier weryfikuje podpisy, zapisuje i dopisuje `PROXIMITY_FIX` rannego (5 m). | Paczka CBOR + deflate w klatkach QR | „🤝 przekazane dalej” |
| 5 | Kurier → (kolejny kurier) → węzeł | Kurier przenosi zdarzenia (UC-20). Może przekazać je dalej przez QR kolejnej osobie. Po połączeniu z hotspotem następuje sync jak w 4a. | To samo zdarzenie, ten sam `id`, ten sam podpis | — |
| 6 | Węzeł | **Przyjęcie:** weryfikacja podpisu (zły podpis: odrzucenie i log, UC-30), duplikat po `id` jest pomijany, zapis do JSONL (restart węzła nie gubi danych). Zapis `PROXIMITY_FIX` urządzenia, które się połączyło (50 m), tylko dla zdarzeń, których jest autorem (C8). Odpowiedź do telefonu: lista przyjętych `id`, więc telefon ustawia `atNode: true`. | Linia w `events.jsonl` | Telefon, który się połączył: „czeka: 0” (UC-25) |
| 7 | Węzeł → dashboard | Rozesłanie nowego zdarzenia do wszystkich podłączonych klientów, w tym dashboardu, w < 2 s (US-08). | WebSocket | — |
| 8 | Dashboard | **Przeliczenie widoku** (dane się nie zmieniają, zmienia się tylko widok): SOS z tego samego telefonu łączy się w jeden incydent, z różnych telefonów nigdy (B14). Wiarygodność (US-16), najlepsza pozycja jako okrąg (US-19), etykieta jakości (JAKOSC_DANYCH.md). SOS na górze listy, pulsująca ikona. | Widok liczony z dziennika | — |
| 9 | Dashboard → węzeł | Dyspozytor klika **„Wyślij pomoc”**, co tworzy zdarzenie `ASSIGN {ref: id SOS}` podpisane kluczem sztabu. | `ASSIGN` | — |
| 10 | Węzeł → telefony | `ASSIGN` trafia do wszystkich przy kolejnym sync. Kurier, który wraca w teren, zabiera je ze sobą. | Ten sam mechanizm co 4a i 4b, w drugą stronę | — |
| 11 | → telefon rannego | Gdy `ASSIGN` dotrze do telefonu rannego (sync albo QR), status się zmienia. Zamknięcie przez ekipę (`CLOSE`, R-19) wraca tą samą drogą. | `ASSIGN`, `CLOSE` | „✅ sztab przyjął · 🚑 pomoc w drodze” (R-04) |

### Gwarancje i ich granice

| Gwarancja | Jak zapewniona | Granica |
|---|---|---|
| **Nic nie ginie po drodze** | Każdy telefon i węzeł trzyma całe zdarzenie, a wysyłka jest powtarzana do skutku (flaga `atNode`). | **Jeśli telefon rannego zostanie zniszczony, zanim zdarzenie opuści go choć raz, zgłoszenie przepada.** Dlatego R-06 (QR dla przechodnia) jest tak ważne. |
| **Nic się nie podwaja** | `id` = hash treści. To samo SOS dostarczone dwiema drogami (QR i hotspot) to jeden wiersz. | — |
| **Nikt nie zmieni treści po drodze** | Podpis Ed25519 sprawdzany przez kuriera, węzeł i dashboard. | Podpis nie chroni przed sztucznym tłumem ani przed zmianą danych przez osobę bez uprawnień (C4, decyzje odłożone). |
| **Najważniejsze idzie pierwsze** | Kolejność UC-21 w każdym kanale. | — |
| **Ranny wie, co się dzieje** | Status z kroków 2, 4b, 6 i 11. | Telefon nie wie, czy SOS dotarło, dopóki nie wróci odpowiedź. Status mówi to wprost (R-04). |
| **Przerwanie w połowie nic nie psuje** | Sync i import QR są idempotentne: powtórzenie daje ten sam wynik. | — |

### Kryteria akceptacji
- [ ] **Droga bezpośrednia (A, telefon w sieci węzła):** od końca okna „Cofnij” do pojawienia się SOS na dashboardzie mija < 5 s.
- [ ] **Droga przez kuriera (B, brak sieci):** SOS z telefonu A trafia przez QR do telefonu C, a po połączeniu C z hotspotem pojawia się na dashboardzie w < 5 s od połączenia. Na dashboardzie widać źródło: „przez kuriera”.
- [ ] To samo SOS dostarczone obiema drogami tworzy na dashboardzie **jeden** incydent.
- [ ] Zdarzenie z naruszonym podpisem zostaje odrzucone na pierwszym urządzeniu, które je otrzyma, i nie trafia na dashboard.
- [ ] Restart węzła w trakcie demo nie gubi żadnego zdarzenia.
- [ ] *(rezerwa MVP)* Po kliknięciu „Wyślij pomoc” telefon rannego po najbliższym sync pokazuje „pomoc w drodze”.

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
