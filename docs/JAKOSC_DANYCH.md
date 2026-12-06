# Notatka: jakość danych od ludzi — jak to rozwiązują wdrożone systemy

> Notatka z 5.12 (~15:30). Problem: ludzie zgłaszają zdarzenia offline, wskazują miejsce „tam, gdzie im się wydaje”, a dane docierają do sztabu z opóźnieniem. Jak nie zawyżać liczby rannych, nie łączyć różnych zdarzeń na siłę i nie udawać dokładności, której nie mamy?
>
> **Notatka z wersji 1 (PWA + QR).** Wnioski dotyczą też obecnego projektu, ale numery decyzji niżej (B5, B14, C8…) to numery ze starego `docs/DECYZJE.md` w tagu `v1-pwa`. Bieżące reguły: [LOGIKA.md](LOGIKA.md).
>
> Powiązane (wersja 1): DECYZJE B5 (format zdarzenia), B14 (łączenie SOS), B18 (SOS czy „Są ranni”), C8 (niepewna pozycja), C9 (zgłoszenia ze schronu).

## Główna zasada
System nie zamieni złych danych w dobre. Może za to:
1. **nie pogarszać ich:** nie udawać dokładności i nie łączyć zgłoszeń na siłę,
2. **pokazywać ich jakość:** sztab widzi, co jest pewne, a co jest zgadywaniem,
3. **poprawiać obraz z każdym nowym zgłoszeniem:** niezależne zgłoszenia, które do siebie pasują, zawężają obszar.

**Dane nie giną.** W modelu G-Set żadne zgłoszenie nie jest usuwane ani nadpisywane (dziennik na węźle; telefon usuwa ze skrzynki nadawczej tylko zdarzenia potwierdzone przez węzeł, B22). Deduplikacja to tylko widok liczony z surowych zgłoszeń, więc ryzyko dotyczy błędnej decyzji sztabu, a nie utraty danych.

## Dwa błędy, które się wykluczają
- **Za dużo łączenia:** dwie różne ranne osoby stają się jednym incydentem. Do jednej z nich nikt nie pojedzie.
- **Za mało łączenia:** jedna ranna osoba zgłoszona przez 5 świadków wygląda jak 5 rannych. Sztab wysyła za dużo ekip.

O wyborze reguły decyduje to, który błąd jest groźniejszy. Ominięcie ofiary jest dużo gorsze niż nadmiarowy wyjazd.

| Rodzaj | Reguła | Dlaczego |
|---|---|---|
| **Zagrożenie miejsca** (zalanie, pożar, blokada, gaz) | Łączymy automatycznie (A10) | Pomyłka jest tania, a 20 osobnych „zalań” zasypałoby sztab szumem. |
| **SOS** | Łączymy tylko SOS z **tego samego telefonu**. Różne telefony to zawsze osobne incydenty. | Jeden telefon to zwykle jedna osoba. Dwie osoby nigdy nie zleją się w jedną. |
| **Ranni zgłaszani przez świadków** | Nie łączymy i nie mnożymy. System pokazuje „możliwe duplikaty” i **przedział**. | Tu oba błędy są groźne, więc system pokazuje niepewność zamiast zgadywać. |

> Wiersze „SOS” i „Ranni” to propozycje, które nie weszły do modelu. W [MODEL_DANYCH.md](MODEL_DANYCH.md) (pkt 6, `sosList`) SOS nie są łączone nigdy, także z tego samego telefonu (B14), a „Są ranni” to `SURVEY {ref, injured}` przy zgłoszeniu (B6), bez liczby rannych.

Przykład widoku w sztabie:
```
🩹 Ranni – ul. Wołoska          co najmniej 1, najwyżej 3
   3 zgłoszenia z 50 m w ciągu 10 min – mogą dotyczyć tych samych osób
   [Połącz]  [Zostaw osobno]
```
- **Dolna granica:** największa liczba rannych podana w jednym zgłoszeniu. **Górna granica:** suma ze wszystkich zgłoszeń.
- O połączeniu decyduje koordynator, a decyzja to zdarzenie w dzienniku, więc można ją cofnąć.
- **Prawdę ustala teren:** gdy ekipa zamyka incydent (UC-45), wpisuje faktyczną liczbę osób.

