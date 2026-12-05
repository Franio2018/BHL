# Model danych ISKRY 2.0

> **Kontrakt dla całego zespołu.** Na tych formatach piszemy Kotlin (telefon), TypeScript (`core/`, węzeł, dashboard) i wektory testowe. Zmiana tylko po uzgodnieniu z osobą odpowiedzialną za model danych.
>
> Zachowujemy zasady z modelu danych wersji 1 (tag `v1-pwa`): wszystko jest zdarzeniem, zdarzeń nie zmieniamy, `id` = SHA-256 treści, podpis Ed25519, pozycja w liczbach całkowitych, stan liczony z dziennika. **Zmieniamy format na łączu** (CBOR zamiast JSON) i dodajemy potwierdzenia od węzła.

## Zasady
1. **Wszystko jest zdarzeniem.** Scalanie to suma zbiorów po `id` (G-Set). Zapasy to zmiany +/− (PN-Counter), status punktu to „wygrywa najnowszy” z remisem `(ts, author)` (LWW-Register).
2. **Podpisujemy bajty, a nie obiekt.** Treść zdarzenia jest kodowana raz, przez autora. Każdy, kto ją potem przekazuje, przechowuje i wysyła **dokładnie te same bajty**. Hash i podpis liczy się z otrzymanych bajtów, więc Kotlin i TypeScript nie muszą umieć identycznie kodować (to był najczęstszy błąd w starym planie: kanoniczny JSON).
3. **Pośrednik może przekazać, ale nie może zmienić.** Wszystko, co pośrednik zmienia (licznik przeskoków, czas odbioru), jest **poza** podpisaną treścią.
4. **Tylko liczby całkowite** w treści. Pozycja w mikrostopniach, czas w ms, ilości w jednostkach z pkt 2.
5. **Kody po angielsku, etykiety po polsku.** W danych `flood`, w interfejsie „Zalanie”.

---

## 1. Zdarzenie na łączu

```
Wire  = CBOR array [ body: bstr, sig: bstr(64) ]
body  = CBOR map {
          "v":  1,                 // wersja formatu
          "t":  2,                 // kod typu zdarzenia, liczba 1–23 (1 bajt), tabela w pkt 3
          "a":  bstr(32),          // autor: klucz publiczny Ed25519
          "ts": uint,              // ms od epoki, zegar urządzenia autora
          "d":  map                // dane zależne od typu (pkt 3)
        }
id    = SHA-256(body)              // 32 bajty liczone z bajtów `body` dokładnie tak, jak przyszły
sig   = Ed25519.sign(sekret, id)   // podpis nad 32 bajtami `id`
```

- **Hex tylko do wyświetlania i logów.** `id` w tekście to 64 znaki hex. **Krótkie id** = pierwsze 8 bajtów `id`, używane w protokole mesh do list „co mam” i w `NODE_ACK`.
- **Autor koduje deterministycznie** (klucze mapy posortowane bajtowo według zakodowanej postaci, czyli krótsze najpierw, najkrótsze kodowanie liczb: RFC 8949 pkt 4.2.1; w TS `cborg` robi to domyślnie), żeby ten sam program zawsze dawał te same bajty. Odbiorca **nie sprawdza** kanoniczności i **nigdy nie koduje ponownie** cudzej treści.
- Węzeł i telefon zapisują `Wire` jako surowe bajty (`raw`). Zdekodowany widok to tylko pomoc dla kodu.

**Widok w TypeScripcie** (`core/src/events.ts`):
```ts
type Event = {
  id: string;          // hex 64
  v: 1;
  type: EventType;
  author: string;      // hex 64
  ts: number;
  data: Record<string, unknown>;
  sig: string;         // hex 128
  raw: Uint8Array;     // Wire, dokładnie jak przyszło; tylko to wysyłamy dalej
};
```

### Weryfikacja przy każdym przyjęciu (Ingest)
Zdarzenie jest odrzucane (i liczone w statystykach odrzuceń), jeśli:
1. `Wire` ma ponad **1024 B**,
2. nie da się go zdekodować albo brakuje `v`, `t`, `a`, `ts`, `d`,
3. `v` jest nieznana,
4. podpis nie pasuje do `a` i `id`,
5. `ts` jest ponad **5 min w przyszłości** względem zegara odbiorcy,
6. autor przekroczył limit ([PROTOKOL_MESH.md](PROTOKOL_MESH.md), pkt 7). **Zaufane węzły nie mają limitów** (wystawiają `NODE_ACK` przy każdej synchronizacji),
7. **tylko na węźle:** `d` nie pasuje do schematu typu (pkt 3).

