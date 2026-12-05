# Iteracje i podział na 3 agentów AI

> Plan wykonania wymagań z [WYMAGANIA.md](WYMAGANIA.md), pocięty na iteracje według poziomów **DEMO → DEMO-R → MVP → P1** (P2 tylko na slajd). W każdej iteracji wymagania są rozdzielone na trzech agentów, zgodnie z zakresami osób z [CLAUDE.md](../CLAUDE.md) i [PLAN.md](PLAN.md), pkt 4.
>
> **Ten plik niczego nie rozstrzyga.** Poziomy i kryteria „Gotowe, gdy…” są w WYMAGANIA.md; tu jest tylko kolejność i przydział. Pozycje z ⚑ (sekcja N w WYMAGANIA.md) czekają na decyzję zespołu. Pozycje z ⛔ zależą od otwartego pytania (O-x): agent ich nie implementuje bez decyzji.

## 0. Agenci

| Agent | Odpowiada osobie | Katalogi (wolno pisać) | Nie dotyka |
|---|---|---|---|
| **A1 · Dane i węzeł** | Os. 1 | `core/` (codec, crypto, events, prioritize, Ingest TS), `server/`, `testvectors/`, `tools/`, `seed/` | `app/`, `dashboard/`, `core/src/state/` |
| **A2 · Android i mesh** | Os. 2 | `app/android/`; w DEMO także `app/src/mesh/` (sesja plotki w TS, torba w Dexie, wysyłka `/api/sync`; PLAN.md, pkt 0.3) | `core/`, `server/`, ekrany w `app/src/` |
| **A3 · UI i sztab** | Os. 3 | `app/src/` (ekrany), `dashboard/`, `core/src/state/` | `app/android/`, `core/` poza `state/`, `server/` |

Zasady wspólne dla każdej iteracji:

- **Jedno zadanie = jedno wymaganie albo mała grupa** (W-xx) z kryterium „Gotowe, gdy…” jako celem. Gałąź `os<N>-<opis>`, PR z numerem historyjki `N-xx`.
- **Zmiana `core/`, `testvectors/` albo formatu** wymaga „OK” drugiej osoby (człowieka), nie agenta.
- **Granice między agentami** to kontrakty: API `core/` (A1), interfejs torby w DEMO / wtyczki `Mesh` od MVP (A2 ↔ A3), API węzła `/api/sync`, `/ws` (A1 ↔ A3). Kontrakt zmieniają tylko obie strony razem.
- Do czasu gotowości drugiej strony agent pracuje na **atrapie kontraktu** (np. A3 na atrapie torby, A2 na atrapie węzła).
- Wymagania radiowe (J1, J4, J5) są „gotowe” dopiero po teście na S24 + A3 (W-K11); robi to człowiek, agent przygotowuje kod i instrukcję testu.

### Szablon polecenia dla agenta

```
Jesteś agentem A<n> (<zakres>). Iteracja: <DEMO|DEMO-R|MVP|P1>.
Zadanie: <W-xx, W-yy> z docs/WYMAGANIA.md (historyjka N-xx z docs/PLAN.md).
Kontekst: CLAUDE.md, docs/ITERACJE.md, <2–3 pliki źródłowe z kolumny „Źródło”>.
Piszesz tylko w: <katalogi z tabeli w pkt 0>. Kontrakty: <nazwa>, nie zmieniaj ich.
Gotowe, gdy: <kryteria z kolumny „Gotowe, gdy…”> + npm test (+ ./gradlew test) zielone.
```

---

## 1. Iteracja DEMO (do zamrożenia kodu 6.12, 09:00)

**Cel:** kroki 0–4 demo (PRZYPADKI_UZYCIA.md, UC-1…UC-7) w wersji minimalnej: logika w TS w WebView, torba w Dexie, cienka wtyczka `Nearby`, `keepAwake`, adres węzła na sztywno.

**Kolejność wewnątrz iteracji:**

1. **Kontrakty (pierwsza godzina):** A1 wystawia API `core/` (`encode`, `sign`, `verify`, `decodeWire`, `prioritize`, `ingest`) z typami; A2 i A3 uzgadniają interfejs torby (`put`, `list`, `undo`, `onChange`, stan sąsiadów); A1 i A3 uzgadniają kształt odpowiedzi `/api/sync` i wiadomości `/ws`.
2. **Piony równolegle** na atrapach (listy poniżej).
3. **Integracja na telefonach:** kroki demo 0–4 na S24 + A3 + laptop, próba 3 razy z rzędu (W-K1).

