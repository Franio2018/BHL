# Model danych: ISKRA

> Kontrakt dla całego zespołu: na tych typach piszemy telefon, węzeł i dashboard. Rozwija decyzje A1–A3, A6, B5, B12 i B22 z [DECYZJE.md](DECYZJE.md). Na jego podstawie powstaje `core/events.ts`.
>
> Ustalone 5.12: `ts` to zegar urządzenia · ID punktu to `id` zdarzenia `POINT` · żywność w racjach, leki w sztukach · pozycja jako `lat/lon + acc + fixTs` · **podział danych według B22**: pełny dziennik na węźle, a na telefonie skrzynka nadawcza i migawka stanu · **B24**: droga danych (`via`, `receivedAt`) w migawce, plik klucza „seed”, zgłoszenie ze starą pozycją poza `seed.json`, `SURVEY` z rannymi jako „medyczne”. · **B25** (do akceptacji osoby od modelu danych): `ASSIGN` w DEMO bez ekip, `mine` w migawce mieszkańca, `assigned` w `Incident` i `SosState`.

## Zasady
1. **Wszystko jest zdarzeniem.** Zdarzeń nie zmieniamy ani nie usuwamy z dziennika, tylko dopisujemy nowe. Scalanie danych to suma zbiorów po `id` (G-Set).
2. **Pełny dziennik jest tylko na węźle (B22).** Telefon tworzy i podpisuje zdarzenia, nosi te, których węzeł jeszcze nie ma (**skrzynka nadawcza**), i dostaje od węzła gotowy obraz sytuacji (**migawka**). Cudzej historii nie przechowuje.
3. **Stan liczymy, a nie zapisujemy.** Zapasy, statusy, incydenty, wiarygodność i prognozy liczą czyste funkcje w `core/`. Węzeł liczy z nich migawkę, a telefon tym samym kodem nakłada na nią własną skrzynkę (np. własne zgłoszenie widać na mapie przed synchronizacją). Promień niepewności pozycji liczymy przy wyświetlaniu.
4. **Kody po angielsku, etykiety po polsku.** W danych jest `flood`, a w interfejsie „Zalanie”.

---

## 1. Koperta zdarzenia

```ts
type Event = {
  v: 1;            // wersja formatu, w podpisanej treści (B22)
  id: string;      // hex SHA-256 z kanonicznego JSON {v, type, author, ts, data}
  type: EventType;
  author: string;  // klucz publiczny Ed25519 urządzenia, hex (64 znaki)
  ts: number;      // ms od epoki, zegar urządzenia (B10)
  data: object;    // pola zależne od typu, zob. punkt 3
  sig: string;     // podpis Ed25519 nad 32 surowymi bajtami SHA-256 (nie nad tekstem hex), hex (128 znaków)
};
```

**Kanoniczny JSON:** klucze posortowane alfabetycznie na każdym poziomie, bez spacji, bez pól `undefined`, kodowanie UTF-8. **W podpisanej treści są tylko liczby całkowite** (pozycja w mikrostopniach, zob. punkt 2), bo ułamki mogą się inaczej zapisać po przejściu przez CBOR, a wtedy zmienia się `id` i podpis przestaje pasować. Ta sama funkcja liczy `id` przy tworzeniu zdarzenia, przy imporcie z WebSocketu i przy odbiorze z QR.

**Podpis:** `sig = ed25519.sign(sha256(kanonicznyJSON))`, czyli podpisujemy 32 bajty hasha. `id` to te same 32 bajty zapisane jako hex.

**Weryfikacja przy każdym imporcie** (UC-30, B22), na węźle i na telefonie odbierającym QR. Zdarzenie jest odrzucane i logowane, jeśli:
1. `v` jest nieznana,
2. przeliczone `id` nie zgadza się z podanym,
3. `sig` nie pasuje do klucza `author`,
4. `ts` jest ponad 5 min w przyszłości względem zegara odbiorcy (inaczej takie zdarzenie wygrywałoby „ostatni zapis wygrywa” na zawsze, B10),
5. `data` po serializacji ma ponad ~1 KB.

**Wersja formatu jest w podpisanej treści**, więc dodanie pola w przyszłości nie zmienia hashy starych zdarzeń: stare mają `v: 1`, nowe `v: 2`. To trzeba mieć od pierwszego zdarzenia, bo później zmiana formatu „rozjedzie” wszystkie `id`.