**Nieznany typ `t`** przy znanym `v` i poprawnym podpisie: telefon go **przyjmuje i niesie dalej** z najniższym priorytetem, ale UI go nie pokazuje. Dzięki temu nowe typy działają, zanim wszyscy zaktualizują aplikację.

### Rozmiary (orientacyjnie)
| Zdarzenie | `Wire` | Mieści się w |
|---|---|---|
| `SOS` z pozycją, baterią i `ch` | ~190 B | pakiet LoRa (ładunek Meshtastic do 233 B), 2 SMS-y, ogłoszenie BLE 5 |
| `HAZARD` (`roadblock`) z pozycją i baterią | ~197 B | jw. |
| `SURVEY` | ~195 B | jw. |
| `CLOSE` | ~179 B | jw. |
| `LOCATION_UPDATE` | ~208 B | jw. |
| `ASSIGN` z 2 id w `also` | ~209 B | jw. |
| `NODE_ACK` z 8 krótkimi id | ~204 B | jw. (tyle najwyżej przez LoRa) |
| `NODE_ACK` z 16 krótkimi id | ~276 B | mesh, węzeł, SMS (3 części) |
| Migawka dzielnicy | 5–24 KB | tylko mesh i węzeł (ramka Nearby do 32 KB) |

Liczby po zmianie `t` na kod liczbowy (wcześniej tekst, np. `"LOCATION_UPDATE"` = 16 B, przez co `LOCATION_UPDATE` miało ~223 B). Typy, które mają szansę iść przez LoRa i SMS (`SOS`, `HAZARD`, `SURVEY`, `LOCATION_UPDATE`, `CLOSE`, `ASSIGN`, `NODE_ACK` z ≤ 8 id), muszą zmieścić się w **≤ 220 B** `Wire` (13 B zapasu do 233 B ładunku Meshtastic). Test rozmiaru liczy najgorszy przypadek: najdłuższa kategoria, wszystkie pola opcjonalne, największe liczby (`ts`, `fixTs` jako uint64, `acc` ≥ 256).

## 2. Typy pomocnicze

```ts
type Pos = {
  lat: number;    // mikrostopnie, int: Math.round(lat * 1e6)
  lon: number;    // mikrostopnie, int
  acc: number;    // dokładność w metrach, int, zaokrąglona w górę
  fixTs: number;  // kiedy złapano fix (ms), a nie kiedy wysłano zdarzenie
};

type HazardCategory = 'fire' | 'flood' | 'collapse' | 'gas' | 'roadblock' | 'accident';
type PointKind      = 'water' | 'power' | 'shelter' | 'pharmacy';
type Resource       = 'water' | 'food' | 'fuel' | 'meds' | 'people';
type PointStatus    = 'open' | 'full' | 'closed';
type Ref            = Uint8Array; // 32 B, id innego zdarzenia
type ShortId        = Uint8Array; // 8 B
```

| Zasób | Jednostka |
|---|---|
| `water` | litry |
| `food` | racje dzienne |
| `fuel` | litry |
| `meds` | opakowania |
| `people` | osoby |

## 3. Typy zdarzeń

Kolumna **Prio** to klasa w kolejce wysyłki ([LOGIKA.md](LOGIKA.md), `prioritize`): 0 = najpilniejsze. **TTL w torbie** to jak długo telefon niesie cudze zdarzenie, jeśli węzeł go nie potwierdzi.

**Kody typów** (pole `t`; w kodzie i w UI używamy nazw, kod tylko na łączu). Kodów nie zmieniamy i nie używamy ponownie; nowy typ dostaje kolejny numer.

