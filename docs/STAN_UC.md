# Stan przypadków użycia (UC-1 … UC-13)

> Co z [PRZYPADKI_UZYCIA.md](PRZYPADKI_UZYCIA.md) jest zrealizowane i **jak to sprawdziliśmy**. Stan na 5.12, ok. 22:30, `main` po #65; UC-13: 6.12, ok. 02:30, `main` po #78.
> Sprzęt: Galaxy S24 (Android 17, hotspot dla laptopa) + Galaxy A3 (Android 7.0, Chrome 101 jako WebView, tryb samolotowy), węzeł i dashboard na laptopie. Protokół testu radia: [app/TEST_RADIA.md](../app/TEST_RADIA.md).

**Legenda:**
- ✅ działa na telefonach;
- 🧪 sprawdzone tylko testem (Vitest / JUnit);
- ⏳ zrobione w kodzie, niesprawdzone;
- ❌ nie zrobione.

## Podsumowanie

| UC | Poziom | Stan | Czego brakuje |
|---|---|---|---|
| UC-1 Zgłoszenie bez internetu | MUSI | ✅ | — |
| UC-2 SOS przytrzymaniem | MUSI | ✅ / ⏳ | przytrzymanie 2 s w UI A3 nie sprawdzone na telefonie |
| UC-3 Zgłoszenie samo na drugi telefon | MUSI | ✅ / ⏳ | oddalenie i powrót, 10 spotkań A–B, oba telefony w trybie samolotowym |
| UC-4 Drugi świadek potwierdza | MUSI | 🧪 | test na telefonach |
| UC-5 Torba do węzła, potwierdzenie | MUSI | ✅ | — |
| UC-6 Incydent na dashboardzie | MUSI | ✅ / ⏳ | pomiar ≤ 2 s |
| UC-7 „Wyślij pomoc” → „Ekipa w drodze” | MUSI | ✅ | — |
| UC-8 Potwierdzenie i przydział przez mesh | POWINNO | ✅ | — |
| UC-9 Pasek sieci | POWINNO | ✅ | — |
| UC-10 Punkty | POWINNO | ✅ / ⏳ | zmiana zapasu offline → dashboard |
| UC-11 Symulator | REZERWA | ⏳ | uruchomienie i wykres na slajd |
| UC-12 Migawka przez mesh | REZERWA | ✅ | — |
| UC-13 Czuwanie po własnym SOS | REZERWA | ✅ / ⏳ | pełna ścieżka SOS → pytanie po 3 min → alarm po 4 min; dźwięk na ucho; A3 |

## Szczegóły

### UC-1 · Świadek zgłasza zagrożenie bez internetu ✅
- ✅ A3 w trybie samolotowym: „Zgłaszam” → „Pożar” / „Zawalenie” (+ „Są ranni”) = 2–3 dotknięcia, zgłoszenie w torbie i na liście „Moje”.
- ✅ Po zabiciu aplikacji zgłoszenie dalej w torbie, ten sam klucz urządzenia (A3, S24).
- 🧪 `id` = SHA-256 `body`, podpis Ed25519, `Wire` ≤ 220 B (`core/test`); torba przetrwa restart (`app/test/bag.test.ts`).

### UC-2 · SOS jednym przytrzymaniem ✅ / ⏳
- ✅ „Cofnij” w ciągu 5 s: SOS znika, połączony sąsiad nic nie dostaje (S24 → A3, ekran diagnostyczny).
- 🧪 SOS pierwszy w `have` i `events` (`app/test/gossip.test.ts`); bez fixa GPS `noLocation` (`core/test`).
- ⏳ Przytrzymanie 2 s z pierścieniem i wibracją w UI A3 jest w kodzie, ale nikt go nie sprawdził na telefonie.