## Co robią wdrożone systemy

### 1. Waze: potwierdzanie przez przejeżdżających i wygasanie
Gdy kierowca przejeżdża obok zgłoszenia, aplikacja pyta **„Nadal tam jest?” / „Już nie ma”**. „Już nie ma” skraca czas wyświetlania, potwierdzenia go wydłużają. Zgłoszenie bez potwierdzeń **samo znika**.

**Dla nas:** UC-07 („też to widzę” / „już nieaktualne”) plus wygasanie. Incydent bez potwierdzeń blednie po czasie zależnym od kategorii (blokada drogi szybciej, zawalenie wolniej).

### 2. Systemy dyspozytorskie (CAD/112): system podpowiada, dyspozytor decyduje
Nowe zgłoszenie jest porównywane z istniejącymi. System dopisuje „podejrzewane duplikaty” z poziomem pewności, a **decyzję o połączeniu podejmuje dyspozytor**. (Źródło: patenty, więc to opis metody, a nie potwierdzona praktyka konkretnego produktu.)

**Dla nas:** dla ludzi (ranni, SOS) system tylko podpowiada, a nie łączy automatycznie.

### 3. Cursor on Target / ATAK (wojsko, także służby ratunkowe w USA): standard zapisu niepewnej pozycji
Każdy punkt ma:
- **`ce`**: promień w metrach, w którym pozycja leży z 95% pewnością,
- **`how`**: skąd pochodzi pozycja (GPS, wpisana ręcznie…),
- **`stale`**: czas, po którym informacja się przeterminowuje.

**Dla nas:** to pola, których i tak potrzebujemy, tylko w sprawdzonym standardzie. Na scenie: „format pozycji zgodny z CoT/ATAK”.

### 4. Common Alerting Protocol (standard OASIS; m.in. amerykańska służba meteorologiczna, Google Public Alerts)
Każdy alert ma osobno **pewność** (Observed / Likely >50% / Possible ≤50% / Unlikely / Unknown), **pilność** i **dotkliwość**.

**Dla nas:** „skąd wiesz?” ([widzę] [widziałem po drodze] [ktoś mówił]) i poziomy wiarygodności mapujemy na tę skalę. Daje to zgodność ze standardem i łatwy eksport do systemów alarmowych.

### 5. Kod Admiralicji (NATO, STANAG 2511): dwie osobne oceny
- **wiarygodność źródła:** od A (całkowicie wiarygodne) do F (nie da się ocenić),
- **wiarygodność informacji:** od 1 (potwierdzona przez inne źródła) do 6 (nie da się ocenić).

Rzetelne źródło może przekazać niepewną informację i odwrotnie.

**Dla nas:** UC-27 miesza obie rzeczy w jedną liczbę. Po rozdzieleniu:
- **źródło:** ekipa terenowa albo operator punktu = wysoka ocena, nieznany telefon = „nie da się ocenić” (reputacja to UC-29),
- **informacja:** ile niezależnych potwierdzeń.

Raport ekipy z miejsca ma najwyższą ocenę na obu osiach. Plotka powtórzona w schronie to „źródło nieznane, informacja niepotwierdzona”, nawet gdy zgłosi ją 8 osób (zob. C9).

### 6. USGS „Did You Feel It?”: agregacja do siatki
USGS od ponad 20 lat zbiera od ludzi zgłoszenia o odczutych trzęsieniach ziemi i grupuje je w kwadraty 1 km albo 10 km. **Zgłoszenia o zbyt małej dokładności pozycji nie trafiają na mapę z siatką**, tylko są pokazywane na poziomie kodu pocztowego albo miasta.