| Kod | Typ | Kod | Typ | Kod | Typ |
|---|---|---|---|---|---|
| 1 | `POINT` | 7 | `NODE_ACK` | 13 | `DENY` |
| 2 | `SOS` | 8 | `STOCK_DELTA` | 14 | `HEARTBEAT` |
| 3 | `HAZARD` | 9 | `POINT_STATUS` | 15 | `TASK_STATUS` |
| 4 | `SURVEY` | 10 | `TEAM` | 16 | `NODE_CERT` |
| 5 | `LOCATION_UPDATE` | 11 | `ASSIGN` | 17 | `PROXIMITY_FIX` |
| 6 | `CLOSE` | 12 | `CONFIRM` | | |

### Etapy 1–3 (rdzeń)

| Typ | `d` | Kto tworzy | Prio | TTL w torbie |
|---|---|---|---|---|
| `SOS` | `{ pos?, noLocation?, battery?, ch? }` | mieszkaniec, przycisk 🆘 | 0 | do potwierdzenia |
| `SURVEY` | `{ ref, injured?, people?, what? }` | mieszkaniec: „Są ranni” albo ankieta po SOS | 0 gdy `injured`, inaczej 2 | do potwierdzenia |
| `HAZARD` | `{ category, pos?, noLocation?, battery? }` | mieszkaniec, kafelek w „Zgłaszam” | 1 gdy jest `SURVEY.injured`, inaczej 3 | 24 h |
| `LOCATION_UPDATE` | `{ ref, pos }` | telefon autora, gdy złapie lepszy fix | jak `ref` | 24 h; nowszy do tego samego `ref` zastępuje starszy |
| `CLOSE` | `{ ref, reason }` | **autor zdarzenia `ref`** (`safe`: „Jestem bezpieczny”, `mistake`) albo **zaufany węzeł** (`resolved`, po kliknięciu „Zamknij” na dashboardzie). `CLOSE` od kogokolwiek innego stan pomija (pkt 4). | 1 | 24 h |
| `NODE_ACK` | `{ ids: ShortId[] }` | **tylko zaufany węzeł** (pkt 4) | 0 | 48 h; nie jest „niepotwierdzone” i nie wraca do węzła (pkt 4) |
| `POINT` | `{ name, kind, pos, capacity, generator, stock: {water, food, fuel, meds}, people }` | dane startowe (klucz „seed”) | 4 | nie trafia do torby |
| `STOCK_DELTA` | `{ ref, resource, delta }` | operator punktu | 2 | 24 h |
| `POINT_STATUS` | `{ ref, status }` | operator punktu | 2 | 24 h |
| `TEAM` | `{ name }` | dane startowe (klucz „seed”) | 4 | nie trafia do torby |
| `ASSIGN` | `{ ref, team: ShortId, also?: ShortId[] }` | **tylko zaufany węzeł**, po kliknięciu „Wyślij pomoc” na dashboardzie | 0 | 24 h; nowszy do tego samego `ref` zastępuje starszy |

- `ch` w `SOS`: kanał, którym SOS po raz pierwszy wyszło z telefonu autora (`mesh` / `node` / `lora` / `sms` / `beacon`). Pole tylko informacyjne, ustawiane przy tworzeniu, jeśli wiadomo.
- `battery`: procent 0–100. Na Androidzie zawsze dostępny (`BatteryManager`).
- Bez `pos` zgłoszenie ma „miejsce nieznane” i nie jest łączone z innymi.
- **`ASSIGN` to „reakcja”:** sztab wysłał ekipę. `ref` = `id` zgłoszenia, któremu przydzielono pomoc: dla SOS samo SOS, dla incydentu jego `id` (najstarsze zgłoszenie). `team` = krótkie id zdarzenia `TEAM`. `also` = krótkie id najwyżej 2 innych zgłoszeń z tego samego incydentu, żeby ich autorzy też zobaczyli „Ekipa w drodze” bez migawki (więcej nie, bo `ASSIGN` musi się zmieścić w pakiecie LoRa; pozostali zgłaszający widzą status z migawki). Ponowny przydział do tego samego `ref` to nowe `ASSIGN`: wygrywa najnowsze według `(ts, id)`.

### Etapy 4–6 (rozszerzenia)

