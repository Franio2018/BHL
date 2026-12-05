# Decyzje projektowe (DEMO i MVP)

> Jedna lista decyzji i otwartych pytań. Zebrana z [USE_CASES.md](USE_CASES.md), [USER_STORIES.md](USER_STORIES.md), [PROPOZYCJE.md](PROPOZYCJE.md), [README](../README.md) i [RESEARCH.md](RESEARCH.md). Scala dawny plik `OTWARTE_PYTANIA.md`: numer pytania stamtąd jest podany w nawiasie, np. *(Q5)*.
>
> - **A:** decyzje zapisane w dokumentach.
> - **B:** sprawy do rozstrzygnięcia. ✅ oznacza decyzję już podjętą i wpisaną do dokumentów.
> - **C:** uwagi do decyzji z części A, każda z propozycją zmiany.
>
> Po podjęciu decyzji wpisujemy ją tutaj i przenosimy do USE_CASES.md / USER_STORIES.md.

---

## 0. Organizacja
- [ ] **Nazwa drużyny:** ______________________
- [ ] **Mail z linkiem do repo** na adres z treści zadania, tytuł `[BHL][SW][Nazwa drużyny]`, **do 14:00**. Wysyła: ______
- [ ] Repo publiczne? (jury musi mieć dostęp do kodu w preeliminacjach 12:00–13:00 w niedzielę)
- [ ] **Ile mamy telefonów z Androidem?** Demo potrzebuje 3 telefonów i laptopa, a jeśli hotspot wystawia telefon (B13), to 4 urządzeń.
- [ ] **Kto przenosi decyzje do USE_CASES.md i USER_STORIES.md:** ______

---

## A. Decyzje podjęte