## 2. Typy pomocnicze

```ts
type Pos = {
  lat: number;    // mikrostopnie, liczba całkowita: Math.round(lat * 1e6), np. 52219812 (~10 cm)
  lon: number;    // mikrostopnie, liczba całkowita
  acc: number;    // dokładność GPS w metrach, zaokrąglona w górę do liczby całkowitej
  fixTs: number;  // kiedy złapano fix (ms), a nie kiedy wysłano zdarzenie
};

type HazardCategory = 'fire' | 'flood' | 'collapse' | 'gas' | 'accident' | 'roadblock';
type PointKind      = 'water' | 'power' | 'shelter' | 'pharmacy';
type Resource       = 'water' | 'food' | 'fuel' | 'meds' | 'people';
type PointStatus    = 'open' | 'full' | 'closed';
```

**Pozycja w liczbach całkowitych.** Na stopnie zamieniamy dopiero przy wyświetlaniu (`lat / 1e6`), w jednej funkcji w `core/`. Liczby całkowite zapisują się tak samo w JSON i CBOR, więc `id` się nie zmienia (punkt 1), a przy okazji są krótsze.

**Promień niepewności nie jest zapisywany.** Liczymy go przy wyświetlaniu: `r = acc + (teraz − fixTs) / 1000 × 1,4 m/s` (A6). Dzięki temu SOS, który godzinę czekał u kuriera, pokazuje się na mapie sztabu jako duży okrąg, a nie jako fałszywie dokładna pinezka.

**Jednostki zasobów:**
| Zasób | Jednostka | Prognoza (A11) |
|---|---|---|
| `water` | litry | 3 l / osobę / dobę |
| `food` | racje dzienne | 1 racja / osobę / dobę |
| `fuel` | litry | 2 l / h pracy agregatu, gdy `generator: true` |
| `meds` | sztuki opakowań | bez prognozy, tylko stan (B11) |
| `people` | osoby | — |

## 3. Typy zdarzeń

`ref` to zawsze `id` innego zdarzenia, którego dotyczy to zdarzenie.

### Poziom DEMO

| Typ | `data` | Kto tworzy |
|---|---|---|
| `POINT` | `{ name, kind, pos, capacity, generator, stock: {water, food, fuel, meds}, people }` | dane startowe (klucz „seed”) |
| `SOS` | `{ pos?, noLocation?, battery? }` | mieszkaniec, przycisk 🆘 |
| `HAZARD` | `{ category, pos?, noLocation?, battery? }` | mieszkaniec, kafelek w „Zgłaszam”. Bez `pos` zgłoszenie ma „miejsce nieznane” i nie jest łączone z innymi (C9). |
| `SURVEY` | `{ ref, injured? }` | mieszkaniec, przycisk „Są ranni” (B6) |
| `LOCATION_UPDATE` | `{ ref, pos }` | telefon, gdy złapie lepszy fix po SOS lub zgłoszeniu |
| `STOCK_DELTA` | `{ ref, resource, delta }` | operator punktu; `ref` = ID punktu |
| `POINT_STATUS` | `{ ref, status }` | operator punktu (w DEMO bez historyjki i testu konfliktu, US-14 w MVP; B25) |
| `ASSIGN` | `{ ref, team? }` | dyspozytor, przycisk „Wyślij pomoc” na dashboardzie (B25). `ref` = `id` SOS albo `Incident.id` (najstarsze zgłoszenie, B15). W DEMO bez `team`. |

### Poziom MVP (rezerwa)

| Typ | `data` | Uwagi |
|---|---|---|
| `LOCATION_CONFIRM` | `{ ref }` | „Czy jesteś w tym miejscu? [Tak]”. Zeruje wiek pozycji (C8). |
| `PROXIMITY_FIX` | `{ subject, pos, radius, via }` | `subject` = klucz nadawcy, `via`: `qr` (5 m) / `node` (50 m). Dotyczy tylko zdarzeń, których autorem jest `subject` (C8). |
| `CONFIRM` / `DENY` | `{ ref }` | „Też to widzę” / „Już nieaktualne” (UC-07). `ref` = konkretne zgłoszenie (B15). |
| `CLOSE` | `{ ref }` | „Jestem bezpieczny” albo zamknięcie przez ekipę. |
| `SURVEY` (pełna ankieta) | `{ ref, what?, people?, injured? }` | UC-49; w DEMO tylko `injured`. |
| `TEAM` | `{ name }` | dane startowe |
| `ASSIGN` (z ekipą) | `{ ref, team }` | `team` = `id` zdarzenia `TEAM`. Samo `ASSIGN` bez `team` jest w DEMO (B25). |
| `TASK_STATUS` | `{ ref, status }` | `accepted` / `en_route` / `done` |
| `HEARTBEAT` | `{ ref, pos?, battery?, awake? }` | R-09: co ~10 min w trybie czekania po SOS. `ref` = SOS, `awake` = odpowiedź na „Czy jesteś przytomny?” (brak pola = brak odpowiedzi). W skrzynce zostaje tylko najnowszy od danego autora. |