**Dla nas:** odpowiedź na „ludzie piszą, gdzie im się wydaje”. **Pokazujemy zgłoszenie z taką dokładnością, jaką naprawdę ma:** ±20 m to pinezka, ±300 m to kwadrat 1 km, „gdzieś na Mokotowie” to kolor całej dzielnicy. Mapa nigdy nie sugeruje dokładności, której nie ma.

### 7. AML w 112 i kody lokalizacji
- **AML (Advanced Mobile Location):** przy połączeniu z 112 telefon **sam** wysyła pozycję z promieniem dokładności. Działa w większości krajów UE, a Polska według źródeł jeszcze go wdraża. **Wniosek:** pozycja z urządzenia jest podstawą, a to, co wskazuje człowiek, jest uzupełnieniem (tak już mamy w założeniu 4).
- **Plus Codes (otwarte, od Google) i what3words (komercyjne, używane m.in. przez Metropolitan Police i London Fire Brigade):** krótki kod zamiast współrzędnych, łatwy do przekazania głosem. Plus Codes działają offline i są darmowe. **Dla nas (P1):** przy UC-11 i SMS-ie można przekazać kod, np. „9G4362J3+GR” przeczytany z ekranu sąsiada albo z kartki na drzwiach schronu.

## Jak to wygląda w praktyce dla 3 zgłoszeń offline
1. **Oddzielamy pewne od subiektywnego.** Każde zgłoszenie zapisuje: gdzie był zgłaszający (GPS, obiektywne), gdzie jego zdaniem jest zdarzenie (subiektywne) i skąd wie (deklaracja).
2. **Punkty orientacyjne zamiast przeciągania pinezki.** Lista „przy czym to jest?” (szkoła, skrzyżowanie) daje lepszą jakość niż pinezka w stresie. Pinezka dostaje promień zależny od przybliżenia mapy.
3. **Każde zgłoszenie to obszar, a obszary się nakłada.**
   - Obszary się pokrywają: prawdopodobnie jedno zdarzenie, a niepewność **maleje** (część wspólna, dokładniejsze zgłoszenia ważą więcej).
   - Dwa się pokrywają, trzecie nie: incydent z dwóch i trzecie oznaczone „możliwie to samo, niezgodna lokalizacja”.
   - Nic się nie pokrywa: trzy osobne incydenty z niską wiarygodnością.
4. **Czas zdarzenia, a nie czas dotarcia.** Sztab widzi oba: „zgłoszone 40 min temu, dotarło teraz”.
5. **Weryfikacja przez ludzi na miejscu.** Telefon w pobliżu szacowanego obszaru pyta „Czy widzisz zalanie przy szkole?” (wzorzec Waze).
6. **Etykieta jakości przy każdym incydencie:**
```
🌊 Zalanie – okolice SP 12        ❔ niepewne
   📍 lokalizacja przybliżona (±150 m, 3 zgłoszenia)
   👁 2 naocznie, 1 z drugiej ręki
   🕐 najstarsze 40 min temu, dotarło przez kuriera
```

## Propozycja wdrożenia
| Kiedy | Co | Koszt |
|---|---|---|
| **Teraz (B5, przed 16:00)** | Pola w formacie zdarzenia według CoT/CAP. W DEMO wypełniane domyślnie (`src: 'gps'`, `seen: 'direct'`, `reporter` = `loc`). | ~0 h |
| **Rezerwa MVP (razem z UC-07)** | Wzorzec Waze: „Nadal jest?” i wygasanie incydentów bez potwierdzeń. | ~1 h |
| **Rezerwa MVP** | Pokazywanie zgłoszenia z jego prawdziwą dokładnością: pinezka, kwadrat albo dzielnica (wzór DYFI). | ~1 h |
| **Rezerwa MVP** ~~(jeśli jest kafelek „Ranni”)~~ (po B6 ✅ kafelka nie ma; dotyczy liczby rannych z pełnej ankiety UC-49) | Przedział „co najmniej / najwyżej” i „możliwe duplikaty” dla rannych. | ~1–1,5 h |
| **P1 / slajd** | Dwie osobne oceny według kodu Admiralicji, Plus Codes w UC-11, eksport do CAP, nakładanie obszarów. | — |