### A1 · Dane i węzeł

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-K2, W-K4, W-K9, W-06.4, W-05.5, W-05.4, W-K3 | format, podpis, `noLocation`, test rozmiaru `Wire` ≤ 220 B, pierwsze wektory w `testvectors/` |
| 2 | W-02.1 | generowanie klucza w `core/crypto`; trwałość klucza na telefonie robi A2 |
| 3 | W-21.1 | `prioritize` + wektor `prioritize.json` |
| 4 | W-55.1, W-30.1 (część `core/`) | `Ingest` w TS: zaufane węzły, odrzucanie fałszywek z powodem |
| 5 | W-55.2, W-31.1 | `seed/nodes.json`, `seed.json` z `POINT` i `TEAM`, skrypt podpisujący kluczem „seed” |
| 6 | W-17.2, W-17.3, W-30.1 (tabela `rejects`), W-K7, W-K8 | węzeł: `POST /api/sync`, SQLite, `NODE_ACK`, pole `out`, port 5080, klucz poza repo |
| 7 | W-38.2, W-37.1 (część `server/ws`) | `ASSIGN` podpisany przez węzeł; WebSocket `/ws` dla dashboardu |

### A2 · Android i mesh

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-01.1, W-K6, W-K7 (`network_security_config`) | szkielet Capacitor, `minSdk 24`, instalacja na obu telefonach |
| 2 | W-01.3 (część wtyczki), W-J1.1, W-J1.4, W-J1.5 | wtyczka `Nearby` z kodu `spikes/s1-nearby`; uprawnienia po stronie Kotlina |
| 3 | W-05.2, W-05.3, W-06.3, W-06.5, W-22.1, W-02.1 (trwałość klucza) | torba w Dexie: `holdUntil`, zapis przed sukcesem, zbiór po `id` |
| 4 | W-J1.2, W-20.1, W-J1.3 | sesja plotki w TS, testy na 2, 3 i 10 sesjach w pamięci; pośrednik nie koduje ponownie |
| 5 | W-17.1 | automatyczny sync torby z węzłem co 10 s (`fetch`, CBOR) |
| 6 | W-J2.1, W-K11 | `keepAwake`; instrukcja i protokół testu radiowego na S24 + A3 |

### A3 · UI i sztab

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-K5, W-01.2, W-J3.1, W-01.3 (ekran zgód) | szkielet UI, ekran główny z trzema przyciskami, offline z zasobów APK |
| 2 | W-06.1, W-06.2 (UI), W-05.1, W-05.6 | „Zgłaszam” + „Są ranni”; SOS przytrzymaniem, ekran czekania |
| 3 | W-26.1, W-26.2, W-27.1, W-22.2, W-06.2 (klasa w stanie) | `core/src/state`: `incidents()`, `radius`, wiarygodność, test permutacji |
| 4 | W-07.1, W-12.2 | potwierdzenie drugim zgłoszeniem; znaczek „📡 z sieci telefonów” |
| 5 | W-06.6, W-15.1, W-15.2 | lista „Moje” ze statusem; „✓ dotarło do sztabu”; „🚑 Ekipa w drodze” |
| 6 | W-37.1 (dashboard), W-37.2, W-37.3, W-38.1, W-38.3 | dashboard: mapa, panel „pilne”, „Wyślij pomoc” |

**Wyjście z iteracji:** kroki demo 0–4 zielone 3 razy z rzędu w trybie samolotowym (W-K1), `npm test` i `./gradlew test assembleDebug` zielone, nagrane wideo zapasowe.

---

## 2. Iteracja DEMO-R (rezerwa hackathonu, po wyjściu z DEMO)

**Cel:** UC-8…UC-12 z PRZYPADKI_UZYCIA.md i zmiany ⚑ z sekcji N w WYMAGANIA.md (w kolejności od najtańszych). Ta sama architektura co w DEMO.

### A1 · Dane i węzeł

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | ⚑ punkt „Szpital polowy” w `seed.json` (sekcja N, pkt 3) | `kind: shelter`, `generator: true`, w prognozie czerwony |
| 2 | ⚑ wektor testowy dla `DENY` (sekcja N, pkt 4) | dla W-07.2 / W-27.2 |
| 3 | W-J1.6 (część węzła) | podpis minimalnej migawki na węźle; treść migawki liczy A3 |
| 4 | W-37.8 (symulator) | `tools/sim/`: 30 wirtualnych telefonów na kodzie sesji, wykres na slajd |

### A2 · Android i mesh

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-15.3 | `NODE_ACK` i `ASSIGN` wracają przez mesh do telefonu, który nie był przy węźle |
| 2 | W-20.2 | po `NODE_ACK` przestań nieść; nagrobki 48 h w Dexie |
| 3 | W-J1.6 (część sesji) | ramka `snap` w sesji plotki |
| 4 | ⚑ W-46.3 | arkusz pomiaru baterii przy próbach (bez kodu; mierzy zespół) |