`battery` to procent 0–100 albo brak pola, gdy Battery API jest niedostępne (UC-50).

## 4. Przykłady

**Punkt z danych startowych:**
```json
{
  "v": 1, "id": "9f2c…e1", "type": "POINT", "author": "seed…", "ts": 1765000000000,
  "data": {
    "name": "Schron SP 12", "kind": "shelter",
    "pos": { "lat": 52219812, "lon": 20982311, "acc": 5, "fixTs": 1765000000000 },
    "capacity": 120, "generator": true,
    "stock": { "water": 400, "food": 150, "fuel": 60, "meds": 30 },
    "people": 48
  },
  "sig": "…"
}
```

**Zgłoszenie zalania i „Są ranni” z drugiego telefonu:**
```json
{ "v": 1, "id": "b71a…", "type": "HAZARD", "author": "4e1d…", "ts": 1765003600000,
  "data": { "category": "flood", "battery": 63,
            "pos": { "lat": 52221004, "lon": 20985120, "acc": 12, "fixTs": 1765003595000 } },
  "sig": "…" }

{ "v": 1, "id": "c03f…", "type": "SURVEY", "author": "4e1d…", "ts": 1765003602000,
  "data": { "ref": "b71a…", "injured": true }, "sig": "…" }
```

**SOS ze starą pozycją (ostatni fix 14 min wcześniej, więc promień ≈ 1,2 km):**
```json
{ "v": 1, "id": "e5d2…", "type": "SOS", "author": "77ab…", "ts": 1765004440000,
  "data": { "battery": 8,
            "pos": { "lat": 52218500, "lon": 20990010, "acc": 20, "fixTs": 1765003600000 } },
  "sig": "…" }
```

**Dwie zmiany zapasu wody zapisane offline (100 − 10 − 5 = 85 l po synchronizacji):**
```json
{ "v": 1, "type": "STOCK_DELTA", "author": "aa01…", "data": { "ref": "9f2c…e1", "resource": "water", "delta": -10 }, … }
{ "v": 1, "type": "STOCK_DELTA", "author": "bb02…", "data": { "ref": "9f2c…e1", "resource": "water", "delta": -5 }, … }
```

## 5. Przechowywanie (B22)

Jedna baza na urządzenie i jeden wspólny kod w `core/`. Zapis zdarzeń idzie przez interfejs `EventStore` z B22:

```ts
// core/store.ts
interface EventStore {
  put(events: Event[]): Promise<string[]>  // id przyjętych (nowych lub już znanych)
  has(id: string): Promise<boolean>
  all(): Promise<Event[]>
  remove(ids: string[]): Promise<void>     // tylko telefon: potwierdzone przez węzeł albo przeterminowane
}
// app/:    DexieStore  → skrzynka nadawcza na telefonie
// server/: SqliteStore → pełny dziennik na węźle (zapas: JsonlStore)
// testy:   MemoryStore → Vitest dla core/
```

### Telefon: IndexedDB przez Dexie

```
outbox:   id (klucz), type, ts, author, ref + lokalne: via ('self'|'qr'), receivedAt
snapshot: jeden wiersz: ostatnia migawka od węzła (zastępowana w całości przy każdym sync)
meta:     key (klucz) → value
```

