# Otwarte pytania projektowe (DEMO i MVP)

> Stan na 5.12, ~14:30. Wynik przeglądu [USE_CASES.md](USE_CASES.md), [USER_STORIES.md](USER_STORIES.md), [PROPOZYCJE.md](PROPOZYCJE.md) i README. Każde pytanie ma rekomendację i pole **Decyzja**. Po podjęciu decyzji wpisujemy ją tutaj i przenosimy do USE_CASES.md / USER_STORIES.md.

## 🔴 Do rozstrzygnięcia przed 16:00 (blokują fundament)

### Q1. Kto wystawia hotspot?
Windows zwykle nie włączy „Hotspotu mobilnego”, jeśli laptop sam nie ma żadnego połączenia, a na demo internetu ma nie być.

**Rekomendacja:** hotspot wystawia telefon z wyłączonymi danymi komórkowymi albo mały router. Laptop i telefony demo łączą się z nim jako klienci. Sprawdzić w pierwszym teście z T-02.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 1

### Q2. Stały adres laptopa
Certyfikat `mkcert` jest wystawiony na konkretny IP, a PWA jest zapisana w cache telefonu pod adresem, z którego została zainstalowana. Jeśli DHCP przydzieli laptopowi inny IP, certyfikat przestaje pasować i aplikacja offline przepada.

**Rekomendacja:** ustawić stały IP laptopa w sieci hotspotu i nigdy go nie zmieniać.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 1

### Q3. Na czym liczymy podpis
Zdarzenia płyną przez WebSocket (JSON) i przez QR (CBOR). Podpis musi dać się sprawdzić po każdej konwersji.

**Rekomendacja:** podpisujemy kanoniczny zapis `{type, author, ts, data}`, np. JSON z posortowanymi kluczami. `id` to hash tego zapisu. `author` to pełny klucz publiczny (32 B).

**Decyzja:** _do ustalenia_ · **Kto:** osoba 1

### Q4. Lista typów zdarzeń i ich pól
W dokumentach pojawia się już ~10 typów: `SOS`, `HAZARD`, `STOCK_DELTA`, `POINT_STATUS`, `LOCATION_UPDATE`, `LOCATION_CONFIRM`, `PROXIMITY_FIX`, a w MVP potwierdzenie, przydział i zamknięcie. Nigdzie nie ma ich wspólnej definicji, a trzy osoby piszą do tych samych typów.

**Rekomendacja:** osoba 1 spisuje je w `core/events.ts` do 16:00, razem z polem `ref` dla zdarzeń, które odnoszą się do innych.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 1

### Q5. „Cofnij” SOS kontra dziennik, z którego nic się nie usuwa
US-02 mówi, że „Cofnij” usuwa zdarzenie z bazy. Przy połączeniu z węzłem US-08 wysyła je jednak w mniej niż 2 s, więc często będzie już za późno.

**Rekomendacja:** nowe zdarzenia SOS przez 5 s nie trafiają do kolejki wysyłki. Jeśli mimo to wyjdą, „Cofnij” tworzy zdarzenie `CANCEL`.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 1 + osoba 2

## 🟠 Sprzeczności między dokumentami

### Q6. Progi wiarygodności
`PROPOZYCJE.md` podaje „zweryfikowane” od wyniku ≥ 3 i „niepewne” od 1 do 2,5. `USE_CASES.md` i US-16 podają ≥ 2 i przedział 0–2.

**Rekomendacja:** zostawić ≥ 2. Przy progu ≥ 3 dwa zgłoszenia w kroku 2 demo nie dadzą zielonego incydentu.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 3

### Q7. Zgłoszenie zagrożenia: z ekranem potwierdzenia czy bez
US-04 ma ekran potwierdzenia z przyciskiem „Zgłoś”. `PROPOZYCJE.md` proponuje zapis od razu po dotknięciu kafelka i 5 s na cofnięcie.

**Rekomendacja:** zapis od razu i cofnięcie, tak samo jak przy SOS. Mniej kliknięć w stresie i jeden wzorzec w całej aplikacji.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 2

### Q8. Kategorie zagrożeń
`USE_CASES.md` ma 5 kategorii. `PROPOZYCJE.md` ma 6, z dodatkowym „wypadkiem”, i siatkę 2×3.

**Rekomendacja:** 6 kategorii, bo siatka jest wtedy pełna.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 2

### Q9. „Ranny” w scenariuszu demo
W kroku 2 telefony zgłaszają „zalana ulica, ranny”, ale w zakresie DEMO nie ma jak zapisać, że ktoś jest ranny. Ankieta (UC-49) jest dopiero w rezerwie MVP.

**Rekomendacja:** albo zmieniamy tekst scenariusza na samo „zalana ulica”, albo dodajemy do zgłoszenia przycisk „są ranni” (~0,5h).

**Decyzja:** _do ustalenia_ · **Kto:** cały zespół

### Q10. Lista „Hot” w sztabie
`PROPOZYCJE.md` proponuje sortowanie po „gorącości” z oznaczeniem „Rośnie: +N w 10 min”. US-19 sortuje według priorytetu i wiarygodności.

