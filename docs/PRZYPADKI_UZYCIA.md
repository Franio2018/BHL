# Przypadki użycia na hackathon

> Co dokładnie budujemy do zamrożenia kodu (6.12, 09:00). Zakres wynika z wersji minimalnej w [PLAN.md](PLAN.md), sekcja 0, i ze scenariusza demo w [SCENARIUSZE.md](SCENARIUSZE.md), pkt 3. Kryteria akceptacji są celem dla agentów: przypadek jest „gotowy”, gdy wszystkie jego kryteria przechodzą na **prawdziwych telefonach** (Galaxy S24 i Galaxy A3), a nie tylko w testach.
>
> **Punkt wyjścia (5.12, wieczór):** spike S-1 przeszedł. S24 i A3 same się znajdują, łączą bez kliknięcia i wymieniają 1 KB w obie strony w trybie samolotowym. Ponowne połączenie po oddaleniu działa po poprawce „szukaj od nowa po rozłączeniu” (#28). Dlatego budujemy **plan A: radio przez Nearby**, a plan awaryjny z PLAN.md, pkt 0.5, nie jest potrzebny.

## 0. Priorytety

| Priorytet | Znaczenie | Przypadki |
|---|---|---|
| **MUSI** | bez tego nie ma demo (kroki 0–4 ze SCENARIUSZE.md, pkt 3) | UC-1 … UC-7 |
| **POWINNO** | robimy po zielonym przejściu całego demo i nagraniu wideo zapasowego | UC-8 … UC-10 |
| **REZERWA** | tylko gdy zostanie czas; inaczej slajd | UC-11, UC-12, UC-13 |
| **SLAJD** | nie kodujemy na hackathon | latarnia BLE, LoRa, SMS, praca przy zgaszonym ekranie, tryby pracy, szyfrowanie pozycji SOS |

Aktorzy: **świadek** (telefon A), **drugi świadek / kurier** (telefon B), **koordynator** (dashboard na laptopie), **węzeł** (laptop, Node).

## 1. MUSI

### UC-1 · Świadek zgłasza zagrożenie bez internetu
**Aktor:** świadek (A). **Historyjki:** N-01, N-05. **Kto:** Os. 3 (ekran), Os. 1 (`core/`).

1. A jest w trybie samolotowym z ręcznie włączonym Bluetooth i Wi-Fi.
2. „Zgłaszam” → kafelek „Wypadek” → opcjonalnie „Są ranni”.
3. Aplikacja tworzy podpisane zdarzenie `HAZARD` (i `SURVEY {ref, injured: true}`), zapisuje je w torbie i dopiero wtedy pokazuje sukces.

**Kryteria akceptacji**
- Zgłoszenie w ≤ 3 dotknięciach, offline.
- Zdarzenie ma `id` = SHA-256 bajtów `body`, podpis Ed25519 i `Wire` ≤ 220 B (test Vitest).
- Po zabiciu i ponownym uruchomieniu aplikacji zgłoszenie dalej jest w torbie (Dexie).
- Klucz urządzenia powstaje przy pierwszym uruchomieniu i przetrwa restart aplikacji.

### UC-2 · SOS jednym przytrzymaniem
**Aktor:** poszkodowany (A). **Historyjka:** N-04 (bez ankiety). **Kto:** Os. 3.

1. Przytrzymanie 🆘 przez 2 s (pierścień postępu, wibracja).
2. „Cofnij (5)”: przez 5 s nic nie wychodzi z telefonu.
3. Po 5 s `SOS` trafia do torby; ekran czekania pokazuje „Szukam telefonów obok…”.

**Kryteria akceptacji**
- „Cofnij” w ciągu 5 s usuwa SOS; sąsiad niczego nie dostaje.
- Bez fixu GPS SOS wychodzi z `noLocation`.
- SOS ma pierwszeństwo przed innymi zdarzeniami w `have` i `events` (`prioritize`, test).

### UC-3 · Zgłoszenie samo przechodzi na drugi telefon
**Aktorzy:** A i B, bez żadnego kliknięcia. **Historyjki:** N-07, N-08 (wersja minimalna). **Kto:** Os. 2.

1. Obie aplikacje są uruchomione na ekranie; ekran nie gaśnie (`keepAwake`).
2. Wtyczka `Nearby` (Kotlin, na bazie kodu spike'a `spikes/s1-nearby`) stale ogłasza i szuka, akceptuje połączenia bez kliknięcia i przenosi bajty.
3. Sesja plotki w TS: `hello` → `have` → `want` → `events` ([PROTOKOL_MESH.md](PROTOKOL_MESH.md), pkt 3). Nowe zdarzenie idzie od razu do połączonych sąsiadów.
4. B pokazuje zgłoszenie z oznaczeniem „📡 z sieci telefonów, 1 przeskok”.

**Kryteria akceptacji**
- Tryb samolotowy + Bluetooth + Wi-Fi na obu telefonach: zgłoszenie z A jest na B w ≤ 20 s od zapisu (telefony obok siebie, połączone).
- Telefony, które dopiero się zobaczyły, wymieniają brakujące zdarzenia w ≤ 60 s.
- Po oddaleniu do rozłączenia i powrocie telefony łączą się same, bez Stop/Start (lekcja z S-1: po rozłączeniu szukanie trzeba uruchomić od nowa).
- Pośrednik przesyła `raw` bez ponownego kodowania; B liczy to samo `id` co A (test Vitest na dwóch torbach w pamięci).
- To samo zdarzenie otrzymane dwa razy jest w torbie raz.
- Inicjuje strona o mniejszej nazwie, druga dołącza po 8 s (jak w spike'u); błąd „już połączono” jest ignorowany.

### UC-4 · Drugi świadek potwierdza to samo zdarzenie
**Aktor:** drugi świadek (B). **Historyjka:** N-15 (część). **Kto:** Os. 3.

1. B, który ma już zgłoszenie A, sam zgłasza „Wypadek” w pobliżu.
2. Ekran: „To zdarzenie już zgłoszono. Twoje zgłoszenie je potwierdza.”

**Kryteria akceptacji**
- Dwa zgłoszenia tego samego typu w promieniu 50 m z dwóch telefonów dają jeden incydent ze statusem „zweryfikowany (2 niezależne zgłoszenia)” ([LOGIKA.md](LOGIKA.md), pkt 3–4).
- Wynik nie zależy od kolejności napływu (test z losowaniem).

### UC-5 · Telefon oddaje torbę węzłowi i dostaje potwierdzenie
**Aktor:** B przy laptopie. **Historyjka:** N-06. **Kto:** Os. 1 (węzeł), Os. 2 (wywołanie z telefonu).

1. B łączy się z Wi-Fi sieci demo (hotspot S24 nie wchodzi w tryb samolotowy, zob. [SPRZET_I_SRODOWISKO.md](SPRZET_I_SRODOWISKO.md)).
2. Aplikacja sama wysyła torbę na `http://<IP>:5080/api/sync` (adres węzła wpisany na sztywno w ustawieniach).
3. Węzeł weryfikuje, zapisuje w SQLite i odpowiada `NODE_ACK` (+ `out`, zob. UC-7).
4. B pokazuje „✓ dotarło do sztabu”.

**Kryteria akceptacji**
- Bez kliknięcia: w ≤ 10 s od połączenia z siecią torba jest na węźle.
- To samo zdarzenie wysłane dwa razy jest w bazie raz.
- Zmiana jednego bajtu w `Wire` → odrzucenie z powodem „zły podpis” (tabela `rejects`).
- `NODE_ACK` podpisany kluczem z `server/data/node.key` (pliku nie commitujemy).

### UC-6 · Koordynator widzi incydent na dashboardzie
**Aktor:** koordynator. **Historyjki:** N-17, N-15. **Kto:** Os. 3.

**Kryteria akceptacji**
- Incydent pojawia się na mapie w ≤ 2 s od zapisu w węźle (WebSocket).
- Widać: typ („medyczny”), liczbę zgłoszeń, status wiarygodności, kanał i liczbę przeskoków („przyszło przez mesh, 1 przeskok”).
- SOS jest wyróżniony w panelu „pilne”.

### UC-7 · „Wyślij pomoc” → „Ekipa w drodze”
**Aktorzy:** koordynator, B. **Historyjka:** N-23 (wersja minimalna). **Kto:** Os. 3 (dashboard i ekran), Os. 1 (węzeł).

1. Koordynator klika przy incydencie „Wyślij pomoc” → wybiera ekipę (`TEAM` z danych startowych, np. „OSP Ekipa 1”).
2. Węzeł tworzy `ASSIGN` swoim kluczem i oddaje go telefonom w polu `out` następnej odpowiedzi `/api/sync`.
3. Telefon autora zgłoszenia (`ref` albo `also`) pokazuje zielony ekran „🚑 Ekipa w drodze: OSP Ekipa 1 (14:07)” z wibracją.

**Kryteria akceptacji**
- Od kliknięcia do komunikatu na B (w sieci węzła) ≤ 10 s.
- `ASSIGN` od klucza spoza listy zaufanych węzłów jest odrzucany (test Vitest).
- `ASSIGN` z 2 id w `also` ma `Wire` ≤ 220 B (test rozmiaru).

## 2. POWINNO

### UC-8 · Potwierdzenie i przydział wracają przez mesh do A
**Historyjka:** N-10 (wersja minimalna). **Kto:** Os. 2 + Os. 1. Krok 5 demo.
- B wraca do A. `NODE_ACK` i `ASSIGN` przechodzą plotką: na A „✓ Sztab otrzymał zgłoszenie” i „🚑 Ekipa w drodze”.
- `NODE_ACK` i `ASSIGN` przyjmowane tylko od zaufanego węzła (jeden `Ingest`).
- Po `NODE_ACK` B przestaje nieść zgłoszenie A (licznik „niosę” spada), a zdarzenie nie wraca od innych (nagrobek).

### UC-9 · Pasek sieci
**Historyjka:** N-11 (wersja minimalna). **Kto:** Os. 3.
- „2 telefony obok · niosę 3 (1 SOS) · sztab: 2 min temu”, odświeżane na bieżąco ze zdarzeń wtyczki.

### UC-10 · Punkty: woda, prąd, schronienie
**Historyjka:** N-16 (bez prognozy). **Kto:** Os. 3.
- Lista punktów z danych startowych na mapie telefonu i dashboardu; zmiana zapasu offline dociera do węzła i jest widoczna na dashboardzie.

## 3. REZERWA

### UC-11 · Symulator rozchodzenia na dashboardzie
**Historyjka:** N-12. **Kto:** Os. 1. 30 wirtualnych telefonów wymienia zdarzenia tym samym kodem sesji z `core/`; wykres czasu rozchodzenia na slajd („co przy 100 osobach w sali”).

### UC-12 · Migawka przez mesh
**Historyjka:** N-14. Telefon, który był przy węźle, przynosi podpisaną migawkę do A; mapa na A się aktualizuje.

### UC-13 · Czuwanie po własnym SOS: telefon sam przyciąga uwagę
**Aktor:** poszkodowany (A), który wysłał SOS dla siebie i może stracić przytomność. **Historyjka:** brak (nowa, do dopisania w PLAN.md). **Kto:** Os. 3 (ekran), Os. 2 (dźwięk, latarka, praca przy zgaszonym ekranie).

Ratownik jest już blisko (dostał SOS przez mesh albo `ASSIGN`), ale nie widzi poszkodowanego: gruz, dym, noc, krzaki. Jeśli poszkodowany osłabł i nie potwierdza co jakiś czas, że jest przytomny, telefon sam zaczyna piszczeć i świecić, żeby dało się go znaleźć. Wszystko dzieje się na telefonie, bez sieci.

1. Po wysłaniu własnego SOS (po oknie „Cofnij”) ekran czekania pokazuje duży przycisk „Jestem przytomny” i rusza licznik czuwania.
2. Co 3 min telefon wibruje i prosi: „Dotknij, jeśli jesteś przytomny”. Każde dotknięcie ekranu albo przycisk głośności zeruje licznik.
3. Brak reakcji przez 60 s → **tryb alarmu**:
   - głośny, przerywany sygnał na strumieniu alarmu (`AudioManager.STREAM_ALARM`, maksymalna głośność), także gdy telefon jest wyciszony;
   - latarka miga wzorem SOS (··· – – – ···) przez `CameraManager.setTorchMode`;
   - ekran na pełnej jasności, białe tło z napisem „🆘 TU JEST OSOBA POTRZEBUJĄCA POMOCY” (ekran nie miga szybciej niż 1 Hz, bez efektów stroboskopowych).
4. Dotknięcie „Jestem przytomny” (albo przez ratownika: „Znaleziono, wyłącz alarm”) wyłącza alarm i wraca do czuwania.
5. Czuwanie kończy się, gdy użytkownik zamknie SOS (`CLOSE`) albo je wyłączy w ustawieniach SOS.

**Kryteria akceptacji**
- Czuwanie włącza się tylko dla własnego SOS, nie dla zgłoszeń zagrożeń i nie dla SOS sąsiadów.
- Bez reakcji: od prośby do sygnału dźwiękowego i latarki ≤ 60 s (test z atrapą zegara w TS; na telefonie stoperem).
- Jedno dotknięcie zatrzymuje dźwięk, latarkę i jasny ekran w ≤ 1 s.
- Alarm działa w trybie samolotowym i przy wyciszonym telefonie (Galaxy S24 i A3).
- Bateria: przy poziomie < 15% latarka miga rzadziej (raz na 10 s), a sygnał dźwiękowy zostaje; czuwanie nie wyłącza meshu.
- Funkcja wyłącznie lokalna: stan czuwania nie opuszcza telefonu, nie powstaje żadne zdarzenie, format i protokół bez zmian.

**Ograniczenie na hackathon:** aplikacja na ekranie (`keepAwake`), jak w UC-3. Docelowo alarm uruchamia `MeshService` w Kotlinie, bo musi działać przy zgaszonym ekranie i zabitym WebView (zasada z CLAUDE.md).

## 4. Kolejność pracy (5.12, 19:00 → 6.12, 09:00)

| Godziny | Os. 1: dane i węzeł | Os. 2: Android | Os. 3: UI i sztab |
|---|---|---|---|
| 19:00–21:00 | szkielet npm workspaces; `core/`: codec, crypto, events + pierwsze wektory | szkielet Capacitor (`app/`), wtyczka `Nearby` przeniesiona ze spike'a | ekran główny, UC-1, UC-2 na atrapie wtyczki |
| 21:00–00:00 | węzeł `/api/sync` + SQLite + `NODE_ACK` (UC-5) | torba w Dexie, sesja plotki w TS z testami w pamięci | dashboard: mapa + WebSocket (UC-6) |
| 00:00–02:00 | `ASSIGN` i pole `out` (UC-7), dane startowe (`TEAM`, punkty) | **UC-3 na S24 + A3**, w tym powrót po oddaleniu | deduplikacja i wiarygodność (UC-4), „Wyślij pomoc” i „Ekipa w drodze” (UC-7) |
| 02:00–03:00 | **wspólnie:** demo kroki 0–4 na telefonach → **nagrać wideo zapasowe** | | |
| 03:00–06:00 | UC-8 (`NODE_ACK`/`ASSIGN` przez mesh) | UC-8 po stronie telefonu | UC-9, UC-10 |
| 06:00–09:00 | slajdy, 3 próby demo ze stoperem, poprawki tylko krytyczne | | |

Jeśli o 02:00 UC-3 nie działa na telefonach: demo pokazuje UC-1, UC-5, UC-6, UC-7 przez Wi-Fi węzła, a UC-3 z wideo ze spike'a + UC-11.

## 5. Poza zakresem hackathonu (na slajd)
- Praca przy zgaszonym ekranie i w kieszeni (`MeshService` jako usługa w tle, tryby pracy N-09).
- Latarnia BLE (E5), LoRa (E4), SMS (E4), mDNS (N-13; adres węzła wpisany na sztywno).
- Szyfrowanie pozycji SOS (O-3), `NODE_CERT`, węzeł ↔ węzeł, widok ekipy i `TASK_STATUS`.