| # | Obszar | Decyzja | Źródło |
|---|---|---|---|
| A1 | Model danych | Dziennik podpisanych, niezmiennych zdarzeń. Scalanie to suma zbiorów (G-Set). Zapasy jako zmiany +/− (PN-Counter), status punktu jako „wygrywa najnowszy” z remisem `(ts, author)` (LWW-Register). **Bez Automerge.** | USE_CASES, założenie 1; PROPOZYCJE pkt 3 |
| A2 | ID zdarzenia | Hash treści zdarzenia, więc to samo zdarzenie z dwóch kanałów się nie dubluje. | USER_STORIES T-01 |
| A3 | Magazyn i podpisy | IndexedDB przez Dexie; Ed25519 przez `@noble/ed25519` (działa bez secure context). | USE_CASES, założenie 1 |
| A4 | Platforma demo | Android + Chrome. iOS tylko na slajd. | USE_CASES, założenie 2 |
| A5 | HTTPS | `mkcert` na laptopie, certyfikat CA na telefonach demo. Awaryjnie flaga Chrome `unsafely-treat-insecure-origin-as-secure`. Test w pierwszych 3 h. | USE_CASES, założenie 3 |
| A6 | GPS i niepewna pozycja | Czekamy najwyżej 3 s, potem ostatnia znana pozycja albo `noLocation`. Pozycja to okrąg: `r = dokładność GPS + wiek × 1,4 m/s`; starsza niż 15 min to „ostatnio widziany”. Uzupełnienia: `LOCATION_UPDATE` (nowy fix), `LOCATION_CONFIRM` („Czy jesteś w tym miejscu?” przy pozycji starszej niż 2 min), `PROXIMITY_FIX` (z przekazania QR: 5 m; z połączenia ze schronem: 50 m). | USE_CASES, założenie 4; US-03, US-07, US-10 |
| A7 | Protokół sync | Telefon wysyła listę znanych `id`, węzeł odsyła brakujące i prosi o swoje. Próba co 10 s i po zdarzeniu `online`. | UC-17, US-07 |
| A8 | QR | CBOR + deflate, klatki ≤ 400 B z nagłówkiem `(ID paczki, nr, K, hash)`, 5 fps, korekcja M, Wake Lock. Skan: `BarcodeDetector`, zapas `jsQR` w Web Workerze. **Luby Transform w P1.** | UC-18, US-09, US-10 |
| A9 | Kolejka priorytetów | SOS → medyczne → zasoby → reszta, w kategorii starsze najpierw. | UC-21 |
| A10 | Deduplikacja | Ta sama kategoria, ≤ 200 m od pierwszego zgłoszenia, ≤ 30 min od ostatniego, liczone z najlepszej znanej pozycji. Zgłoszenie z promieniem niepewności > 200 m nie jest łączone automatycznie („pozycja niepewna”). Wynik niezależny od kolejności napływu. | UC-26, US-15 |
| A11 | Prognoza przetrwania | Woda 3 l/os./dobę, żywność 1 racja/os./dobę, paliwo 2 l/h niezależnie od liczby osób. Prognoza = minimum. Czerwony < 12 h, żółty < 24 h. | UC-33, US-18 |
| A12 | SOS | Przytrzymanie 2 s, potem 5 s na „Cofnij”. | UC-05 |
| A13 | Role | W MVP przełącznik w ustawieniach. Tokeny ról w P1. | UC-03 |
| A14 | Mapa | Leaflet + kafelki jednej dzielnicy (zoom 12–17) w aplikacji. Bez masowego pobierania z serwerów OSM. Źródło kafelków: B12. | UC-12 |
| A15 | Dane startowe | `seed.json` z 8–10 punktami, wczytywany jako zdarzenia podpisane kluczem „seed”. | T-03 |
| A16 | Zakres | W planie: DEMO (12 UC) + UC-01 i UC-25. Reszta MVP to rezerwa robiona dopiero, gdy o 04:00 działa cały scenariusz demo. Demo kończy się na kroku 5. SMS, reputacja, zdjęcia, LoRa poza zakresem. | USE_CASES |
| A17 | Harmonogram | Punkty kontrolne 16:00 / 20:00 (szkic prezentacji) / 22:00 / 04:00 / 09:00 (zamrożenie kodu) / 11:45 (prezentacja). | USE_CASES |
| A18 | Kolejność rezerwy i cięcia | Rezerwa MVP: UC-07 → UC-49/50 → UC-10/51 → UC-38/44/45/15. Cięcie DEMO, gdy o 22:00 jesteśmy w tyle: US-06 → US-20 → US-14 → uproszczenie US-03. | USE_CASES |
| A19 | Podział pracy | **3 osoby.** Os. 1: dane i węzeł (model zdarzeń, podpisy, HTTPS, sync, kolejka, scalanie), prowadzi integrację; Os. 2: telefon mieszkańca (SOS, zgłoszenia, pozycja, mapa, QR); Os. 3: sztab i schron (dane startowe, deduplikacja, wiarygodność, zapasy, prognoza, dashboard, praca offline PWA). Prezentację robimy wspólnie. | USE_CASES |

---

## B. Do rozstrzygnięcia

### 🔴 Przed 16:00 (blokują fundament)

#### B1. Próg „zweryfikowane” w ocenie wiarygodności *(Q6)*
UC-27 i US-16 mówiły **≥ 2**, a lista „Hot” w PROPOZYCJACH **≥ 3** (z „niepewne” = 1–2,5). Przy progu ≥ 3 dwa zgłoszenia w kroku 2 demo nie dadzą zielonego incydentu.
- **Kto:** Os. 3 · **Decyzja:** ✅ **≥ 2** (zweryfikowane), 0 < wynik < 2 (niepewne), ≤ 0 (fałszywy alarm). Wpisane do PROPOZYCJE.md.

#### B2. Zgłoszenie zagrożenia: z ekranem potwierdzenia czy bez *(Q7)*
US-04 miała ekran potwierdzenia z przyciskiem „Zgłoś” (3 dotknięcia). PROPOZYCJE: zapis od razu po dotknięciu kafelka i 5 s na cofnięcie.
- **Kto:** Os. 2 · **Decyzja:** ✅ **2 dotknięcia** („Zgłaszam” + kafelek), bez ekranu potwierdzenia, „Cofnij” przez 5 s, jak przy SOS. Wpisane do UC-06, US-04 i README.