| Typ | `d` | Uwagi |
|---|---|---|
| `CONFIRM` / `DENY` | `{ ref }` | „Też to widzę” / „Już nieaktualne”; zasilają wiarygodność |
| `HEARTBEAT` | `{ ref, pos?, battery?, awake? }` | co ~10 min po SOS; w torbie tylko najnowszy od autora |
| `TASK_STATUS` | `{ ref, status }` | ekipa: `accepted` / `en_route` / `done` (`ref` = `ASSIGN`) |
| `NODE_CERT` | `{ node: bstr32, name, until }` | klucz sztabu poświadcza nowy węzeł (zastępuje listę zaufanych węzłów, pkt 4) |
| `PROXIMITY_FIX` | `{ subject: bstr32, pos, radius, via }` | telefon B widział telefon A w zasięgu radia: pozycja A ≈ pozycja B ± zasięg (Nearby ~50 m, latarnia ~300 m). Tylko dla zdarzeń, których autorem jest `subject`. |

## 4. Potwierdzenia i zaufane węzły

- `NODE_ACK` znaczy: „węzeł ma te zdarzenia w dzienniku”. Telefon po jego przyjęciu:
  - **cudze** zdarzenia o tych krótkich id usuwa z torby i wpisuje na listę nagrobków na 48 h (żeby nie przyjąć ich ponownie od sąsiada),
  - **własne** zostawia z polem `deliveredAt`, żeby UI pokazało „✓ Sztab otrzymał”.
- **Fałszywe potwierdzenie to atak**: ktoś mógłby „uciszyć” cudze SOS. Dlatego `NODE_ACK` przyjmujemy tylko od klucza z listy **zaufanych węzłów**:
  - wersja 1: lista kluczy publicznych węzłów wkompilowana w aplikację (`seed/nodes.json`, tylko klucze publiczne),
  - etap 6: `NODE_CERT` podpisany kluczem sztabu, którego klucz publiczny jest w aplikacji.
- `NODE_ACK` od niezaufanego klucza: odrzucony i niezapisany.
- **Ta sama zasada dotyczy `ASSIGN`.** Fałszywe „Ekipa w drodze” mogłoby sprawić, że poszkodowany przestanie wzywać pomocy, więc przyjmujemy je tylko od zaufanego węzła. Dashboard nie podpisuje niczego sam: wysyła prośbę do węzła, a węzeł tworzy `ASSIGN` swoim kluczem.
- **`CLOSE` liczy się tylko od autora `ref` albo od zaufanego węzła.** Inaczej każdy mógłby zamknąć cudze SOS (`mistake`), czyli uciszyć je tak samo jak fałszywym `NODE_ACK`. Telefon może takie `CLOSE` przenosić (nie zawsze zna autora `ref`), ale `incidents()`, `sosList()` i `merge()` je pomijają. Ekipa zamyka zgłoszenie przez węzeł (dashboard, a w E6 `TASK_STATUS: done`, które węzeł zamienia na `CLOSE resolved`).
- Jedno `NODE_ACK` zawiera najwyżej **16** krótkich id, a przez LoRa najwyżej **8**. Węzeł wystawia ich tyle, ile trzeba.

### Potwierdzenia się nie zapętlają
Bez tych reguł `NODE_ACK` wracałby do węzła, węzeł potwierdzałby go nowym `NODE_ACK` (nowe `ts`, nowe `id`) i tak bez końca, a nagrobek po „potwierdzeniu potwierdzenia” zatrzymywałby oryginalne `NODE_ACK`, zanim dotrze do telefonów niosących zgłoszenie.
1. **Zdarzeń zaufanych węzłów (`NODE_ACK`, `ASSIGN`, `CLOSE resolved`, migawka) telefon nie wysyła do węzła** w `/api/sync` ani przez bramki LoRa i SMS. Rozsyła je tylko do innych telefonów.
2. **Nie są „niepotwierdzone”:** nie włączają trybu aktywnego, nie skracają odstępu synchronizacji i nie liczą się do „niosę N” w UI.
3. **Węzeł nigdy nie potwierdza zdarzeń zaufanego węzła.** Jeśli takie dostanie, zapisuje je (dziennik jest idempotentny) i nic nie odpowiada.
4. **Węzeł nie tworzy drugiego potwierdzenia dla tego samego `id`.** Trzyma tabelę `acks(id8 → id NODE_ACK)`. Gdy telefon odda zdarzenie, które węzeł już potwierdził, węzeł odsyła **istniejący** `raw` tego `NODE_ACK`. Nowe `NODE_ACK` powstaje tylko dla zdarzeń, których jeszcze nie potwierdził.
5. Telefon nie wpisuje nagrobka dla samego `NODE_ACK`. `NODE_ACK` znika z torby po TTL (48 h).
6. Wektor testowy `testvectors/ack.json`: torba z `NODE_ACK` oddana węzłowi → węzeł nie wystawia nowego `NODE_ACK`; ponowne oddanie potwierdzonego zgłoszenia → ten sam `raw` `NODE_ACK`.