- **`outbox` to skrzynka nadawcza**, czyli `EventStore` na telefonie. Trafiają do niej własne zdarzenia (`via: 'self'`) i cudze, odebrane przez QR (`via: 'qr'`), które telefon niesie jako kurier. Zdarzenie znika ze skrzynki, gdy węzeł potwierdzi jego przyjęcie (`ack`) albo gdy się przeterminuje.
- **Kolumny lokalne są poza podpisaną treścią.** Przy wysyłce dalej wysyłamy tylko `{v, id, type, author, ts, data, sig}`.
- **Przez pierwsze 5 s zdarzenie nie wychodzi z telefonu**, bo działa „Cofnij” (B4). „Cofnij” po prostu usuwa je ze skrzynki.
- **„Czeka” w pasku stanu** (UC-25) to liczba zdarzeń w skrzynce. Flaga `atNode` z wcześniejszej wersji nie jest potrzebna (B17).
- **Przeterminowanie skrzynki** (TTL, wzór `stale` z CoT, zob. JAKOSC_DANYCH.md). Czas liczony lokalnie według typu, nie zapisywany w zdarzeniu:

  | Typ | Ile czeka w skrzynce |
  |---|---|
  | `SOS`, `SURVEY` | bez limitu, do potwierdzenia przez węzeł |
  | `HAZARD`, `LOCATION_UPDATE` | 24 h (nowszy `LOCATION_UPDATE` do tego samego `ref` zastępuje starszy) |
  | `STOCK_DELTA`, `POINT_STATUS` | 24 h |

  Limit rozmiaru skrzynki: ~500 zdarzeń. Po jego przekroczeniu usuwamy najpierw najstarsze o najniższym priorytecie (odwrotność `prioritize`), a SOS nigdy.
- **`meta`** trzyma: klucz prywatny i publiczny urządzenia, adres węzła, rolę (A13), filtry mapy i czas ostatniej synchronizacji.

### Migawka (snapshot)

Gotowy obraz sytuacji policzony przez węzeł. Telefon go nie zmienia, tylko wyświetla i nakłada na niego własną skrzynkę.

```ts
type Snapshot = {
  nodeId: string;        // klucz publiczny węzła
  generatedAt: number;   // ms
  view: 'resident' | 'staff';
  points: PointState[];
  incidents: Incident[];
  sos?: SosState[];      // tylko w widoku 'staff'
  mine?: MineState[];    // tylko w widoku 'resident', liczone dla urządzenia z hello (B25)
};

type PointState = {
  id: string; name: string; kind: PointKind; pos: Pos;
  status: PointStatus; people: number; capacity: number; generator: boolean;
  stock: { water: number; food: number; fuel: number; meds: number };
  updatedAt: number;                                  // świeżość (UC-51)
  forecast: { hours: number; resource: Resource; color: 'red' | 'yellow' | 'green' };
};

type Incident = {
  id: string;            // id najstarszego zgłoszenia według (ts, id) (B15)
  category: HazardCategory; pos: Pos; uncertain: boolean;
  reports: number; score: number; label: 'verified' | 'uncertain' | 'false_alarm';
  injured: boolean; firstTs: number; lastTs: number;
  reportIds: string[];   // potrzebne do „to zgłoszenie już istnieje” (C5) i do CONFIRM/DENY
  assigned: boolean;     // jest ASSIGN na dowolne zgłoszenie z reportIds (B25)
  via: Via; receivedAt: number;  // droga i czas przyjęcia najnowszego zgłoszenia (B24)
};

type SosState = {
  id: string; pos?: Pos; battery?: number; injured?: boolean; ts: number;
  assigned: boolean;     // jest ASSIGN na ten SOS (B25)
  via: Via; receivedAt: number;  // droga i czas przyjęcia najnowszego zdarzenia tego SOS (B24)
};

type Via = 'ws' | 'relay' | 'qr' | 'seed';  // zob. „Węzeł”, kolumna via

type MineState = {       // B25: status własnych zgłoszeń, bez danych innych osób
  id: string;            // id własnego SOS albo HAZARD
  type: 'SOS' | 'HAZARD';
  status: 'received' | 'assigned';  // 'closed' w MVP (CLOSE)
};
```

- **Droga danych (B24, US-20).** `Incident` i `SosState` mają `via` i `receivedAt` **najnowszego** zdarzenia, które je zmieniło (zgłoszenie, `LOCATION_UPDATE`, `SURVEY`). Dashboard pokazuje z tego „na żywo” (`ws`) albo „przez kuriera, X min temu” (`relay`, `qr`). Wiek pozycji liczymy z `pos.fixTs`. **Źródło pozycji** (GPS, potwierdzona, z QR, z hotspotu) zostaje w MVP razem z `LOCATION_CONFIRM` i `PROXIMITY_FIX` (C8): w DEMO każda pozycja pochodzi z GPS albo z trybu demo.

