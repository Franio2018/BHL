# Model danych: ISKRA

> Kontrakt dla całego zespołu: na tych typach piszemy telefon, węzeł i dashboard. Rozwija decyzje A1–A3, A6, B5 z [DECYZJE.md](DECYZJE.md). Na jego podstawie powstaje `core/events.ts`.
>
> Ustalone 5.12: `ts` to zegar urządzenia · ID punktu to `id` zdarzenia `POINT` · żywność w racjach, leki w sztukach · pozycja jako `lat/lon + acc + fixTs`.
>
> ⚠️ **Zależy od B22 (do decyzji przed 16:00).** Sekcje 5–7 opisują wariant „pełny dziennik na każdym telefonie”. [DECYZJE.md B22](DECYZJE.md) proponuje, żeby telefon trzymał tylko skrzynkę nadawczą i migawkę stanu, a pełny dziennik był w SQLite na węźle. Jeśli B22 zostanie przyjęte, sekcje 5–7 trzeba przepisać. Sekcje 1–4 (koperta, typy, przykłady) obowiązują w obu wariantach, z dodatkami z B22: pole `v` (wersja formatu) w podpisanej treści, odrzucanie zdarzeń z `ts` > 5 min w przyszłości i z `data` > ~1 KB.

## Zasady
1. **Wszystko jest zdarzeniem.** Zdarzeń nie zmieniamy ani nie usuwamy, tylko dopisujemy nowe. Scalanie danych z dwóch urządzeń to suma zbiorów po `id` (G-Set).
2. **Przechowujemy surowe dane, a stan liczymy przy odczycie.** Zapasy, statusy, incydenty, wiarygodność, prognozy i promień niepewności pozycji nie są nigdzie zapisane. Liczą je czyste funkcje w `core/` z listy zdarzeń, te same na telefonie i w sztabie.
3. **Kody po angielsku, etykiety po polsku.** W danych jest `flood`, a w interfejsie „Zalanie”.

---

## 1. Koperta zdarzenia

```ts
type Event = {
  id: string;      // hex SHA-256 z kanonicznego JSON {type, author, ts, data}
  type: EventType;
  author: string;  // klucz publiczny Ed25519 urządzenia, hex (64 znaki)
  ts: number;      // ms od epoki, zegar urządzenia (B10)
  data: object;    // pola zależne od typu, zob. punkt 3
  sig: string;     // podpis Ed25519 nad bajtami id, hex (128 znaków)
};
```

**Kanoniczny JSON:** klucze posortowane alfabetycznie na każdym poziomie, bez spacji, bez pól `undefined`. Ta sama funkcja liczy `id` przy tworzeniu zdarzenia, przy imporcie z WebSocketu i przy odbiorze z QR.

**Weryfikacja przy każdym imporcie** (UC-30): przelicz `id` z treści → sprawdź, czy zgadza się z podanym → sprawdź `sig` kluczem `author`. Jeśli coś się nie zgadza, zdarzenie jest odrzucane i logowane.

## 2. Typy pomocnicze

```ts
type Pos = {
  lat: number;    // zaokrąglone do 6 miejsc po przecinku (~10 cm)
  lon: number;
  acc: number;    // dokładność GPS w metrach
  fixTs: number;  // kiedy złapano fix (ms), a nie kiedy wysłano zdarzenie
};

type HazardCategory = 'fire' | 'flood' | 'collapse' | 'gas' | 'accident' | 'roadblock';
type PointKind      = 'water' | 'power' | 'shelter' | 'pharmacy';
type Resource       = 'water' | 'food' | 'fuel' | 'meds' | 'people';
type PointStatus    = 'open' | 'full' | 'closed';
```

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
| `HAZARD` | `{ category, pos, battery? }` | mieszkaniec, kafelek w „Zgłaszam” |
| `SURVEY` | `{ ref, injured? }` | mieszkaniec, przycisk „Są ranni” (B6) |
| `LOCATION_UPDATE` | `{ ref, pos }` | telefon, gdy złapie lepszy fix po SOS lub zgłoszeniu |
| `STOCK_DELTA` | `{ ref, resource, delta }` | operator punktu; `ref` = ID punktu |
| `POINT_STATUS` | `{ ref, status }` | operator punktu |

### Poziom MVP (rezerwa)