#### B3. Kategorie zagrożeń *(Q8)*
UC-06 i US-04: pożar, zalanie, zawalenie, gaz, blokada drogi (**5**). PROPOZYCJE dodają 🚗 wypadek (**6**, siatka 2×3).

**Wypadek nakłada się na inne kategorie.** Dla sztabu liczy się skutek, a nie przyczyna: wypadek, który zamyka drogę, to „blokada drogi”, a wypadek z rannymi to sprawa medyczna. Osobny „wypadek” rozbija jedno zdarzenie na dwie kategorie, a deduplikacja łączy tylko tę samą kategorię, więc powstaną dwa incydenty.

**„Gaz” jest niejasny.** Chodzi o wyciek gazu: zapach gazu, uszkodzona instalacja lub butla, typowe po zawaleniu, wybuchu albo powodzi. Wymaga ewakuacji i odcięcia dopływu, a nie tylko ominięcia miejsca. Nazwa na kafelku: „Wyciek gazu”.
- **Opcja 1:** 5 kategorii, „Gaz” → „Wyciek gazu”.
- **Opcja 2:** 6 kategorii, szósta to 🩹 **„Ranni”** zamiast „Wypadek”. Daje pełną siatkę 2×3 i rozwiązuje B6.
- **Rekomendacja:** opcja 2.
- **Kto:** Os. 2 · **Decyzja:** ______

#### B4. „Cofnij” kontra dziennik, z którego nic się nie usuwa *(Q5)*
US-02 usuwała zdarzenie z bazy, ale węzeł rozsyła zdarzenia w < 2 s (US-08), więc często byłoby już za późno.
- **Kto:** Os. 1 + Os. 2 · **Decyzja:** ✅ nowe zdarzenie trafia do kolejki sync (WebSocket i QR) **dopiero po 5 s**, więc „Cofnij” nigdy nie dotyczy zdarzenia, które wyszło z telefonu. Po 5 s zostaje tylko zamknięcie (`CLOSE`). Zdarzenie `CANCEL` z Q5 nie jest potrzebne. Wpisane do UC-05, US-02.

#### B5. Format zdarzenia, podpis i lista typów *(Q3, Q4)*
Zdarzenia płyną przez WebSocket (JSON) i przez QR (CBOR). Podpis musi dać się sprawdzić po każdej konwersji, a trzy osoby piszą do tych samych typów.
- **Kto:** Os. 1 · **Decyzja:** ✅ podpis i `id` liczone z `{type, author, ts, data}` jako **JSON z posortowanymi kluczami**; `id` = SHA-256; CBOR tylko w paczce QR. Wpisane do T-01 razem z listą typów:

| Poziom | Typy zdarzeń |
|---|---|
| **DEMO** | `POINT` (punkt z danych startowych), `SOS`, `HAZARD {category}`, `LOCATION_UPDATE`, `LOCATION_CONFIRM`, `PROXIMITY_FIX`, `STOCK_DELTA` (zapasy i liczba osób), `POINT_STATUS` |
| **MVP** | `CONFIRM`, `DENY`, `SURVEY`, `CLOSE`, `TEAM`, `ASSIGN`, `TASK_STATUS` (przyjęte / w drodze / zamknięte) |

Poziom baterii to pole w `SOS` i `HAZARD`. Jeśli przyjmiemy C8, `LOCATION_CONFIRM` i `PROXIMITY_FIX` przechodzą do MVP.