### A3 · UI i sztab

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-03.1, W-12.1, W-32.1, ⚑ W-22.3 | rola operatora, punkty z `seed.json`, zapasy `STOCK_DELTA`; 100 − 10 − 5 = 85 jako krok demo |
| 2 | ⚑ W-33.1 | `forecast()` + licznik przetrwania tylko na dashboardzie (≤ 1 h) |
| 3 | ⚑ W-07.2, W-27.2 | najpierw `core/state` + test; przycisk „Już nieaktualne”, jeśli zostanie czas (punkty 2 i 4 razem ≤ 1,5 h) |
| 4 | W-25.1 | pasek „N telefonów obok · niosę N · sztab: X temu” |
| 5 | W-J1.6 (treść migawki), W-37.8 (wykres na dashboardzie) | |

**Wyjście z iteracji:** każde dodane wymaganie przechodzi swoje kryterium, a kroki demo 0–4 dalej są zielone (regresja przed zamrożeniem kodu).

---

## 3. Iteracja MVP (po hackathonie: docelowa architektura)

**Cel:** to samo, ale w kieszeni, przy zgaszonym ekranie, bez ręcznej konfiguracji: `MeshService` w Kotlinie (Identity, Codec, Ingest, Bag w Room, Scheduler, `NearbyLink`, `NodeLink`), wtyczka `Mesh`, mDNS, podpisana migawka.

**Kolejność wewnątrz iteracji:**

1. **Kontrakty:** A2 i A3 zamrażają interfejs wtyczki `Mesh` (PLAN.md, pkt 6). A1 publikuje komplet wektorów (`codec`, `verify`, `prioritize`, `ack`), które A2 przepuszcza w JUnit.
2. **Logika Kotlina z testami JUnit na atrapach** (W-K10), potem cienka warstwa Androida.
3. **Przeniesienie UI** z Dexie na wtyczkę `Mesh` (UI bez własnej bazy zdarzeń).
4. **Testy na telefonach:** T-ROOM, T-CHAIN, T-ACK, T-FORGE, T-REACT, T-BATT przy zgaszonych ekranach.

### A1 · Dane i węzeł

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-30.3, W-30.2 (wektor `verify.json`) | komplet wektorów TS ↔ Kotlin |
| 2 | W-17.4 | ten sam `NODE_ACK` przy ponownym syncu |
| 3 | W-17.5 (`server/mdns`), W-17.5 (`NodeLink.kt`, za zgodą Os. 2) | PLAN.md, pkt 4: A1 przejmuje `NodeLink`, żeby odciążyć A2 |
| 4 | W-17.6 (podpis), W-37.6 (podpis `CLOSE` na węźle) | migawki `resident` / `staff` podpisane kluczem węzła |
| 5 | W-01.5 | migawka z `seed.json` wbudowana w APK |

### A2 · Android i mesh (najwięcej pracy)

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-K10, W-02.2 | `Identity.kt` (BouncyCastle + Keystore) |
| 2 | W-55.3, W-29.1, W-30.2, W-30.4 (`Ingest.kt`) | zaufanie przed limitami, limity autora, odrzucenia |
| 3 | W-20.3, W-24.1, W-06.7 (część `Bag`) | `Bag` w Room: limity, TTL, nagrobki, licznik przekazań |
| 4 | W-J1.2 (Kotlin), W-J1.8 | `GossipSession.kt`, licznik przeskoków |
| 5 | W-J1.7, W-J1.9 | `NearbyLink`: limit połączeń, ochłonięcie, `endpointInfo` |
| 6 | W-46.1, W-46.2 | `Scheduler`; limit T-BATT po spike'u S-3 |
| 7 | W-J2.2, W-J2.3 (Kotlin), W-01.4 (część usługi) | `MeshService` jako foreground service, start po `BOOT_COMPLETED`, wtyczka `Mesh` |
| 8 | W-05.8, W-50.1 | `LOCATION_UPDATE` po lepszym fixie, `battery` z `BatteryManager` |
| 9 | W-15.4, W-J1.10 | T-REACT, T-ROOM, T-CHAIN przy zgaszonych ekranach |

### A3 · UI i sztab

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-J2.3 (UI), W-12.3 | UI na wtyczce `Mesh`; `merge(migawki, torba)` |
| 2 | W-17.6 (treść), W-52.1 | `snapshot()` dla `resident` i `staff`, ≤ 24 KB |
| 3 | W-01.4 (kreator zgód), W-J3.2 | ekrany zgód ze zdaniem „po co”; przycisk 📞 112 |
| 4 | W-49.1, W-05.7, W-05.9, W-06.7 (UI) | ankieta SOS, stan kanałów, pozycja do podyktowania, „przekazano N telefonom” |
| 5 | W-10.1, W-15.5 | `CLOSE` od autora; status „zamknięte” |
| 6 | W-12.4, W-12.5, W-51.1, W-32.2 | filtry, prognoza i wiek danych, okręgi niepewności, `POINT_STATUS` |
| 7 | W-25.2 | ekran diagnostyczny (liczniki z wtyczki) |
| 8 | W-37.4, W-37.5, W-37.6 (dashboard) | bateria i wiek fixu przy SOS, ranking punktów, „Zamknij” |