- **Status własnych zgłoszeń (B25, US-22).** `mine` zawiera każde `SOS` i `HAZARD`, którego `author` = `device` z `hello`, ze statusem `received` (jest w dzienniku węzła) albo `assigned`. `HAZARD` jest `assigned`, gdy `ASSIGN` wskazuje dowolne zgłoszenie z jego incydentu; `SOS` tylko przy `ASSIGN` na ten SOS (B14). Liczone z `author`, a nie z tego, kto przyniósł zdarzenie, więc zgłoszenie dostarczone przez kuriera autor widzi przy własnym połączeniu. Przekaz statusu przez kuriera (`receipts`, HISTORIE_RANNY.md) zostaje w MVP.
- **Dwa widoki** (B22, UC-52 w wersji minimalnej): mieszkaniec dostaje `resident` bez listy SOS i bez kluczy autorów; sztab i ekipy dostają `staff`. Węzeł wybiera widok według roli z `hello`.
- **Pierwsza migawka jest dołączona do aplikacji.** Przy budowaniu PWA liczymy migawkę z `seed-events.json` (zob. „Dane startowe”) i zapisujemy ją jako plik w cache. Bez tego telefon, który nigdy nie połączył się z węzłem, miałby pustą mapę zasobów.

### Węzeł (laptop): SQLite przez `node:sqlite` (B12)

```sql
CREATE TABLE events (
  id TEXT PRIMARY KEY, v INTEGER, type TEXT, author TEXT, ts INTEGER,
  ref TEXT, data TEXT, sig TEXT,          -- data jako JSON
  receivedAt INTEGER, via TEXT            -- lokalne: 'ws' | 'relay' | 'qr' | 'seed' (B24)
);
CREATE INDEX events_type_ts ON events(type, ts);
CREATE INDEX events_ref ON events(ref);
```

- **`via` ustala węzeł przy przyjęciu (B24):** `ws`, gdy zdarzenie przyszło przez WebSocket od swojego autora (`author` = `device` z `hello`); `relay`, gdy przez WebSocket od innego urządzenia, czyli kuriera; `qr`, gdy węzeł sam odebrał paczkę QR; `seed` dla danych startowych i zdarzeń z `npm run demo:stale`. Drugie przyjęcie znanego `id` nie zmienia `via` ani `receivedAt`.
- Dziennik tylko rośnie (`remove` nie jest używane). `id` jako klucz główny sam odrzuca duplikaty, a transakcja chroni przed uciętym zapisem.
- Węzeł weryfikuje każde zdarzenie przed zapisem (punkt 1).
- Jeśli `node:sqlite` nie zadziała w wersji Node z `.nvmrc`, zapas to `JsonlStore`: jedno zdarzenie na linię w `events.jsonl` (B12).

### Dashboard sztabu: bez własnego magazynu (B22)
Widok w tej samej PWA. Pokazuje migawkę `staff` od węzła i dostaje zmiany na żywo. Swoje akcje (w DEMO: `ASSIGN` z przycisku „Wyślij pomoc”, B25) wysyła do węzła jako zdarzenia (`push`). Nie zapisuje zdarzeń w IndexedDB, żeby nie powstała druga kopia danych obok bazy węzła. W `meta` trzyma tylko własny klucz do podpisu.