**Rekomendacja:** wziąć tylko ikony z opisem powodu (✅ ❔ ⚠️ i „połączono 6 zgłoszeń w 1”). To mało pracy i pokazuje jury nasze wyróżniki. „Rośnie” zostawić na później.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 3

## 🟡 Doprecyzowanie logiki (do 22:00)

### Q11. Czy zgłoszenia SOS się łączą?
Deduplikacja (US-15) łączy zgłoszenia tej samej kategorii, a SOS nie ma kategorii.

**Rekomendacja:** SOS nigdy nie jest łączony, bo każda osoba to osobne wezwanie. Łączymy tylko zgłoszenia zagrożeń.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 3

### Q12. Stałe ID incydentu
Klastrowanie przelicza się od nowa, gdy przyjdzie dokładniejsza pozycja, więc skład incydentu może się zmieniać. Potwierdzenia (UC-07) i przydział ekipy (UC-38) muszą się do czegoś trwale odwoływać.

**Rekomendacja:** ID incydentu to `id` jego pierwszego zgłoszenia. Potwierdzenia i przydziały wskazują konkretne zgłoszenie, a nie incydent.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 3

### Q13. Gdzie liczymy incydenty
Według US-19 robi to sztab. `PROPOZYCJE.md` chce jednak ikon wiarygodności także na mapie mieszkańca, a UC-07 wymaga listy incydentów na telefonie.

**Rekomendacja:** kod klastrowania i wiarygodności umieścić w `core/`, wspólnym dla telefonu i sztabu. Zmienia to podział plików między osobą 1 i osobą 3.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 1 + osoba 3

### Q14. Co nadaje QR
Po synchronizacji z węzłem telefon ma u siebie wszystkie zdarzenia, nie tylko 20 z demo. Paczka QR może urosnąć do setek zdarzeń i K przestanie wynosić ~9.

**Rekomendacja:** QR nadaje tylko zdarzenia, których węzeł jeszcze nie ma (bez potwierdzenia od węzła), z limitem ~8 KB w kolejności z UC-21.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 2

### Q15. Co oznacza „czeka” w pasku stanu (UC-25)
W dzienniku zdarzeń nie ma potwierdzeń dostarczenia.

**Rekomendacja:** lokalnie oznaczamy zdarzenia, które węzeł już ma. „Czeka” to wszystkie pozostałe. Tej samej flagi używa QR w Q14.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 1

### Q16. Prognoza dla leków i to, które punkty mają agregat
US-18 nie ma normy zużycia leków, a `PROPOZYCJE.md` pokazuje „Leki na 3 dni”. Nie wiadomo też, które punkty mają agregat i czy pracuje on bez przerwy.

**Rekomendacja:** leki wyłączyć z prognozy i pokazywać tylko ich stan. W `seed.json` dodać pole `generator: true` z założeniem pracy 24/7.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 3

### Q17. Mapa offline: skąd kafelki i jaka biblioteka
Nie wolno masowo pobierać kafelków z serwerów OSM, a nigdzie nie wybraliśmy innego źródła. To ~4h ryzyka u osoby 2.

**Rekomendacja:** wyciąg Protomaps (PMTiles) dla jednej dzielnicy i plugin `protomaps-leaflet`. Jedna konfiguracja dla telefonu i dashboardu. Dzielnicę wybiera osoba 3 w T-03.

**Decyzja:** _do ustalenia_ · **Kto:** osoba 2 + osoba 3

---

## Decyzje świadomie odłożone
Nie blokują DEMO, ale jury może o nie zapytać:
- **Każdy może zmienić zapasy dowolnego punktu.** Podpis gwarantuje tylko, że nikt nie podmienił treści, a nie że autor miał prawo jej zmienić. Uprawnienia ról (UC-03, UC-55) są w P1. Na pytanie jury odpowiadamy: „tokeny ról w kolejnej wersji”.
- **Fałszywy `PROXIMITY_FIX`.** Odbiorca QR podpisuje pozycję innej osoby, więc ktoś mógłby podać nieprawdziwą. Akceptujemy to.
- **Zegary telefonów.** Okno 30 min, wiek pozycji i rozstrzyganie „ostatni zapis wygrywa” zakładają poprawny czas na telefonie. Telefony synchronizują zegar z sieci, więc w demo nie będzie problemu.
- **Pełny dziennik na każdym telefonie.** Telefony dostają wszystkie zgłoszenia, także cudze SOS, co jest problemem prywatności. Widok zanonimizowany (UC-52) jest w P1.

## Pytania organizacyjne
- **Ile mamy telefonów z Androidem?** Demo potrzebuje 3 telefonów i laptopa, a jeśli hotspot wystawia telefon (Q1), to 4 urządzeń.
- **Kto przenosi decyzje do `USE_CASES.md` i `USER_STORIES.md`?** `PROPOZYCJE.md` wciąż oznacza wszystko jako „do decyzji”.