**Wyjście z iteracji:** wszystkie testy z PLAN.md, pkt 5, przechodzą na telefonach przy zgaszonych ekranach; wektory zielone w Vitest i JUnit.

---

## 4. Iteracja P1 (daleki zasięg i rozszerzenia)

**Cel:** `SmsLink`, `LoraLink`, `BeaconLink`, bramki przy węźle, `NODE_CERT` i rozszerzenia z typem zdarzenia w MODEL_DANYCH.md (E4, E5, większość E6). Najpierw spike'i S-6, S-7, S-8.

### A1 · Dane i węzeł

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | ⛔ W-J5.3 (O-2) | zakup i konfiguracja modułów robi człowiek |
| 2 | W-J5.2, W-38.4 (bramka LoRa) | `tools/lora-gateway/`, `POST /api/ingest`, test `NODE_ACK` z 8 id ≤ 220 B |
| 3 | W-19.2 (węzeł), W-38.4 (bramka SMS po stronie węzła) | przyjmowanie `ISK1` z `via: sms`, odrzucenia z powodem |
| 4 | W-37.7 (węzeł) | stan bramek i licznik fałszywek w API |
| 5 | ⛔ W-55.4, W-42.1 (O-5) | `NODE_CERT`; sposób odwołania do ustalenia w MODEL_DANYCH.md |
| 6 | W-01.6 | strona z APK na węźle |

### A2 · Android i mesh

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-J6.1 | drabina kanałów w `Scheduler`, JUnit na atrapach |
| 2 | W-19.1, ⛔ W-19.3 (O-6) | `SmsLink`; odpowiedź SMS-em po decyzji o numerze bramki |
| 3 | W-J5.1, W-38.4 (telefon), W-53.1 | `LoraLink` w `EU_868`, bez zmiany mocy i regionu |
| 4 | W-J4.1, W-J4.2, W-J4.3 | latarnia BLE (API 26+), odbiór w tle, `HEARTBEAT` |
| 5 | W-J4.4, W-11.2 | `PROXIMITY_FIX` w `Ingest` |
| 6 | W-J3.3 | App Shortcut do SOS |

### A3 · UI i sztab

| Kolejność | Wymagania | Uwagi |
|---|---|---|
| 1 | W-03.2, W-19.2 (rola „bramka SMS” w UI) | role „ekipa” i „bramka SMS” |
| 2 | W-44.1, W-45.1, W-15.6 | lista zadań ekipy offline, `TASK_STATUS` |
| 3 | W-07.3, W-27.3 | `CONFIRM` w stanie i na telefonie |
| 4 | W-12.6, W-11.1 | kafelki PMTiles; wskazanie miejsca na mapie |
| 5 | W-37.7 (dashboard) | pasek stanu bramek |
| 6 | ⛔ W-52.2 (O-4) | cudze SOS w pobliżu |

**Wyjście z iteracji:** SOS z telefonu bez meshu dociera na dashboard przez SMS, LoRa i latarnię, a potwierdzenie wraca tym samym kanałem (T-BEACON i testy z DALEKI_ZASIEG.md).

---

## 5. P2: tylko slajd (bez agentów)

Nie kodujemy. Notatki na slajd „wizja wdrożenia”: W-03.3, W-04.1, W-05.10, W-08.1, W-09.1, W-13.1, W-14.1, W-16.1, W-23.1, W-24.2, W-28.1, W-29.2, W-31.2, W-34.1, W-35.1, W-36.1, W-39.1, W-40.1, W-41.1, W-43.1, W-47.1, W-48.1, W-52.3, W-54.1, W-J6.2, W-J6.3, W-ZD.1.

Usunięte (✖): W-18.1.

---

## 6. Obciążenie agentów

| Iteracja | A1 | A2 | A3 | Uwaga |
|---|---|---|---|---|
| DEMO | duże (fundament blokuje resztę) | średnie | duże | A1 kończy kontrakty `core/` w pierwszej godzinie; A3 do tego czasu na atrapie |
| DEMO-R | małe | małe | średnie | A1 i A2 po swoich pozycjach robią testy regresji demo |
| MVP | małe + `NodeLink` | **bardzo duże** | duże | `NodeLink` przechodzi do A1 (PLAN.md, pkt 4); w razie potrzeby A1 przejmuje też `SmsLink` w P1 |
| P1 | średnie | duże | średnie | 4 pozycje ⛔ czekają na O-2, O-4, O-5, O-6 |