### Dane startowe: `seed/seed.json`
- Lista punktów i ekip **bez podpisów**, a obok niej stałe pozycje telefonów A, B i C dla trybu demo (`demoPhones`, nie są zdarzeniami: telefon w trybie demo bierze z nich `pos` z `fixTs` = chwila zgłoszenia) oraz opis zgłoszenia ze starą pozycją (`staleHazard`, zob. niżej). Skrypt `npm run seed` **przy budowaniu** zamienia je na zdarzenia `POINT` i `TEAM` podpisane kluczem „seed”, ze **stałym `ts`** zapisanym w `seed.json`, i zapisuje gotowy plik `seed-events.json`. Węzeł importuje ten plik przy starcie (duplikaty są pomijane), a build PWA liczy z niego pierwszą migawkę. Zdarzenia przechodzą tę samą ścieżkę importu co reszta (T-03).
- **Dlaczego nie podpisywać przy starcie węzła:** `ts` byłby czasem startu, więc `id` punktów w migawce dołączonej do aplikacji różniłyby się od `id` w bazie węzła. ID punktu to `id` zdarzenia `POINT`, więc `STOCK_DELTA` wysłany z telefonu przed pierwszym sync wskazywałby punkt, którego węzeł nie zna, a po restarcie węzła z pustą bazą każdy schron istniałby podwójnie. Podpis Ed25519 jest deterministyczny, więc z tych samych danych i stałego `ts` wszędzie powstaje identyczne zdarzenie.
- **Klucz „seed” (B24):** plik `seed/seed.key`, jedna linia: 64 znaki hex (32 bajty klucza prywatnego Ed25519). Nie jest `.pem`, więc `.gitignore` go nie pomija i plik leży w repo. Klucz publiczny skrypt liczy z prywatnego. Na demo to w porządku. W prawdziwym wdrożeniu dane punktów podpisuje klucz sztabu (UC-55).
- **Zgłoszenie ze starą pozycją (C8, T-03, B24) nie jest w `seed-events.json`.** Przy stałym `ts` promień `acc + (teraz − fixTs) × 1,4 m/s` rośnie z prawdziwym czasem, więc kilka godzin po buildzie okrąg miałby dziesiątki kilometrów. Zamiast tego `npm run demo:stale` tuż przed pokazem podpisuje kluczem „seed” jedno zdarzenie `HAZARD` z `staleHazard` w `seed.json`, z `ts` = teraz i `fixTs` = teraz − `ageMin` (14 min), i zapisuje je do bazy węzła tą samą ścieżką importu (`via: 'seed'`). Skrypt pomija zapis, jeśli w bazie jest już `HAZARD` autora „seed” młodszy niż 1 h, więc ponowne uruchomienie nie mnoży okręgów. Krok wchodzi do listy kontrolnej przed demo (`docs/DEMO_SETUP.md`). Okrąg i tak rośnie w trakcie pokazu (~85 m na minutę), co jest zamierzone.

## 6. Stan liczony z dziennika (`core/`)

Funkcje bez efektów ubocznych: dostają listę zdarzeń i zwracają stan. Na węźle zdarzenia mają dołączone lokalne kolumny `via` i `receivedAt` (typ `StoredEvent = Event & { via?: Via; receivedAt?: number }`), z których `incidents` i `sosList` wypełniają pola drogi danych. Bez tych kolumn (telefon, testy) przyjmujemy `via: 'ws'` i `receivedAt: ts`. **Węzeł** liczy nimi migawkę z całego dziennika po każdej zmianie. **Telefon** używa tych samych funkcji, żeby nałożyć własną skrzynkę na migawkę: wynik to `merge(snapshot, outbox)`.

| Funkcja | Zwraca | Gdzie |
|---|---|---|
| `points(events)` | `PointState[]`: dane z `POINT` + zapasy (stan początkowy + Σ `delta`) + status (LWW po `(ts, author)`) + `updatedAt` | węzeł |
| `forecast(point, norms)` | godziny na każdy zasób, minimum z nazwą zasobu, kolor (< 12 h czerwony, < 24 h żółty) | węzeł, telefon operatora (natychmiastowy podgląd po `STOCK_DELTA`) |
| `incidents(events)` | `Incident[]`: zgłoszenia `HAZARD` przetwarzane w kolejności `(ts, id)`, żeby wynik nie zależał od kolejności napływu (C6), i połączone według A10, najlepsza znana pozycja, wynik i etykieta wiarygodności (B1), czy są ranni | węzeł; telefon dla własnych zgłoszeń (C5) |
| `sosList(events)` | `SosState[]`: SOS (nigdy nie łączone, B14) + najnowsza pozycja + `SURVEY` | węzeł (widok `staff`) |
| `merge(snapshot, outbox)` | migawka z naniesionymi zdarzeniami ze skrzynki: własne zgłoszenia na mapie, zmiany zapasów operatora, „to zgłoszenie już istnieje” | telefon |
| `snapshot(events, view, device?)` | `Snapshot` dla danego widoku; dla `resident` z `device` dokłada `mine` (B25) | węzeł, build PWA (pierwsza migawka, bez `mine`) |
| `prioritize(events, budgetBytes?)` | kolejność wysyłki: SOS (z jego `LOCATION_UPDATE` i `SURVEY`) → medyczne: `SURVEY` z `injured: true` i `HAZARD`, do którego się odnosi, zgłoszenie przed ankietą (B6, B24) → zasoby (`STOCK_DELTA`, `POINT_STATUS`) → reszta (UC-21). W obrębie grupy starsze najpierw według `(ts, id)` | telefon (WebSocket, QR, limit skrzynki) |
| `radius(pos, now)` | promień niepewności w metrach | mapy |