**Do potwierdzenia (z Q3 i Q4):**
- [ ] `author` to pełny klucz publiczny Ed25519 (32 B).
- [ ] Pole `ref` w zdarzeniach, które odnoszą się do innych (`LOCATION_*`, `PROXIMITY_FIX`, `CONFIRM`, `DENY`, `SURVEY`, `CLOSE`, `ASSIGN`, `TASK_STATUS`).
- [ ] Os. 1 spisuje typy i ich pola w `core/events.ts` do 16:00.

#### B6. „Ranny” w scenariuszu demo i poziom „medyczne” w kolejce *(Q9)*
W kroku 2 telefony zgłaszają „zalana ulica, ranny”, ale w DEMO nie ma jak zapisać, że ktoś jest ranny, a kolejka priorytetów nie ma czego uznać za „medyczne”. Ankieta (UC-49) jest w rezerwie MVP.
- **Opcja 1:** zmieniamy tekst scenariusza na samo „zalana ulica”, a poziom „medyczne” zaczyna działać z ankietą (`SURVEY` z odpowiedzią „są ranni”).
- **Opcja 2:** kafelek „Ranni” z B3: „medyczne” = `HAZARD {category: injured}` już w DEMO. Krok 2: telefon A zgłasza „Zalanie”, telefon B „Zalanie” i „Ranni”.
- **Opcja 3:** przycisk „są ranni” przy zgłoszeniu zagrożenia (~0,5 h).
- **Rekomendacja:** opcja 2, jeśli przyjmiemy kafelek „Ranni” w B3. W przeciwnym razie opcja 1.
- **Kto:** cały zespół · **Decyzja:** ______

#### B13. Sieć demo: kto wystawia hotspot i stały adres laptopa *(Q1, Q2)*
Windows zwykle nie włączy „Hotspotu mobilnego”, jeśli laptop sam nie ma żadnego połączenia. Certyfikat `mkcert` i flaga Chrome są wystawione na konkretny IP, a PWA jest zapisana w cache telefonu pod adresem, z którego została zainstalowana. Jeśli laptop dostanie inny IP, certyfikat przestaje pasować i aplikacja offline przepada.
- **Rekomendacja:** hotspot wystawia telefon z wyłączonymi danymi komórkowymi albo mały router. Laptop i telefony demo łączą się z nim jako klienci. Laptop ma stały IP w tej sieci i nigdy go nie zmieniamy. Sprawdzić w pierwszym teście z T-02. Pozostałe ryzyka połączenia: C7.
- **Kto:** Os. 1 · **Decyzja:** ______

### 🟡 Do 22:00 (doprecyzowanie logiki)

#### B7. Lista „Hot” w sztabie *(Q10)*
PROPOZYCJE proponują sortowanie po „gorącości” z oznaczeniem „Rośnie: +N w 10 min”. US-19 sortuje według priorytetu i wiarygodności. Lista dobrze pokazuje jury deduplikację, wiarygodność i licznik przetrwania, ale nie ma jej w budżecie.
- **Rekomendacja:** w panelu bocznym US-19 tylko ikony z jednozdaniowym powodem (✅ ❔ ⚠️ i „połączono 6 zgłoszeń w 1”). To mało pracy. „Rośnie” i lista na telefonie mieszkańca: później.
- **Kto:** Os. 3 · **Decyzja:** ______

#### B8. Gdzie liczymy incydenty *(Q13)*
Według US-19 robi to sztab. PROPOZYCJE chcą jednak ikon wiarygodności także na mapie mieszkańca, a UC-07 wymaga listy incydentów na telefonie. Zob. też C5.
- **Rekomendacja:** kod klastrowania i wiarygodności w `core/`, wspólny dla telefonu i sztabu. Algorytm jest deterministyczny, więc wynik będzie ten sam. Zmienia to podział plików między osobą 1 i osobą 3.
- **Kto:** Os. 1 + Os. 3 · **Decyzja:** ______

#### B9. Rozmiar przycisków na ekranie głównym
US-01: SOS ≥ 1/3 ekranu. PROPOZYCJE: każdy z 3 przycisków ≥ 25% wysokości.
- **Rekomendacja:** SOS ≥ 1/3, pozostałe dwa ≥ 25%. Oba warunki da się spełnić naraz.
- **Kto:** Os. 2 · **Decyzja:** ______