| Typ | `data` | Uwagi |
|---|---|---|
| `LOCATION_CONFIRM` | `{ ref }` | „Czy jesteś w tym miejscu? [Tak]”. Zeruje wiek pozycji (C8). |
| `PROXIMITY_FIX` | `{ subject, pos, radius, via }` | `subject` = klucz nadawcy, `via`: `qr` (5 m) / `node` (50 m). Dotyczy tylko zdarzeń, których autorem jest `subject` (C8). |
| `CONFIRM` / `DENY` | `{ ref }` | „Też to widzę” / „Już nieaktualne” (UC-07). `ref` = konkretne zgłoszenie (B15). |
| `CLOSE` | `{ ref }` | „Jestem bezpieczny” albo zamknięcie przez ekipę. |
| `SURVEY` (pełna ankieta) | `{ ref, what?, people?, injured? }` | UC-49; w DEMO tylko `injured`. |
| `TEAM` | `{ name }` | dane startowe |
| `ASSIGN` | `{ ref, team }` | `team` = `id` zdarzenia `TEAM` |
| `TASK_STATUS` | `{ ref, status }` | `accepted` / `en_route` / `done` |

`battery` to procent 0–100 albo brak pola, gdy Battery API jest niedostępne (UC-50).

## 4. Przykłady

**Punkt z danych startowych:**
```json
{
  "id": "9f2c…e1", "type": "POINT", "author": "seed…", "ts": 1765000000000,
  "data": {
    "name": "Schron SP 12", "kind": "shelter",
    "pos": { "lat": 52.219812, "lon": 20.982311, "acc": 5, "fixTs": 1765000000000 },
    "capacity": 120, "generator": true,
    "stock": { "water": 400, "food": 150, "fuel": 60, "meds": 30 },
    "people": 48
  },
  "sig": "…"
}
```

**Zgłoszenie zalania i „Są ranni” z drugiego telefonu:**
```json
{ "id": "b71a…", "type": "HAZARD", "author": "4e1d…", "ts": 1765003600000,
  "data": { "category": "flood", "battery": 63,
            "pos": { "lat": 52.221004, "lon": 20.985120, "acc": 12, "fixTs": 1765003595000 } },
  "sig": "…" }

{ "id": "c03f…", "type": "SURVEY", "author": "4e1d…", "ts": 1765003602000,
  "data": { "ref": "b71a…", "injured": true }, "sig": "…" }
```

**SOS ze starą pozycją (ostatni fix 14 min wcześniej, więc promień ≈ 1,2 km):**
```json
{ "id": "e5d2…", "type": "SOS", "author": "77ab…", "ts": 1765004440000,
  "data": { "battery": 8,
            "pos": { "lat": 52.218500, "lon": 20.990010, "acc": 20, "fixTs": 1765003600000 } },
  "sig": "…" }
```

**Dwie zmiany zapasu wody zapisane offline (100 − 10 − 5 = 85 l po synchronizacji):**
```json
{ "type": "STOCK_DELTA", "author": "aa01…", "data": { "ref": "9f2c…e1", "resource": "water", "delta": -10 }, … }
{ "type": "STOCK_DELTA", "author": "bb02…", "data": { "ref": "9f2c…e1", "resource": "water", "delta": -5 }, … }
```

## 5. Przechowywanie

### Telefon: IndexedDB przez Dexie

```
events: id (klucz główny), type, ts, author, ref
        + kolumny lokalne: atNode (0/1), via ('self' | 'ws' | 'qr'), receivedAt
meta:   key (klucz główny) → value
```

- `ref` jest skopiowany z `data.ref` do osobnej kolumny, żeby dało się go indeksować („wszystkie zmiany zapasów punktu X”). Indeksy: `type`, `ts`, `author`, `ref`, `atNode`.
- **Kolumny lokalne są poza podpisaną treścią** (B17). Zmiana `atNode` nie rusza ani `id`, ani podpisu. Przy wysyłce dalej wysyłamy tylko `{id, type, author, ts, data, sig}`.
- **„Czeka” w pasku stanu** (UC-25) = zdarzenia z `atNode = 0` i `ts` starszym niż 5 s. Przez pierwsze 5 s działa „Cofnij” (B4) i zdarzenie nie wychodzi z telefonu. Nie ma osobnej skrzynki nadawczej.
- `meta` trzyma: klucz prywatny i publiczny urządzenia, adres węzła, rolę (A13), filtry mapy i czas ostatniej synchronizacji.

