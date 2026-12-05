# Przegląd spójności ISKRY 2.0: problemy i błędy krytyczne

> Stan na 5.12.2026, 17:32, `main` @ `94eeb0a`. W toku: PR #18 (wersja minimalna i plan awaryjny), oznaczany jako **[#18]**. PR #15 dotyczy usuniętego katalogu `przebudowa/` i jest zastąpiony przez #18.
>
> Ten plik **niczego nie rozstrzyga**. Każda propozycja wymaga decyzji zespołu, a zmiany kontraktu danych (MODEL_DANYCH.md, `testvectors/`) zgody osoby odpowiedzialnej za model danych (CLAUDE.md).

## 1. Błędy krytyczne (mogą wyłożyć demo albo kontrakt danych)

> **Stan 5.12.2026 wieczorem: K-1…K-7 rozwiązane** w `main` (scalone z gałęzi `docs/assign-reakcja`; decyzje P16–P21 w [DECYZJE.md](DECYZJE.md), do zatwierdzenia przez zespół):
> - ✅ **K-1:** MODEL_DANYCH.md pkt 4 „Potwierdzenia się nie zapętlają”, PROTOKOL_MESH.md pkt 5 („niepotwierdzone”), DALEKI_ZASIEG.md pkt 1 (telefon nie wysyła zdarzeń węzła, węzeł zwraca istniejący `NODE_ACK`).
> - ✅ **K-2:** `Ingest` (PROTOKOL_MESH.md pkt 7) sprawdza zaufanie w kroku 5, przed limitami autora; zaufane węzły nie mają limitów.
> - ✅ **K-3:** LOGIKA.md pkt 2–3: promień zgłoszenia `ts − fixTs` do łączenia, promień od „teraz” tylko na mapie.
> - ✅ **K-4:** typ jako liczba 1–23, klucze w kolejności RFC 8949 pkt 4.2.1, `NODE_ACK` przez LoRa ≤ 8 id; nowa tabela rozmiarów w MODEL_DANYCH.md pkt 2 (wszystkie ≤ 220 B).
> - ✅ **K-5:** LOGIKA.md pkt 3 „Kto może zamknąć”, przycisk „Zamknij” w INTERFEJS.md pkt 9, wiersz w PROTOKOL_MESH.md pkt 9.
> - ✅ **K-6:** PLAN.md pkt 0.5: ten sam kod 2.0 bez radia, React z węzła po HTTP (bez trybu offline na iPhone'ach), symulator.
> - ✅ **K-7:** SCENARIUSZE.md pkt 3 na 2 Androidy (łańcuch jako wariant rozszerzony), PLAN.md 0.3 i ryzyka, DECYZJE.md O-1.

### K-1. `NODE_ACK` potwierdza sam siebie: pętla bez końca i zalanie sieci
- MODEL_DANYCH.md pkt 3: `NODE_ACK` ma „Prio 0, TTL 48 h”, czyli leży w torbie i rozchodzi się plotką.
- DALEKI_ZASIEG.md pkt 1: „Telefon wysyła wszystko, co ma do rozsyłania (własne i cudze)… co 30 s, gdy torba ma niepotwierdzone zdarzenia”.
- Nigdzie nie ma reguły „węzeł nie potwierdza `NODE_ACK`” ani „`NODE_ACK` nie jest niepotwierdzonym zdarzeniem”.

**Skutek:**
1. Telefon oddaje torbę razem z `NODE_ACK₁`.
2. Węzeł potwierdza go nowym `NODE_ACK₂`, z nowym `ts`, więc z nowym `id`.
3. `NODE_ACK₂` jest cudze i niepotwierdzone, więc za 30 s idzie do węzła i powstaje `NODE_ACK₃`. I tak dalej.
4. Potwierdzenie potwierdzenia usuwa `NODE_ACK₁` z toreb (nagrobek), więc przestaje ono docierać do telefonów, które nadal niosą oryginalne zgłoszenie.

**Propozycja:**
- węzeł nie potwierdza zdarzeń zaufanych węzłów,
- `NODE_ACK` nie liczy się jako „niepotwierdzone”,
- węzeł dla już potwierdzonego `id` zwraca **istniejący** `raw` `NODE_ACK` zamiast tworzyć nowy,
- wektor testowy w `ack.json`.

### K-2. Limit autora odrzuca `NODE_ACK` zaufanego węzła
- PROTOKOL_MESH.md pkt 7: krok 5 to „limity autora… ≤ 60 zdarzeń”, krok 6 to dopiero „NODE_ACK: autor na liście zaufanych”.
- Węzeł wystawia `NODE_ACK` przy każdej synchronizacji i dla każdych 16 id. Przy kilku telefonach i synchronizacji co 30 s przekracza 60 na godzinę, a wtedy telefony odrzucają prawdziwe potwierdzenia.

**Propozycja:** w `Ingest` sprawdzać listę zaufanych węzłów przed krokiem 5 i zwolnić je z limitów autora.

### K-3. Deduplikacja zależy od „teraz”, więc zgłoszenia przestają się łączyć po ~2 min
- LOGIKA.md pkt 2: `r = acc + (teraz − fixTs) / 1000 × 1,4 m/s`.
- LOGIKA.md pkt 3: „Nie łączymy… z promieniem > 200 m”.

Przy `acc` = 20 m promień przekracza 200 m po **~128 s** od odczytu pozycji. Każde zgłoszenie starsze niż około 2 minuty przestaje się łączyć. W kroku 5 demo (SCENARIUSZE.md pkt 3) nie powstanie incydent „zweryfikowany”. Wynik zależy też od zegara i chwili liczenia, co łamie zasadę „wynik nie zależy od kolejności” (LOGIKA.md, N-15).

**Propozycja:** do łączenia liczyć promień na chwilę zgłoszenia (`ts − fixTs`). Promień od „teraz” zostaje tylko do rysowania okręgu na mapie.

### K-4. `LOCATION_UPDATE` i `NODE_ACK` nie mieszczą się w 220 B
Kodowanie CBOR policzone według MODEL_DANYCH.md pkt 1–3:

| Zdarzenie | `Wire` | Limit 220 B |
|---|---|---|
| `SOS` (pos + bateria + `ch`) | ~192 B | ✅ |
| `HAZARD` (`roadblock` + pos + bateria) | ~203 B | ✅ |
| `SURVEY` | ~201 B | ✅ |
| `CLOSE` | ~184 B | ✅ |
| `LOCATION_UPDATE` (`t` ma 15 znaków + `ref` 32 B + pos) | **~223 B** | ❌ |
| `NODE_ACK` z 10 id (MODEL_DANYCH.md pkt 1: „w LoRa najwyżej 10 id”) | ~230 B | ❌ (ponad 220 B, ale poniżej 233 B Meshtastic) |
| `NODE_ACK` z 16 id | ~284 B | dokument podaje „~260 B” |

Test rozmiaru z N-01 i CLAUDE.md („≤ 220 B”) od razu zawiedzie.

**Propozycja:** ustalić limit 233 B (rzeczywisty ładunek Meshtastic) albo skrócić kody typów. To zmiana kontraktu.

### K-5. `CLOSE` i `ASSIGN` od kogokolwiek: ten sam atak, przed którym chroni `NODE_ACK`
- MODEL_DANYCH.md pkt 3: `CLOSE` tworzy „autor albo ekipa”.
- LOGIKA.md pkt 3: incydent znika po `CLOSE … resolved od ekipy albo węzła`.

Ekipa nie ma żadnej listy kluczy. Nie ma też reguły „`CLOSE` z `safe` tylko od autora `ref`”. Każdy może więc zamknąć cudze SOS (`mistake`) albo wysłać fałszywe `ASSIGN` („Ekipa w drodze”). MODEL_DANYCH.md pkt 4 nazywa takie „uciszanie SOS” atakiem.

**Propozycja:** stan liczy `CLOSE` tylko wtedy, gdy autor `CLOSE` jest autorem `ref` albo zaufanym węzłem. `ASSIGN` przyjmujemy tylko od zaufanego węzła.

### K-6. Plan awaryjny [#18] 0.5 nie ma się na czym oprzeć
- [#18] 0.5: „budujemy według planu wersji 1 z tagu `v1-pwa`”. W tagu jest 14 plików i wszystkie to dokumenty, bez kodu.
- Plan wersji 1 to kanoniczny JSON (B5). DECYZJE.md pkt 2: „B5 … zastąpione przez P6”.
- Plan wersji 1 wymaga mkcert i HTTPS. DECYZJE.md pkt 2: „A5, B13, C2, C3, C7 (HTTPS, mkcert…) znikają”. CLAUDE.md: „Nie przywracaj z niej kodu ani dokumentów bez decyzji zespołu”.
- [#18] 0.5 i tak bierze protokół plotki z PROTOKOL_MESH.md, czyli formatu 2.0. Wychodzi mieszanka dwóch kontraktów.

**Propozycja:** plan B = ten sam kod 2.0 (`core/`, węzeł, dashboard, ten sam React), który na iPhone'ach i w Chrome działa przez węzeł (`fetch` + WebSocket), a do tego symulator plotki (N-12). Pierwsze godziny pracy są wtedy wspólne dla planu A i B.

### K-7. Demo zakłada sprzęt, którego nie ma
- SCENARIUSZE.md pkt 3: „co najmniej 4 telefony z Androidem (A, B, C, D)”.
- PLAN.md pkt 7 i DECYZJE.md O-1: „bez 4 nie zaczynamy E2”.
- T-ROOM wymaga 6 telefonów, T-CHAIN 4.
- Stan według [#18]: 1 Android (Galaxy S24) i 2 iPhone'y, bramka „drugi Android do ~21:00”.

Kroki 2–4 (łańcuch D → C → B → A, „przeskoki 1, 2”) są niewykonalne. Nawet przy 4 telefonach na jednym stole w `P2P_CLUSTER` wszystkie są w zasięgu A, więc każdy pokaże 1 przeskok i łańcucha nie będzie.

**Propozycja:** scenariusz na 2 Androidy: A zgłasza, B przenosi, B idzie do węzła, B wraca do A z „✓”. Dwa zgłoszenia (A i B) dają w kroku 5 incydent zweryfikowany.

## 2. Pozostałe sprzeczności i nieaktualne fragmenty

| Plik | Sekcja | Problem | Propozycja |
|---|---|---|---|
| PLAN.md | nagłówek | „Czas nie jest ograniczeniem” | [#18] to poprawia; scalić #18 |
| FUNKCJE.md | „Zakres na demo” | demo = „kroki 0–4”, sekcja 2 obejmuje pracę w tle; [#18] 0.3 mówi „kroki 0–3 i 5, krok 4 z rezerwy”, bez pracy w tle | ujednolicić po decyzji o zakresie demo |
| PLAN.md | Definicja „gotowe” 3–4 | `./gradlew test`, JUnit `GossipSession`, wektory TS ↔ Kotlin; przy logice w TS z [#18] 0.2 to martwe wymogi | definicja „gotowe” na hackathon: Vitest + działa na 2 telefonach |
| DECYZJE.md | P1–P14 | wszystkie mają status „P” (niezatwierdzone), a [#18] 0.2 łamie P3 (rdzeń w Kotlinie) i P9 (torba w Room) | dopisać P15 „wersja minimalna na hackathon” i zatwierdzić |
| CLAUDE.md | zasady techniczne | „Co musi działać przy zgaszonym ekranie, jest w Kotlinie”; [#18] przenosi torbę i plotkę do WebView | wyjątek „do 6.12” |
| README.md | Technologie, „Dlaczego natywna” | Room, BouncyCastle, foreground service; jury czyta kod w preeliminacjach (Zadanie-SW, 12:00–13:00), a kod będzie inny. W planie B README argumentuje przeciw własnemu demo | przed 11:45 opisać faktyczny stos |
| MODEL_DANYCH.md pkt 5 / CLAUDE.md | migawka | „Każda ścieżka przyjmowania idzie przez jeden `Ingest`”, ale `Ingest` odrzuca > 1024 B i wymaga `v/t/a/ts`, a migawka (24 KB, inny format) tego nie przejdzie | osobna ścieżka `acceptSnapshot` |
| MODEL_DANYCH.md pkt 1 i 5 | rozmiary | „Migawka 5–25 KB” wobec limitu „24 KB” | 5–24 KB |
| MODEL_DANYCH.md pkt 5 / LOGIKA.md pkt 4 i 7 | `merge` | widok `resident` jest „bez kluczy autorów”, a wiarygodność liczy „unikalnych autorów”; telefon nie odróżni, czy zgłoszenie z torby to nowy autor. Wynik na telefonie ≠ wynik na węźle | dodać do `Incident` skróty autorów albo napisać wprost, że telefon pokazuje przybliżenie |
| MODEL_DANYCH.md pkt 5 / PLAN.md pkt 6 | widok `staff` | rolę deklaruje sam telefon (`setRole`, `role` w `/api/sync`), więc każdy dostaje listę SOS; telefon ze `staff` może podać migawkę `staff` dalej przez mesh | nie wysyłać widoku `staff` przez `snap`; rola bez tokenu = `resident` |
| MODEL_DANYCH.md pkt 8 / DECYZJE.md O-3 | prywatność | ukrycie SOS w migawce `resident` nic nie daje, bo surowe SOS z pozycją i kluczem autora leży w torbie każdego telefonu | na slajdzie uczciwie: „jawne w v1” |
| PROTOKOL_MESH.md pkt 3 / MODEL_DANYCH.md pkt 6 | `have` | nie określono, że własne zdarzenia z `deliveredAt` (trzymane 7 dni) i zdarzenia z `holdUntil` nie trafiają do `have`; po wygaśnięciu nagrobków (48 h) dostarczone zgłoszenia znów krążą | „do rozsyłania” = bez `deliveredAt` i po `holdUntil` |
| PROTOKOL_MESH.md pkt 2 i 4 | skrót torby | gdy torby nie mogą się zrównać (odrzucenie przez zegar, limit, eksmisję), skróty zawsze się różnią, więc ponowne łączenie co 60 s bez końca i strata energii | pamięć „już oferowane temu sąsiadowi” |
| PROTOKOL_MESH.md pkt 5 | tryb „Aktywny” | „niepotwierdzone SOS” bez okna czasu oraz cudze SOS z TTL „do potwierdzenia”, które „nigdy nie wypada”, dają aktywny tryb na zawsze w całej sieci; spam SOS z wielu kluczy (Sybil) drenuje baterie | okno 10 min także dla cudzych SOS; limit cudzych SOS w torbie |
| PROTOKOL_MESH.md pkt 7 krok 8 | priorytet | podnosi priorytet tylko przy nadejściu `SURVEY`; gdy `HAZARD` przyjdzie po `SURVEY`, ma klasę 3 | liczyć przy obu |
| PROTOKOL_MESH.md pkt 5 / SCENARIUSZE.md pkt 2 | latarnia | tryb latarni = „jak aktywny + latarnia”, a scenariusz obiecuje „wiele godzin przy minimalnym zużyciu” | poprawić scenariusz |
| [#18] 0.2 / Zadanie-SW (kryterium 20%) | energia | wersja minimalna wycina tryby pracy („jeden tryb: stale ogłaszaj”, `keepAwake`), a kryterium wprost wymienia „oszczędzanie energii” | tryby pracy jako projekt na slajdzie, bez wymyślonych liczb |
| PROTOKOL_MESH.md pkt 2 / SCENARIUSZE.md pkt 3 krok 3 | łączność | Nearby może przełączyć połączenie na hotspot albo Wi-Fi Direct i zerwać połączenie telefonu z Wi-Fi węzła | sprawdzić w S-1, czy da się wyłączyć „disruptive upgrade” (nazwę opcji sprawdzić w aktualnej dokumentacji) |
| LOGIKA.md pkt 4 / MODEL_DANYCH.md pkt 3 | `CONFIRM` | +0,5 „jeśli był ≤ 300 m”, ale `CONFIRM {ref}` nie ma pozycji | dodać `pos?` albo usunąć bonus (E6) |
| DECYZJE.md O-4 / INTERFEJS.md pkt 8, LOGIKA.md pkt 7, FUNKCJE.md | cudze SOS w pobliżu | pytanie otwarte, a trzy dokumenty opisują to jak decyzję; CLAUDE.md zabrania implementacji otwartych pytań | nie w demo do czasu decyzji |
| DECYZJE.md O-1, O-9 / [#18] | sprzęt, PWA | O-1 „bez 4 nie zaczynamy”, O-9 „PWA nie na start”, a [#18] zmienia oba bez wpisu w DECYZJE.md | zapisać decyzję |
| DALEKI_ZASIEG.md pkt 1 | przykład | `http://10.0.0.2:5443`, a węzeł ma port 5080 (CLAUDE.md, SPRZET_I_SRODOWISKO.md pkt 5) | 5080 |
| SPRZET_I_SRODOWISKO.md pkt 5 | zapora | „Profil sieci: prywatna”, a CLAUDE.md: „profil publiczny… Nie przełączaj profilu bez testu” | zostawić wersję z CLAUDE.md |
| SPRZET_I_SRODOWISKO.md pkt 1 (main) | stan telefonów | „1 telefon”, a [#18]: S24 + 2 iPhone'y | scalić #18 |
| PLAN.md pkt 7 | ryzyka | „moduły LoRa zamówić w E0”; w nocy niewykonalne | LoRa tylko na slajd |
| ARCHITEKTURA.md pkt 3 / SPRZET_I_SRODOWISKO.md pkt 1 | minimalny Android | API 26 wobec „Android ≥ 10” | ≥ 10 |
| ARCHITEKTURA.md pkt 2 / PROTOKOL_MESH.md pkt 11 | interfejs `Link` | dwie różne listy metod | jedna |
| MODEL_DANYCH.md pkt 7 | przykład | kolejność kluczy `a,d,t,ts,v` to nie RFC 8949 4.2.1 (bajtowo: `a,d,t,v,ts`); nieszkodliwe, bo odbiorca nie koduje ponownie, ale myli przy wektorach | poprawić przykład |
| INTERFEJS.md pkt 3 | ankieta | „Ile osób? 3–5”, a `SURVEY.people` to liczba całkowita | kodować dolną granicę (3) |
| RESEARCH.md | wniosek, „Mapowanie na kryteria” | „sync przez animowany QR”, „klatki ≤ 400 B”, „skrzynka nadawcza (B22)”: to wersja 1; groźne, jeśli trafi na slajd | przepisać tabelę kryteriów |
| JAKOSC_DANYCH.md | całość | UC-07, UC-45, „skrzynka nadawcza”; nagłówek to zaznacza | zostawić jako tło |