#### B10. Zegary urządzeń
Okno 30 min, wiek pozycji i „ostatni zapis wygrywa” zakładają poprawny czas na telefonie.
- **Rekomendacja:** w demo akceptujemy ryzyko: telefony mają czas zsynchronizowany z sieci przed włączeniem trybu samolotowego. Na slajd: zegar Lamporta jako plan rozwoju.
- **Kto:** Os. 1 · **Decyzja:** ______

#### B11. Prognoza dla leków i to, które punkty mają agregat *(Q16)*
US-18 nie ma normy zużycia leków, a PROPOZYCJE pokazują „Leki na 3 dni”. Nie wiadomo też, które punkty mają agregat i czy pracuje bez przerwy.
- **Rekomendacja:** leki wyłączyć z prognozy i pokazywać tylko ich stan. W `seed.json` dodać pole `generator: true` z założeniem pracy 24/7.
- **Kto:** Os. 3 · **Decyzja:** ______

#### B12. Drobne decyzje techniczne *(m.in. Q17)*
| Kwestia | Opcje | Rekomendacja | Kto | Decyzja |
|---|---|---|---|---|
| Kafelki mapy *(Q17)* | skąd i jaka biblioteka | wyciąg Protomaps (PMTiles) dla jednej dzielnicy i plugin `protomaps-leaflet`, jedna konfiguracja dla telefonu i dashboardu. Dzielnicę wybiera Os. 3 w T-03: ______ | Os. 2 + Os. 3 | |
| Zapis na węźle | SQLite / JSONL | JSONL (zero zależności natywnych) | Os. 1 | |
| Sync: lista `id` czy hash per autor | lista / hash | lista `id` (przy setkach zdarzeń wystarczy) | Os. 1 | |
| Dashboard | osobna aplikacja / widok w PWA | widok w tej samej PWA, serwowany przez węzeł | Os. 3 | |
| `docs/DEMO_SETUP.md` | — | piszemy przy T-02 | Os. 1 | |
| Wideo zapasowe z QR | tak / nie | tak, nagrać po punkcie 04:00 | Os. 2 | |

#### B14. Czy zgłoszenia SOS się łączą? *(Q11)*
Deduplikacja (US-15) łączy zgłoszenia tej samej kategorii, a SOS nie ma kategorii.
- **Rekomendacja:** SOS nigdy nie jest łączony, bo każda osoba to osobne wezwanie. Łączymy tylko zgłoszenia zagrożeń.
- **Kto:** Os. 3 · **Decyzja:** ______

#### B15. Stałe ID incydentu *(Q12)*
Klastrowanie przelicza się od nowa, gdy przyjdzie dokładniejsza pozycja, więc skład incydentu może się zmieniać. Potwierdzenia (UC-07) i przydział ekipy (UC-38) muszą się do czegoś trwale odwoływać.
- **Rekomendacja:** ID incydentu to `id` jego pierwszego zgłoszenia. Potwierdzenia i przydziały wskazują konkretne zgłoszenie (`ref`), a nie incydent.
- **Kto:** Os. 3 · **Decyzja:** ______

#### B16. Co nadaje QR *(Q14)*
Po synchronizacji z węzłem telefon ma u siebie wszystkie zdarzenia, nie tylko 20 z demo. Paczka QR może urosnąć do setek zdarzeń i K przestanie wynosić ~9.
- **Rekomendacja:** QR nadaje tylko zdarzenia, których węzeł jeszcze nie ma (flaga z B17), z limitem ~8 KB w kolejności z UC-21.
- **Kto:** Os. 2 · **Decyzja:** ______