## 5. Migawka

Obraz sytuacji policzony przez węzeł funkcją `snapshot()` z `core/`. **Podpisana**, więc może płynąć przez mesh.

```
SignedSnapshot = CBOR array [ body: bstr, sig: bstr(64) ]
body = CBOR map { "node": bstr32, "gen": uint ms, "view": "resident" | "staff",
                  "points": [...], "incidents": [...], "sos"?: [...] , "acked"?: [ShortId...] }
sig  = Ed25519.sign(kluczWęzła, SHA-256(body))
```

Struktury w widoku TypeScript (w CBOR te same pola). Szczegóły liczenia: [LOGIKA.md](LOGIKA.md).

```ts
type PointState = {
  id: string; name: string; kind: PointKind; pos: Pos;
  status: PointStatus; people: number; capacity: number; generator: boolean;
  stock: { water: number; food: number; fuel: number; meds: number };
  updatedAt: number;                                  // świeżość: najnowszy ts zmiany punktu
  forecast: { hours: number; resource: Resource; color: 'red' | 'yellow' | 'green' };
};

type Incident = {
  id: string;            // id najstarszego zgłoszenia według (ts, id)
  category: HazardCategory; pos: Pos; uncertain: boolean;
  reports: number; score: number; label: 'verified' | 'uncertain' | 'false_alarm';
  injured: boolean; firstTs: number; lastTs: number;
  reportIds: string[];   // krótkie id zgłoszeń (hex 16), do „to zgłoszenie już istnieje” i CONFIRM/DENY
  hopsMin?: number;      // najmniejsza liczba przeskoków, z jaką zgłoszenie dotarło do węzła
  via?: string[];        // kanały, którymi przyszły zgłoszenia (mesh, lora, sms…)
  assigned?: { team: string; teamName: string; at: number };   // najnowszy ASSIGN do zgłoszenia z incydentu
};

type SosState = {
  id: string; pos?: Pos; battery?: number; injured?: boolean; ts: number;
  via?: string; hops?: number; status?: 'received' | 'assigned' | 'closed';
  assigned?: { team: string; teamName: string; at: number };
};
```

- **Dwa widoki:** `resident` (bez listy SOS i bez kluczy autorów) płynie przez mesh do wszystkich. `staff` dostaje tylko dashboard i telefony z rolą sztabu/ekipy bezpośrednio od węzła.
- **`acked`:** krótkie id ostatnio przyjętych zdarzeń (najwyżej 500). Telefon, który dostanie migawkę, czyści torbę tak samo jak po `NODE_ACK`.
- Telefon trzyma **najnowszą** migawkę od każdego zaufanego węzła (po `gen`). Starszej nie przyjmuje.
- Limit: **24 KB** (zmieści się w jednej ramce Nearby). Gdy dzielnica urośnie: migawka przycięta do promienia od węzła albo wysyłana zmianami (etap 6).
- Pierwsza migawka z danych startowych jest dołączona do aplikacji, żeby mapa nie była pusta.

## 6. Przechowywanie

### Telefon: SQLite przez Room (`MeshService`)
```
bag (
  id         BLOB PRIMARY KEY,   -- 32 B
  raw        BLOB NOT NULL,      -- Wire
  type       TEXT, author BLOB, ts INTEGER, ref BLOB,
  prio       INTEGER,            -- klasa z pkt 3, przeliczana po przyjęciu SURVEY
  hops       INTEGER,            -- najmniejsza znana liczba przeskoków
  via        TEXT,               -- self | mesh | node | lora | sms | beacon
  receivedAt INTEGER,
  holdUntil  INTEGER,            -- własne: do kiedy działa „Cofnij” (nie wysyłamy wcześniej)
  expiresAt  INTEGER,            -- null = do potwierdzenia
  own        INTEGER,            -- 1 = moje
  deliveredAt INTEGER            -- moje, potwierdzone przez węzeł
)
tombstone ( id8 BLOB PRIMARY KEY, until INTEGER )      -- dostarczone, nie przyjmować ponownie
snapshot  ( node BLOB PRIMARY KEY, gen INTEGER, raw BLOB )
meta      ( key TEXT PRIMARY KEY, value BLOB )         -- klucz prywatny (zaszyfrowany), adres węzła, liczniki
```