## 7. Na łączach

**WebSocket** (JSON, ten sam serwer i port co PWA):
```
telefon → węzeł:  { t: 'hello',    device, role }          // przy połączeniu
telefon → węzeł:  { t: 'push',     events: [...] }         // zawartość skrzynki, w kolejności z prioritize
węzeł → telefon:  { t: 'ack',      ids: [...] }            // przyjęte (nowe lub już znane) → telefon je usuwa
węzeł → telefon:  { t: 'reject',   ids: [...], reason }    // odrzucone przy weryfikacji → telefon je usuwa i loguje
węzeł → telefon:  { t: 'snapshot', snapshot }              // świeża migawka dla roli z hello
węzeł → wszyscy:  { t: 'snapshot', snapshot }              // na żywo po każdej zmianie (US-08); osobno dla każdego połączenia, bo `mine` zależy od device (B25)
```
- Na demo węzeł rozsyła na żywo **całą migawkę**: przy kilkudziesięciu punktach i incydentach to kilka KB. Wysyłanie samych zmian to optymalizacja na później.
- Sync uruchamia się co 10 s i po zdarzeniu `online` (A7), a także od razu po dodaniu zdarzenia do skrzynki (po 5 s na „Cofnij”).
- To mniej kodu niż wymiana list `id` w obie strony: nie ma `have`/`need` ani flagi `atNode`.

**Paczka QR** (A8, B16): CBOR z **zawartością skrzynki** nadawcy, bez pola `id`, bo odbiorca przelicza je z treści (C6, ~18% mniej klatek). `author` (32 B) i `sig` (64 B) idą w CBOR jako **surowe bajty**, a nie tekst hex, co oszczędza ~96 B na zdarzeniu (~40%); odbiorca zamienia je z powrotem na hex przed przeliczeniem `id` i weryfikacją. Maksymalnie ~8 KB w kolejności z `prioritize`. Potem deflate i podział na klatki ≤ 400 B z nagłówkiem `(ID paczki, nr, K, hash)`. Odbiorca weryfikuje każde zdarzenie (punkt 1) i dopisuje je do **swojej** skrzynki z `via: 'qr'`, czyli od tej chwili niesie je dalej. Nadawca niczego nie usuwa, bo nie wie, czy zdarzenia dotrą do węzła. Usunie je dopiero po własnym `ack`.

## 8. Świadome uproszczenia (na pytania jury)
- **Zegar urządzenia zamiast zegara logicznego.** Rozjechany zegar może zaburzyć „ostatni zapis wygrywa” i okno deduplikacji. Na demo zegary są zsynchronizowane, a zegar Lamporta jest w planach rozwoju (B10).
- **Klucz prywatny urządzenia leży w IndexedDB jako zwykły tekst.** Biblioteka `@noble` nie daje kluczy, których nie da się wyciągnąć. W aplikacji natywnej klucz trafi do systemowego magazynu kluczy (keystore).
- **Każdy może zmienić zapasy dowolnego punktu.** Podpis mówi, kto to zrobił, ale nie sprawdza uprawnień. Tokeny ról są w P1.
- **Telefon bez kontaktu z węzłem widzi tylko swoje zdarzenia, to, co przyniósł mu kurier, i migawkę z ostatniej synchronizacji** (albo pierwszą, dołączoną do aplikacji). Przy pełnej replikacji byłoby tak samo, a za to telefon nie zapcha się historią całego kryzysu (B22). Na slajd: „telefon nosi tylko to, czego sztab jeszcze nie ma, i aktualny obraz sytuacji; historia jest na węzłach”.
- **Dane są podpisywane, ale nie szyfrowane.** Informacje kryzysowe są współdzielone z założenia. Pola prywatne (profil ICE, UC-04) będą w przyszłości szyfrowane kluczem sztabu.