Proponowane pola (do `core/events.ts`):
```ts
loc:      { lat, lon, r, src: 'gps' | 'pin' | 'landmark' | 'here' | 'unknown' }  // gdzie jest zdarzenie; r = promień 95% (jak `ce` w CoT)
reporter: { lat, lon, r }                     // gdzie był zgłaszający (z GPS)
seen:     'direct' | 'passing' | 'hearsay'    // skąd wie; mapowane na CAP certainty
stale?:   number                              // kiedy informacja się przeterminowuje (jak `stale` w CoT)
```

> **Stan po B5 i B22:** tych pól nie przyjęto. [MODEL_DANYCH.md](MODEL_DANYCH.md) zapisuje pozycję jako `pos: {lat, lon, acc, fixTs}` (pkt 2), promień liczy przy wyświetlaniu (A6), a `stale` stał się lokalnym TTL skrzynki nadawczej według typu (pkt 5), nie polem zdarzenia. Dodanie `src` albo `seen` wymaga wersji `v: 2` koperty i zgody osoby od modelu danych (zob. HISTORIE_RANNY.md, R-11).

## Zdanie na scenę
„Nie wymyślaliśmy obsługi niepewnych danych od zera. Pozycję zapisujemy jak wojskowy standard CoT, potwierdzenia działają jak w Waze, a niedokładne zgłoszenia pokazujemy jak USGS przy trzęsieniach ziemi. Tam, gdzie chodzi o ludzi, system nie zgaduje: pokazuje przedział, a decyduje człowiek.”

## Źródła
- [Waze: Report road hazards](https://support.google.com/waze/answer/13739290)
- [Waze forum: jak długo zgłoszenia zostają na mapie](https://www.waze.com/discuss/t/newbie-how-long-do-reported-hazards-remain-on-map/64592)
- [Patent: duplicate incident detection using dynamic similarity threshold](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12455808)
- [Patent: duplicate call handling at a public-safety answering point](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10742809)
- [FreeTAKServer: CoT messages](https://www.mintlify.com/FreeTAKTeam/FreeTakServer/concepts/cot-messages)
- [MITRE: Developer's Guide to Cursor on Target](https://apps.dtic.mil/sti/pdfs/ADA637348.pdf)
- [OASIS: CAP elements](https://docs.oasis-open.org/emergency-adopt/cap-elements/v1.0/cap-elements-v1.0.pdf)
- [Google Public Alerts: CAP certainty](https://developers.google.com/public-alerts/guides/cap-requirements/enumerations/certainty)
- [NWS: CAP Messages](https://www.weather.gov/media/notification/ref/CAP_Messages.pdf)
- [Admiralty code (Wikipedia)](https://en.wikipedia.org/wiki/Admiralty_code)
- [Intelligence source and information reliability (Wikipedia)](https://en.wikipedia.org/wiki/Intelligence_source_and_information_reliability)
- [USGS DYFI: background](https://earthquake.usgs.gov/data/dyfi/background.php)
- [USGS DYFI: FAQ](https://earthquake.usgs.gov/data/products/dyfi/faq.php)
- [Frontiers: 20 lat DYFI](https://www.frontiersin.org/articles/10.3389/feart.2020.00120)
- [gov.pl: Advanced Mobile Location w Polsce](https://www.gov.pl/web/cyfryzacja/advance-mobile-location-w-polsce--usluga-ratujaca-zycie)
- [EENA: AML specifications](https://eena.org/document/aml-specifications-requirements)
- [heise: Emergency Call Day 112](https://heise.de/-11172941)
- [Google: Plus Codes](https://maps.google.com/pluscodes/)
- [Google Blog: Plus Codes](https://blog.google/products/maps/an-address-for-everywhere-plus-codes/)
- [what3words: emergency services](https://www.what3words.com/industries/emergency-services)
- [what3words (Wikipedia)](https://Www.Wikipedia.org/wiki/What3Words)