- **Limity torby:** 500 zdarzeń i 1 MB. Po przekroczeniu usuwamy cudze w kolejności: najniższy priorytet, potem najstarsze. **SOS i własne zdarzenia nigdy nie są usuwane z powodu limitu.**
- **Własne zdarzenia** po potwierdzeniu zostają 7 dni (dla UI), potem znikają.
- **Nagrobki** żyją 48 h, limit 20 000 (8 B każdy, ~160 KB).
- Klucz prywatny: 32 B zaszyfrowane AES-GCM kluczem z Android Keystore.

### Węzeł: SQLite przez `node:sqlite`
```sql
CREATE TABLE events (
  id BLOB PRIMARY KEY, raw BLOB NOT NULL,
  type TEXT, author BLOB, ts INTEGER, ref BLOB,
  receivedAt INTEGER, via TEXT, hops INTEGER       -- lokalne
);
CREATE INDEX events_type_ts ON events(type, ts);
CREATE INDEX events_ref ON events(ref);
CREATE TABLE rejects (at INTEGER, reason TEXT, raw BLOB);   -- do pokazania jury „odrzucone fałszywki”
```
- Dziennik tylko rośnie. `id` jako klucz główny sam odrzuca duplikaty.
- Klucz węzła w `server/data/node.key` (poza repo).

### Dane startowe
- `seed/seed.json`: punkty i ekipy **bez podpisów**, ze **stałym `ts`**.
- `npm run seed` zamienia je na zdarzenia `POINT` i `TEAM` podpisane kluczem „seed” i zapisuje `seed/seed-events.cbor`. Podpis Ed25519 jest deterministyczny, więc wszędzie powstają identyczne zdarzenia o identycznych `id`.
- Klucz prywatny „seed” leży w repo (świadomy wyjątek, tylko na demo). Nie może mieć rozszerzenia `.pem`, bo `.gitignore` je ignoruje.
- `seed/nodes.json`: klucze **publiczne** zaufanych węzłów.

## 7. Przykład (notacja diagnostyczna CBOR)

```
SOS, pozycja sprzed 14 min, bateria 8%:
[
  h'…bajty body…',          ; zakodowana mapa jak niżej, ~115 B
  h'…64 bajty podpisu…'
]
body po zdekodowaniu, klucze w kolejności RFC 8949 pkt 4.2.1 (bajtowo: krótsze klucze najpierw):
{ "a": h'77ab…(32 B)',
  "d": { "pos": { "acc": 20, "lat": 52218500, "lon": 20990010, "fixTs": 1765003600000 },
         "battery": 8 },
  "t": 2, "v": 1, "ts": 1765004440000 }
```

Dwie zmiany zapasu wody zapisane offline na dwóch telefonach: `STOCK_DELTA {ref, resource: "water", delta: -10}` i `{… delta: -5}`. Po dotarciu obu do węzła: 100 − 10 − 5 = 85 l, niezależnie od kolejności.

## 8. Świadome uproszczenia
- **Zegar urządzenia** zamiast zegara logicznego. Zdarzenia z `ts` ponad 5 min w przyszłości są odrzucane.
- **Treść nie jest szyfrowana.** Każdy przekaźnik może przeczytać SOS z pozycją. Zob. O-3 w [DECYZJE.md](DECYZJE.md).
- **Sztuczny tłum (Sybil).** Każdy może wygenerować wiele kluczy. Podpisy chronią przed zmianą cudzych zgłoszeń, a nie przed fałszywymi. Ochrona: limity autora ([PROTOKOL_MESH.md](PROTOKOL_MESH.md), pkt 7), bliskość radiowa (`PROXIMITY_FIX`), tokeny ról (później).
- **Każdy może zmienić zapasy dowolnego punktu.** Uprawnienia ról: później.
