# Logika stanu (`core/`)

> Czyste funkcje w TypeScripcie: dostają listę zdarzeń i zwracają stan. Bez API przeglądarki, Node ani Androida. Używają ich: węzeł (migawka), UI telefonu (`merge`), dashboard i testy. Przeniesione z decyzji wersji 1 (A6, A9–A11, B1, B14, B15, C9 w starym `docs/DECYZJE.md`, tag `v1-pwa`) i dostosowane do meshu.

## Funkcje

| Funkcja | Zwraca | Gdzie |
|---|---|---|
| `decodeWire(raw)` / `encodeBody(...)` / `idOf(body)` | widok `Event`, bajty treści, `id` | wszędzie |
| `verify(event, now)` | `ok` albo powód odrzucenia | węzeł, testy |
| `prioritize(events)` | kolejność wysyłki | węzeł, symulator, testy (Kotlin ma kopię, sprawdzaną wektorami testowymi) |
| `points(events)` | `PointState[]` | węzeł |
| `forecast(point, norms)` | godziny na zasób, minimum, kolor | węzeł, UI operatora |
| `incidents(events)` | `Incident[]` | węzeł, UI telefonu |
| `sosList(events)` | `SosState[]` | węzeł (widok `staff`) |
| `assignments(events, trustedNodes)` | najnowszy przydział ekipy dla każdego `ref` | węzeł, UI telefonu |
| `snapshot(events, view, nodeKey)` | podpisana migawka | węzeł, build aplikacji (pierwsza migawka) |
| `merge(snapshots, bag)` | obraz sytuacji na telefonie | UI telefonu |
| `radius(pos, now)` | promień niepewności w m na mapie | mapy |
| `reportRadius(pos, ts)` | promień niepewności w chwili zgłoszenia | `incidents`, wiarygodność |

Wszystkie wyniki **nie zależą od kolejności napływu zdarzeń**: przed przetwarzaniem sortujemy po `(ts, id)`. Test: te same zdarzenia w losowej kolejności dają identyczny wynik.

## 1. Priorytety (`prioritize`)

| Klasa | Co |
|---|---|
| 0 | `SOS`, `SURVEY` z `injured`, `NODE_ACK`, `ASSIGN` |
| 1 | `HAZARD` z rannymi (jest `SURVEY.injured` z `ref` do niego), `CLOSE` |
| 2 | `STOCK_DELTA`, `POINT_STATUS`, `SURVEY` bez rannych |
| 3 | pozostałe `HAZARD`, `LOCATION_UPDATE` (dziedziczy klasę po `ref`, jeśli wyższa) |
| 4 | reszta i nieznane typy |

W klasie starsze najpierw (`ts`, potem `id`). Na wąskich łączach (LoRa, SMS, latarnia) wychodzi tylko klasa 0–1.

## 2. Pozycja i promień niepewności (`radius`)
Są dwa promienie i nie wolno ich mylić:
- **Promień zgłoszenia** (do łączenia i wiarygodności): `rZ = acc + max(0, ts − fixTs) / 1000 × 1,4 m/s`, czyli na chwilę, w której autor zgłaszał. Zależy tylko od treści zdarzenia, więc wynik `incidents()` nie zależy od zegara ani chwili liczenia.
- **Promień na mapie** (tylko do rysowania): `r = acc + (teraz − fixTs) / 1000 × 1,4 m/s`. SOS, który godzinę jechał w torbie kuriera, jest na mapie dużym okręgiem, a nie fałszywie dokładną pinezką.
- Pozycja starsza niż 15 min: etykieta „ostatnio widziany”.
- Najlepsza znana pozycja zgłoszenia: najmniejszy promień spośród `pos` w zdarzeniu, `LOCATION_UPDATE` z `ref` do niego i (etap 6) `PROXIMITY_FIX` dla jego autora.
- Pozycje w danych w mikrostopniach, zamiana na stopnie tylko przy wyświetlaniu.

## 3. Deduplikacja (`incidents`)
Zgłoszenia `HAZARD` łączą się w jeden incydent, gdy:
- ta sama kategoria,
- odległość ≤ **200 m** od pierwszego zgłoszenia incydentu (według najlepszej znanej pozycji, promień zgłoszenia `rZ` z pkt 2),
- czas od ostatniego zgłoszenia w incydencie ≤ okno kategorii:

  | Kategoria | Okno |
  |---|---|
  | `fire`, `gas`, `accident` | 30 min |
  | `flood`, `collapse`, `roadblock` | 6 h |

- **Nie łączymy:** zgłoszeń bez pozycji (`noLocation`) ani z promieniem zgłoszenia `rZ` > 200 m („pozycja niepewna”), ani `SOS` (każdy SOS to osobna osoba). Promień od „teraz” nie wpływa na łączenie: zgłoszenie sprzed godziny łączy się tak samo jak świeże.
- **ID incydentu** = `id` najstarszego zgłoszenia według `(ts, id)`. Potwierdzenia i przydziały wskazują konkretne zgłoszenie (`ref`), a nie incydent.
- Incydent jest „medyczny”, gdy któreś zgłoszenie ma `SURVEY.injured`.
- **Kto może zamknąć** (to samo w `incidents`, `sosList` i `merge`): `CLOSE` liczy się tylko, gdy jego autor jest autorem `ref` (`safe`, `mistake`) albo zaufanym węzłem (`resolved`, przycisk „Zamknij” na dashboardzie). Każde inne `CLOSE` stan pomija (zdarzenie zostaje w torbie, ale niczego nie zamyka), więc nikt obcy nie uciszy cudzego SOS.
- Incydent znika z aktywnych po `CLOSE` z `reason: resolved` od zaufanego węzła dla dowolnego zgłoszenia incydentu albo gdy wszyscy autorzy zgłoszeń zamknęli swoje. Ekipa w terenie zamyka przez sztab (etap 5: `TASK_STATUS`), nie własnym kluczem.