#### B17. Co oznacza „czeka” w pasku stanu (UC-25) *(Q15)*
W dzienniku zdarzeń nie ma potwierdzeń dostarczenia.
- **Rekomendacja:** lokalnie oznaczamy zdarzenia, które węzeł już ma. „Czeka” to wszystkie pozostałe. Tej samej flagi używa QR w B16.
- **Kto:** Os. 1 · **Decyzja:** ______

### Decyzje świadomie odłożone
Nie blokują DEMO, ale jury może o nie zapytać:
- **Każdy może zmienić zapasy dowolnego punktu.** Podpis gwarantuje tylko, że nikt nie podmienił treści, a nie że autor miał prawo jej zmienić. Uprawnienia ról (UC-03, UC-55) są w P1. Na pytanie jury odpowiadamy: „tokeny ról w kolejnej wersji”.
- **Sztuczny tłum (atak Sybil).** Każdy może wygenerować wiele kluczy i potwierdzić własny fałszywy alarm (zob. C4).
- **Fałszywy `PROXIMITY_FIX`.** Odbiorca QR podpisuje pozycję innej osoby, więc ktoś mógłby podać nieprawdziwą. Akceptujemy to.
- **Pełny dziennik na każdym telefonie.** Telefony dostają wszystkie zgłoszenia, także cudze SOS, co jest problemem prywatności. Widok zanonimizowany (UC-52) jest w P1.

---

## C. Uwagi do podjętych decyzji

Ocena części A i planu. Każda uwaga ma propozycję zmiany do przyjęcia albo odrzucenia.

#### C1. Budżet godzin nie ma zapasu
Przy 3 osobach: 51 h potrzebne przy ~51 h dostępnych, bez rezerwy. Integracja dostała 5 h. Plan zakłada 17 h efektywnej pracy na osobę przez noc.
- **Częściowo przyjęte w `eda3514`:** MVP jest już rezerwą, a nie planem, i jest lista cięcia DEMO.
- **Do rozważenia:** osoba 2 ma 14 h samego DEMO, w tym QR (najbardziej ryzykowny element) i cały interfejs telefonu. Gdy osoba 1 skończy fundament (punkt 16:00), powinna przejąć od niej odbiór QR albo US-03. Zob. też C8.
- **Decyzja:** ______

#### C2. HTTPS: flaga Chrome jako baza, mkcert jako dodatek
Flaga `unsafely-treat-insecure-origin-as-secure` to ~10 min i działa na pewno. mkcert wymaga instalacji certyfikatu CA na każdym telefonie (wymagana blokada ekranu, ostrzeżenia, różnice między wersjami Androida) i kosztuje ~2 h.
- **Propozycja:** odwrócić kolejność z założenia 3: najpierw flaga na wszystkich telefonach demo, mkcert równolegle i tylko wtedy, gdy zadziała przed 16:00.
- **Decyzja:** ______

#### C3. Model wdrożenia „aplikacja z GitHub Pages + węzeł przez `wss://`” ma lukę
Strona z publicznego HTTPS nie dostanie zaufanego certyfikatu dla `192.168.x.x`, a Chrome coraz mocniej blokuje żądania ze stron publicznych do sieci prywatnych (Private Network Access). Jury może o to zapytać.
- **Propozycja:** na slajd: węzeł serwuje aplikację sam (ten sam origin dla strony i `wss://`). W realnym wdrożeniu węzeł ma domenę z certyfikatem wydanym przed kryzysem, np. `schron12.iskra.pl`, wskazującą w sieci lokalnej na węzeł. Poprawić PROPOZYCJE pkt 4.
- **Decyzja:** ______

#### C4. Podpisy nie chronią przed sztucznym tłumem (atak Sybil)
Podpis chroni przed *zmianą* cudzego zdarzenia, ale każdy może wygenerować 10 kluczy i potwierdzić własny fałszywy alarm. Wzór „+1 za każde unikalne urządzenie” jest na to bezbronny. README obiecuje, że „nie da się podrobić potwierdzeń”.
- **Propozycja:** w README i na scenie mówić: „podpisy gwarantują, że nikt nie zmieni cudzego zgłoszenia; przed sztucznym tłumem chronią bliskość, tokeny ról i reputacja (plan rozwoju)”.
- **Decyzja:** ______