### UC-3 · Zgłoszenie samo przechodzi na drugi telefon ✅ / ⏳
- ✅ Telefony łączą się bez dotknięcia: 2–18 s od znalezienia.
- ✅ Zgłoszenie A3 → S24 w ~6 s od zapisu (5 s „Cofnij” + ~1 s); kryterium ≤ 20 s.
- ✅ Plotka gorliwa: nowe zgłoszenie idzie przez otwarte połączenie, bez nowej sesji.
- ✅ Na odbiorcy: „📡 z sieci telefonów, 1 przeskok”.
- 🧪 `raw` bez ponownego kodowania, to samo `id` po 3 przeskokach, duplikat zapisany raz, sesje na 2/3/4/10 telefonach (`app/test/gossip.test.ts`); kto inicjuje (`PeerTableTest`).
- ✅ Po restarcie Bluetootha / aplikacji telefony łączą się same. Poprawka „duchów” Nearby (#58): z 64 s do ~14 s.
- ⏳ Oddalenie do rozłączenia i powrót ≤ 60 s oraz 10 spotkań A–B (kroki 6–7 w TEST_RADIA.md).
- ⏳ Oba telefony w trybie samolotowym. Dotąd był w nim tylko A3, bo S24 jest hotspotem.

### UC-4 · Drugi świadek potwierdza to samo zdarzenie 🧪
- 🧪 Dwa zgłoszenia w promieniu 50 m → jeden incydent „zweryfikowany”; wynik niezależny od kolejności (`core/test/state.test.ts`, A3).
- ⏳ Na telefonach nie sprawdzone: komunikat „To zdarzenie już zgłoszono…” przy drugim zgłoszeniu w tym samym miejscu (oba telefony muszą mieć fix GPS).

### UC-5 · Telefon oddaje torbę węzłowi i dostaje potwierdzenie ✅
- ✅ S24 w sieci węzła: torba na węźle ~1 s od startu aplikacji, sync co 5 s, bez kliknięcia; kryterium ≤ 10 s.
- ✅ Zgłoszenie A3 na węźle z `via: mesh`, `hops: 1`; A3 nigdy nie był w sieci węzła (W-20.1).
- ✅ „✓ dotarło do sztabu” na telefonie.
- 🧪 To samo zdarzenie dwa razy = raz w bazie; zmieniony bajt → `bad_signature` w `rejects`; `NODE_ACK` podpisany kluczem z `server/data/node.key` (`server/test`, `app/test/sync.test.ts`).

### UC-6 · Koordynator widzi incydent na dashboardzie ✅ / ⏳
- ✅ Incydent z A3 w panelu „Pilne”: typ, „medyczny”, liczba zgłoszeń, wiarygodność, „przyszło przez mesh, 1 przeskok”; SOS wyróżniony na górze.
- ⏳ Czas ≤ 2 s od zapisu w węźle do mapy (WebSocket) nie zmierzony.

### UC-7 · „Wyślij pomoc” → „Ekipa w drodze” ✅
- ✅ Dashboard, „Wyślij pomoc” (OSP Ekipa 1) przy zgłoszeniu A3: na A3 „🚑 Ekipa w drodze: OSP Ekipa 1 (21:48)” po ~10 s, choć A3 był 1 przeskok od węzła (przez S24). Kryterium ≤ 10 s w sieci węzła, T-REACT ≤ 60 s.
- 🧪 `ASSIGN` od klucza spoza listy odrzucony (`app/test/sync.test.ts`, `core/test`); `ASSIGN` z 2 id w `also` ≤ 220 B (`core/test`).

### UC-8 · Potwierdzenie i przydział wracają przez mesh do A ✅
- ✅ A3 (tryb samolotowy) dostał od S24 `NODE_ACK` (1 przeskok) → „✓ dotarło do sztabu 21:37” w „Moje”.
- ✅ A3 dostał od S24 `ASSIGN` → „🚑 Ekipa w drodze”.
- ✅ S24 przestał nieść zgłoszenie A3 po potwierdzeniu („niosę 0”).
- 🧪 Nagrobek 48 h, `NODE_ACK`/`ASSIGN` tylko od zaufanego węzła (`app/test/demo-r.test.ts`, `bag.test.ts`).

### UC-9 · Pasek sieci ✅
- ✅ „1 telefon obok · niosę 0 · sztab: przed chwilą” na A3; „połączono ze sztabem · wszystko dostarczone” na S24; odświeżanie na bieżąco.

### UC-10 · Punkty: woda, prąd, schronienie ✅ / ⏳
- ✅ Na telefonie: 5 punktów z danych startowych na mapie i liście, z zapasami, prognozą i wiekiem danych.
- ✅ Na dashboardzie: punkty na mapie.
- ⏳ Zmiana zapasu offline (`STOCK_DELTA`, rola operatora) → widoczna na dashboardzie: nie sprawdzone na telefonach.

### UC-11 · Symulator rozchodzenia ⏳
- ⏳ `tools/sim/` i przycisk „Symulator” na dashboardzie są (A1 #34, A3 #49).
- ⏳ Nikt ich nie uruchomił na demo ani nie zrobił wykresu dla 30 telefonów na slajd.

### UC-12 · Migawka przez mesh ✅
- ✅ A3 przyjął od S24 podpisaną migawkę węzła; mapa na A3 pokazuje punkty i incydenty z migawki.
- Dwie poprawki przed tym:
  - #64: węzeł wysyłał pustą migawkę, więc potwierdzone zgłoszenia znikały z mapy;
  - #65: mapa nie dopasowywała widoku do zgłoszeń, które doszły po punktach.

### UC-13 · Czuwanie po własnym SOS ✅ / ⏳
Historyjka N-24, #78. Funkcja wyłącznie lokalna, nie tworzy zdarzeń.
- ✅ S24: wtyczka `Alarm` (Kotlin) włącza latarkę wzorem SOS (log `dumpsys media.camera`: włączenia i wyłączenia co 250/750 ms).
- ✅ S24: głośność `STREAM_ALARM` na czas alarmu zmieniona (test cichy: 11 → 2 z 15) i po wyłączeniu przywrócona (11); latarka zgaszona.
- ✅ S24: `./gradlew test assembleDebug` przechodzi; APK zainstalowany.
- 🧪 Fazy czuwania (pytanie po 3 min, alarm po 60 s bez reakcji, reakcja zeruje licznik), tylko własne SOS po „Cofnij” i nie zamknięte, wzór latarki i rzadsze błyski przy baterii < 15% (`app/test/vigil.test.ts`).
- ⏳ Pełna ścieżka w aplikacji: SOS → po 3 min „Czy jesteś przytomny?” → po 4 min alarm → dotknięcie albo przycisk głośności wyłącza w ≤ 1 s.
- ⏳ Głośność dźwięku na ucho przy wyciszonym telefonie i w trybie samolotowym.
- ⏳ A3 (Android 7.0): nie sprawdzone.
- Do testów w nocy: ekran diagnostyczny, „🔔 Test alarmu (cicho, 5 s)” (15% głośności).

## Znane ograniczenia (na slajd albo do poprawy)
- Zgłoszenie bez fixa GPS (`noLocation`) nie ma znacznika na mapie, jest tylko na liście jako „miejsce nieznane”. Na demo: złapać fix na A3 przed zgłoszeniem.
- W DEMO aplikacja musi być na ekranie. W tle albo przy zgaszonym ekranie WebView zwalnia sync i plotkę. Praca w tle to MVP (`MeshService`, jeszcze nie podpięty).
- Przycisk „wstecz” na Androidzie zamyka aplikację zamiast wrócić na ekran główny.
- Czuwanie po SOS (UC-13) liczy czas w WebView: przy zgaszonym ekranie albo zabitej aplikacji alarm się nie włączy. Docelowo w `MeshService`.
- Klucz węzła musi być w `seed/nodes.json` **przed** zbudowaniem APK, a adres węzła w `VITE_NODE_URL`.