## 3a. Reakcja (`assignments`)
- `assignments(events)` zwraca dla każdego `ref` najnowsze `ASSIGN` według `(ts, id)`, tylko od zaufanych węzłów, z nazwą ekipy z `TEAM`.
- Incydent dostaje `assigned`, gdy `ref` albo `also` któregoś `ASSIGN` wskazuje dowolne zgłoszenie incydentu. SOS dostaje `status: 'assigned'` i `assigned`.
- Kolejność statusu SOS: `received` (jest w dzienniku węzła) → `assigned` (jest `ASSIGN`) → `closed` (jest ważne `CLOSE` według pkt 3).
- Na dashboardzie pozycje z przydziałem schodzą na liście „pilne” pod pozycje bez przydziału w tej samej klasie.

## 3a. Reakcja (`assignments`)
- `assignments(events)` zwraca dla każdego `ref` najnowsze `ASSIGN` według `(ts, id)`, tylko od zaufanych węzłów, z nazwą ekipy z `TEAM`.
- Incydent dostaje `assigned`, gdy `ref` albo `also` któregoś `ASSIGN` wskazuje dowolne zgłoszenie incydentu. SOS dostaje `status: 'assigned'` i `assigned`.
- Kolejność statusu SOS: `received` (jest w dzienniku węzła) → `assigned` (jest `ASSIGN`) → `closed` (jest `CLOSE`).
- Na dashboardzie pozycje z przydziałem schodzą na liście „pilne” pod pozycje bez przydziału w tej samej klasie.

## 4. Wiarygodność
```
wynik = +1   za każde unikalne urządzenie (autora), które zgłosiło incydent
        +1   za każde unikalne CONFIRM
        +0,5 dodatkowo, jeśli potwierdzający był ≤ 300 m od incydentu
        −1   za każde unikalne DENY
etykieta: wynik ≥ 2 → verified (zweryfikowane), 0 < wynik < 2 → uncertain, wynik ≤ 0 → false_alarm
```
- Autor liczy się raz, nawet jeśli zgłosił kilka razy.
- **Mesh nie zmienia niezależności:** to, że zgłoszenie przeszło przez 10 telefonów, nie podnosi wyniku. Liczą się autorzy, nie kopie. Liczba przeskoków jest tylko informacją dla sztabu.
- Znane ograniczenie (slajd): zgłoszenia ludzi z tego samego pokoju, którzy powtarzają tę samą plotkę, liczą się jako niezależne.

## 5. Punkty i zapasy (`points`)
- Stan początkowy z `POINT`, potem suma `STOCK_DELTA` dla każdego zasobu (PN-Counter: 100 − 10 − 5 = 85, niezależnie od kolejności).
- Status z `POINT_STATUS`: wygrywa najnowszy `ts`, remis rozstrzyga większy `author` (LWW-Register).
- `updatedAt` = najnowszy `ts` spośród zmian punktu. Starsze niż 6 h: „dane mogą być nieaktualne”.

## 6. Prognoza przetrwania (`forecast`)
| Zasób | Zużycie |
|---|---|
| woda | 3 l / osobę / dobę |
| żywność | 1 racja / osobę / dobę |
| paliwo | 2 l / h, tylko gdy `generator: true` (praca 24/7) |
| leki | bez prognozy, tylko stan |

Prognoza punktu = minimum z zasobów, z nazwą zasobu. Kolor: **< 12 h czerwony**, **< 24 h żółty**, reszta zielony. Zmiana liczby osób zmienia prognozę wody i żywności, ale nie paliwa.

## 7. Obraz sytuacji na telefonie (`merge`)
```
merge(snapshots, bag):
  1. weź najnowszą migawkę każdego zaufanego węzła (zwykle jedną)
  2. dołóż zdarzenia z torby, których migawka jeszcze nie obejmuje
     (ich id8 nie ma w `acked` ani w `reportIds`)
  3. przelicz incidents() na sumie: zgłoszenia z migawki (jako gotowe incydenty) + zgłoszenia z torby
  4. zapasy: stan z migawki + STOCK_DELTA z torby
  5. status moich zdarzeń: „✓ dotarło” (NODE_ACK) i „🚑 Ekipa w drodze” (ASSIGN z torby
     z moim id w ref/also albo `assigned` incydentu z migawki, który zawiera moje zgłoszenie)
```
Dzięki temu w pokoju bez węzła wszyscy widzą wypadek, który przyniósł świadek, a operator widzi swoją zmianę zapasów od razu.

**Co telefon pokazuje z cudzych SOS** (widok `resident`): tylko „w pobliżu ktoś wzywa pomocy, ~200 m na północ” bez klucza autora, i tylko dla SOS z torby. Pełna lista SOS jest w widoku `staff`. Zob. O-3 w [DECYZJE.md](DECYZJE.md).

## 8. Wektory testowe
`testvectors/*.json` to wspólne przypadki dla TypeScriptu i Kotlina:
- `codec.json`: treść → `Wire` → `id`; ten sam `id` w obu językach,
- `verify.json`: poprawne, zmienione bajty, zły podpis, `ts` w przyszłości, za duże → oczekiwany powód odrzucenia,
- `prioritize.json`: lista zdarzeń → oczekiwana kolejność,
- `ack.json`: torba + `NODE_ACK` (zaufany / niezaufany klucz) → oczekiwana torba po przyjęciu.

Pliki generuje skrypt w `core/` z kluczy testowych zapisanych w repo (tylko do testów).