#### C5. Najważniejszy moment demo jest odroczony
W kroku 2 mówimy „system łączy zgłoszenia”, ale widać to dopiero w kroku 4, bo deduplikację liczy sztab. Jury zapamiętuje to, co widzi.
- **Propozycja:** B8 (ten sam moduł deduplikacji i wiarygodności na telefonie) przenieść do decyzji przed 16:00. Wtedy telefon B od razu pokazuje „to zgłoszenie już istnieje, potwierdziłeś je”.
- **Decyzja:** ______

#### C6. Drobne poprawki
| Kwestia | Propozycja | Decyzja |
|---|---|---|
| ID zdarzenia w paczce QR | Nie wysyłać `id`, odbiorca przelicza je z treści: ~32 B mniej na zdarzenie (~18% mniej klatek). | |
| Remis w deduplikacji | Przy identycznym `ts` rozstrzygać po `id`, inaczej wynik może zależeć od kolejności napływu. | |
| Rozmiar mapy | Zmierzyć wagę kafelków dzielnicy (cała paczka idzie przez hotspot przy instalacji). Jeśli to dziesiątki MB, zmniejszyć zakres zoomu. | |
| Oszczędzanie energii (kryterium 20%) | Ciemny motyw i brak animacji wziąć do DEMO (~0,5 h), resztę UC-46 zostawić w P1. | |

#### C7. Połączenie telefonu z laptopem: ryzyka do sprawdzenia w pierwszym teście T-02
| Ryzyko | Co zrobić |
|---|---|
| Android przy Wi-Fi bez internetu wysyła ruch przez dane komórkowe albo rozłącza się z siecią | Na telefonach demo: tryb samolotowy + ręcznie włączone Wi-Fi. Na pytanie „sieć nie ma internetu, pozostać połączonym?” odpowiedzieć „tak” i zaznaczyć „nie pytaj ponownie”. |
| Hotspot Windows nie włącza się, gdy laptop nie ma internetu | Zob. B13. Nie używać Wi-Fi organizatora (izolacja klientów, blokowane porty). |
| Zapora Windows blokuje port serwera Node | Dodać regułę przychodzącą dla portu węzła (profil sieci prywatnej) i sprawdzić z telefonu. |
| Zmienny adres IP laptopa | Zob. B13. |
| Strona i WebSocket z różnych originów (CORS, mixed content) | Ten sam serwer i port serwuje PWA i `wss://`. |
| `@noble/ed25519` w wersji async używa `crypto.subtle`, którego nie ma poza secure context | Ustawić `ed.etc.sha512Sync` z `@noble/hashes/sha512` i używać metod synchronicznych. |
| Dane nie są szyfrowane, tylko podpisywane: paczkę QR może odczytać każdy, kto ją sfilmuje | Na demo akceptujemy. Na slajd: dane kryzysowe są współdzielone z założenia; pola prywatne (profil ICE, UC-04) w przyszłości szyfrowane kluczem publicznym sztabu. |

- **Decyzja:** kto robi test połączenia: ______

#### C8. Niepewna pozycja (dodana w commicie `e7c5202`)
Pomysł jest dobry: okrąg zamiast pinezki uczciwie pokazuje, czego nie wiemy, i dobrze wygląda na mapie sztabu. Trzy rzeczy do ustalenia:
1. **`PROXIMITY_FIX` mówi o pozycji nadawcy paczki, a nie autora SOS.** Kurier C przekazujący SOS telefonu A przez QR albo hotspot daje pozycję C. Fix wolno stosować tylko do zdarzeń, których autorem jest nadawca, i tylko z wiekiem liczonym od chwili przekazania.
2. **Ponowne klastrowanie zmienia skład incydentów.** Zob. B15.
3. **Budżet.** Na demo pozycje pochodzą z danych startowych, więc większość tej funkcji nie będzie widoczna, a kosztuje 1,5 h przy budżecie na styk. Propozycja: w DEMO tylko wzór na promień i okrąg na mapie sztabu. Pytanie „Czy jesteś w tym miejscu?” i `PROXIMITY_FIX` przenieść do MVP. Jeśli chcemy to pokazać, dodać do danych startowych jedno zgłoszenie ze starą pozycją. (USE_CASES ma już uproszczenie US-03 na liście cięcia DEMO.)
- **Decyzja:** ______