### Węzeł (laptop): `events.jsonl`
- Jedno zdarzenie na linię, tylko dopisywanie. Przy starcie węzeł wczytuje cały plik do pamięci (`Map<id, Event>`). Przy kilkuset zdarzeniach to ułamek sekundy, a restart nie gubi danych (US-08).
- Węzeł weryfikuje każde zdarzenie przed zapisem, tak samo jak telefon.

### Dane startowe: `seed.json`
- Lista punktów i ekip **bez podpisów**. Przy pierwszym uruchomieniu zamieniamy je na zdarzenia `POINT` i `TEAM` podpisane kluczem „seed”, więc przechodzą tę samą ścieżkę co reszta (T-03).
- Klucz prywatny „seed” leży w repo. Na demo to w porządku. W prawdziwym wdrożeniu dane punktów podpisuje klucz sztabu (UC-55).

## 6. Stan liczony z dziennika (`core/`)

Funkcje bez efektów ubocznych: dostają listę zdarzeń i zwracają stan. Przy setkach zdarzeń liczymy wszystko od nowa po każdej zmianie, bez pamięci podręcznej.

| Funkcja | Zwraca | Kto używa |
|---|---|---|
| `points(events)` | punkty: dane z `POINT` + zapasy (stan początkowy + Σ `delta`) + status (LWW po `(ts, author)`) + czas ostatniej aktualizacji | telefon (mapa), operator, sztab |
| `forecast(point, norms)` | godziny na każdy zasób, minimum z nazwą zasobu, kolor (< 12 h czerwony, < 24 h żółty) | operator, sztab |
| `incidents(events)` | incydenty: zgłoszenia `HAZARD` połączone według A10, najlepsza znana pozycja, wynik i etykieta wiarygodności (B1), czy są ranni | telefon (C5), sztab |
| `sosList(events)` | SOS (nigdy nie łączone, B14) + najnowsza pozycja + odpowiedzi z `SURVEY` | sztab |
| `prioritize(events, budgetBytes?)` | kolejność wysyłki: SOS → medyczne (`HAZARD` z `SURVEY.injured`) → zasoby → reszta (UC-21) | WebSocket, QR |
| `radius(pos, now)` | promień niepewności w metrach | mapy |

## 7. Na łączach

**WebSocket** (JSON, ten sam serwer i port co PWA):
```
telefon → węzeł:  { t: 'have',   ids: [...] }        // co mam
węzeł → telefon:  { t: 'events', events: [...] }     // czego ci brakuje
węzeł → telefon:  { t: 'need',   ids: [...] }        // czego mi brakuje
telefon → węzeł:  { t: 'events', events: [...] }
węzeł → wszyscy:  { t: 'events', events: [...] }     // nowe zdarzenia na żywo
```
Po każdym `events` od węzła i po odpowiedzi na `need` telefon ustawia `atNode = 1` dla tych zdarzeń.

**Paczka QR** (A8): CBOR z listą zdarzeń **bez pola `id`**, bo odbiorca przelicza je z treści (C6, ~18% mniej klatek). Potem deflate i podział na klatki ≤ 400 B z nagłówkiem `(ID paczki, nr, K, hash)`. Nadajemy tylko zdarzenia z `atNode = 0`, maksymalnie ~8 KB, w kolejności z `prioritize` (B16).

## 8. Świadome uproszczenia (na pytania jury)
- **Zegar urządzenia zamiast zegara logicznego.** Rozjechany zegar może zaburzyć „ostatni zapis wygrywa” i okno deduplikacji. Na demo zegary są zsynchronizowane, a zegar Lamporta jest w planach rozwoju (B10).
- **Klucz prywatny urządzenia leży w IndexedDB jako zwykły tekst.** Biblioteka `@noble` nie daje kluczy, których nie da się wyciągnąć. W aplikacji natywnej klucz trafi do systemowego magazynu kluczy (keystore).
- **Każdy może zmienić zapasy dowolnego punktu.** Podpis mówi, kto to zrobił, ale nie sprawdza uprawnień. Tokeny ról są w P1.
- **Dane są podpisywane, ale nie szyfrowane.** Informacje kryzysowe są współdzielone z założenia. Pola prywatne (profil ICE, UC-04) będą w przyszłości szyfrowane kluczem sztabu.