#### C9. Deduplikacja (A10) nie działa dla zgłoszeń ze schronu
A10 zakłada, że zgłoszenie powstaje tam, gdzie jest zagrożenie. Dla świadka na ulicy to prawda, ale w schronie, gdzie zbiera się najwięcej zgłoszeń, przestaje działać. Na demo to nie wpływa (pozycje są z danych startowych), ale jury może o to zapytać.
1. **Pozycja zgłoszenia to pozycja schronu, a nie zagrożenia.** Ludzie w schronie zgłaszają to, co widzieli po drodze, a telefon zapisuje pozycję schronu. Trzy różne pożary zgłoszone ze schronu leżą „w promieniu 200 m”, więc A10 robi z nich jeden incydent w złym miejscu. Reguła „niepewna pozycja się nie łączy” nie pomaga, bo pozycja jest dokładna, tylko dotyczy telefonu. `PROXIMITY_FIX` z hotspotu schronu (50 m) jeszcze to pogarsza.
2. **Zgłoszenia ze schronu nie są niezależne.** Dziesięć osób w schronie powtarza tę samą plotkę, więc wynik to +10 i „zweryfikowane”, choć źródło jest jedno. UC-27 zakłada, że różne urządzenia to różni świadkowie.
3. **Okno 30 min tnie trwałe zagrożenia.** Zalanie czy blokada drogi trwają godzinami, a zgłoszenia przychodzą falami, gdy kurier dotrze do schronu. Przerwa dłuższa niż 30 min tworzy nowy incydent dla tej samej ulicy.

| Problem | Propozycja | Kiedy | Decyzja |
|---|---|---|---|
| Pozycja schronu w zgłoszeniu | `PROXIMITY_FIX` stosować tylko do `SOS` (gdzie jest osoba), nigdy do `HAZARD` (gdzie jest zagrożenie). | DEMO, jedna linijka | |
| Zgłoszenie „z pamięci” | `HAZARD` bierze tylko świeży fix GPS (< 2 min). Bez niego zgłoszenie dostaje „miejsce nieznane” i nie jest łączone. Wskazanie miejsca na mapie (UC-11) zostaje w P1. | DEMO, ~0,5 h | |
| Plotka powtarzana w schronie | Zgłoszenia z urządzeń połączonych w chwili zgłoszenia z tym samym węzłem liczyć jako jedno źródło. | P1; na slajd jako znane ograniczenie | |
| Trwałe zagrożenia | Okno zależne od kategorii: pożar 30 min; zalanie, zawalenie, blokada drogi np. 6 h. | DEMO, stała w kodzie | |

- **Uwaga:** próg „ostatnio widziany” w A6 zmieniono tu na 15 min, ale USE_CASES (założenie 4) i US-03 nadal mają 30 min. Trzeba ujednolicić. Okno deduplikacji w A10 to osobny parametr i nadal wynosi 30 min.
- **Kto:** Os. 3 (deduplikacja) + Os. 2 (pozycja zgłoszenia) · **Decyzja:** ______

---

## Następne kroki
- [ ] Wpisać decyzje do USE_CASES.md, USER_STORIES.md i PROPOZYCJE.md.
- [ ] Punkt kontrolny **16:00**: HTTPS + `wss://` na telefonie, format zdarzenia ustalony (B5, `core/events.ts`), sieć demo ustalona (B13).
