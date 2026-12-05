# Decyzje na spotkanie (5.12, 13:00)

> Zebrane z [USE_CASES.md](USE_CASES.md), [USER_STORIES.md](USER_STORIES.md), [PROPOZYCJE.md](PROPOZYCJE.md), [README](../README.md) i [RESEARCH.md](RESEARCH.md). Część A to decyzje już zapisane w dokumentach, do szybkiego potwierdzenia. Część B to sprawy do rozstrzygnięcia na spotkaniu. Przy każdej jest rekomendacja i pole „Decyzja” do wpisania.

## Agenda (~30 min)
1. **Sprawy organizacyjne** (2 min): nazwa drużyny i mail z linkiem do repo **do 14:00**.
2. **Część A: potwierdzenie** (5 min): bez dyskusji, chyba że ktoś zgłasza sprzeciw.
3. **Część B: decyzje blokujące start pracy** (15 min): B1–B6.
4. **Część B: decyzje, które mogą poczekać** (5 min): B7–B12. Jeśli nie zdążymy, decyduje właściciel z kolumny „Kto”.
5. **Część C: uwagi do podjętych decyzji** (5 min): C1–C8, każda z propozycją zmiany.
6. **Podsumowanie** (3 min): kto co robi do punktu kontrolnego 16:00.

---

## 0. Organizacja
- [ ] **Nazwa drużyny:** ______________________
- [ ] **Mail z linkiem do repo** na adres z treści zadania, tytuł `[BHL][SW][Nazwa drużyny]`, **do 14:00**. Wysyła: ______
- [ ] Repo publiczne? (jury musi mieć dostęp do kodu w preeliminacjach 12:00–13:00 w niedzielę)

---

## A. Decyzje już podjęte (do potwierdzenia)

| # | Obszar | Decyzja | Źródło |
|---|---|---|---|
| A1 | Model danych | Dziennik podpisanych, niezmiennych zdarzeń. Scalanie to suma zbiorów (G-Set). Zapasy jako zmiany +/− (PN-Counter), status punktu jako „wygrywa najnowszy” z remisem `(ts, author)` (LWW-Register). **Bez Automerge.** | USE_CASES, założenie 1; PROPOZYCJE pkt 3 |
| A2 | ID zdarzenia | Hash treści zdarzenia, więc to samo zdarzenie z dwóch kanałów się nie dubluje. | USER_STORIES T-01 |
| A3 | Magazyn i podpisy | IndexedDB przez Dexie; Ed25519 przez `@noble/ed25519` (działa bez secure context). | USE_CASES, założenie 1 |
| A4 | Platforma demo | Android + Chrome. iOS tylko na slajd. | USE_CASES, założenie 2 |
| A5 | HTTPS | `mkcert` na laptopie, certyfikat CA na telefonach demo. Awaryjnie flaga Chrome `unsafely-treat-insecure-origin-as-secure`. Test w pierwszych 3 h. | USE_CASES, założenie 3 |
| A6 | GPS i niepewna pozycja | Czekamy najwyżej 3 s, potem ostatnia znana pozycja albo `noLocation`. Pozycja to okrąg: `r = dokładność GPS + wiek × 1,4 m/s`; starsza niż 30 min to „ostatnio widziany”. Uzupełnienia: `LOCATION_UPDATE` (nowy fix), `LOCATION_CONFIRM` („Czy jesteś w tym miejscu?” przy pozycji starszej niż 2 min), `PROXIMITY_FIX` (z przekazania QR: 5 m; z połączenia ze schronem: 50 m). | USE_CASES, założenie 4; US-03, US-07, US-10 |
| A7 | Protokół sync | Telefon wysyła listę znanych `id`, węzeł odsyła brakujące i prosi o swoje. Próba co 10 s i po zdarzeniu `online`. | UC-17, US-07 |
| A8 | QR | CBOR + deflate, klatki ≤ 400 B z nagłówkiem `(ID paczki, nr, K, hash)`, 5 fps, korekcja M, Wake Lock. Skan: `BarcodeDetector`, zapas `jsQR` w Web Workerze. **Luby Transform w P1.** | UC-18, US-09, US-10 |
| A9 | Kolejka priorytetów | SOS → medyczne → zasoby → reszta, w kategorii starsze najpierw. | UC-21 |
| A10 | Deduplikacja | Ta sama kategoria, ≤ 200 m od pierwszego zgłoszenia, ≤ 30 min od ostatniego, liczone z najlepszej znanej pozycji. Zgłoszenie z promieniem niepewności > 200 m nie jest łączone automatycznie („pozycja niepewna”). Wynik niezależny od kolejności napływu. | UC-26, US-15 |
| A11 | Prognoza przetrwania | Woda 3 l/os./dobę, żywność 1 racja/os./dobę, paliwo 2 l/h niezależnie od liczby osób. Prognoza = minimum. Czerwony < 12 h, żółty < 24 h. | UC-33, US-18 |
| A12 | SOS | Przytrzymanie 2 s, potem 5 s na „Cofnij”. | UC-05 |
| A13 | Role | W MVP przełącznik w ustawieniach. Tokeny ról w P1. | UC-03 |
| A14 | Mapa | Leaflet + kafelki jednej dzielnicy (zoom 12–17) w aplikacji. Bez masowego pobierania z serwerów OSM. | UC-12 |
| A15 | Dane startowe | `seed.json` z 8–10 punktami, wczytywany jako zdarzenia podpisane kluczem „seed”. | T-03 |
| A16 | Zakres | W planie: DEMO (12 UC) + UC-01 i UC-25. Reszta MVP to rezerwa robiona dopiero, gdy o 04:00 działa cały scenariusz demo. Demo kończy się na kroku 5. SMS, reputacja, zdjęcia, LoRa poza zakresem. | USE_CASES |
| A17 | Harmonogram | Punkty kontrolne 16:00 / 20:00 (szkic prezentacji) / 22:00 / 04:00 / 09:00 (zamrożenie kodu) / 11:45 (prezentacja). | USE_CASES |
| A18 | Kolejność rezerwy i cięcia | Rezerwa MVP: UC-07 → UC-49/50 → UC-10/51 → UC-38/44/45/15. Cięcie DEMO, gdy o 22:00 jesteśmy w tyle: US-06 → US-20 → US-14 → uproszczenie US-03. | USE_CASES |
| A19 | Podział pracy | **3 osoby.** Os. 1: dane i węzeł (model zdarzeń, podpisy, HTTPS, sync, kolejka, scalanie), prowadzi integrację; Os. 2: telefon mieszkańca (SOS, zgłoszenia, pozycja, mapa, QR); Os. 3: sztab i schron (dane startowe, deduplikacja, wiarygodność, zapasy, prognoza, dashboard, praca offline PWA). Prezentację robimy wspólnie. | USE_CASES |

- [ ] **Część A zatwierdzona** (wyjątki: ______________________)

---

## B. Do rozstrzygnięcia

### Blokujące start pracy

#### B1. Próg „zweryfikowane” w ocenie wiarygodności
UC-27 i US-16 mówią **≥ 2**, a lista „Hot” w PROPOZYCJACH mówi **≥ 3** (z „niepewne” = 1–2,5).
- **Opcja 1:** ≥ 2 (dwa niezależne zgłoszenia wystarczą; tak działa krok 2 demo z telefonami A i B).
- **Opcja 2:** ≥ 3 (ostrożniej, ale w demo z dwoma telefonami incydent nie zzielenieje bez potwierdzenia z trzeciego).
- **Rekomendacja:** ≥ 2. Scenariusz demo opiera się na dwóch zgłoszeniach. Poprawić PROPOZYCJE.
- **Kto:** Os. 3 · **Decyzja:** ✅ **≥ 2** (zweryfikowane), 0 < wynik < 2 (niepewne), ≤ 0 (fałszywy alarm). Wpisane do PROPOZYCJE.md.

#### B2. Liczba dotknięć przy zgłoszeniu zagrożenia
US-04: „Zgłaszam” → kategoria → ekran potwierdzenia „Zgłoś” (**3 dotknięcia**). UC-06 i README liczą to jako 2 dotknięcia (kategoria + potwierdzenie), pomijając przycisk „Zgłaszam”. PROPOZYCJE: dotknięcie kafelka od razu zapisuje, z 5 s na „Cofnij” (**2 dotknięcia** razem z „Zgłaszam”).
- **Rekomendacja:** 2 dotknięcia + „Cofnij” przez 5 s, tak samo jak SOS. Spójne z kryterium „minimalna liczba kliknięć”. Zaktualizować US-04.
- **Kto:** Os. 2 · **Decyzja:** ✅ **2 dotknięcia** („Zgłaszam” + kafelek), bez ekranu potwierdzenia, „Cofnij” przez 5 s. Wpisane do UC-06, US-04 i README.

#### B3. Lista kategorii zagrożeń
UC-06 i US-04: pożar, zalanie, zawalenie, gaz, blokada drogi (**5**). PROPOZYCJE dodają 🚗 wypadek (**6**, siatka 2×3).

**Wypadek nakłada się na inne kategorie.** Dla sztabu liczy się skutek, a nie przyczyna: wypadek, który zamyka drogę, to „blokada drogi”, a wypadek z rannymi to sprawa medyczna (SOS albo ankieta). Osobny „wypadek” rozbija jedno zdarzenie na dwie kategorie, więc deduplikacja (łączy tylko tę samą kategorię) zrobi z niego dwa incydenty.

**„Gaz” jest niejasny.** Chodzi o wyciek gazu: zapach gazu, uszkodzona instalacja lub butla, typowe po zawaleniu, wybuchu albo powodzi. Wymaga ewakuacji i odcięcia dopływu, a nie tylko ominięcia miejsca. Nazwa na kafelku: „Wyciek gazu”.
- **Opcja 1:** 5 kategorii, „Gaz” → „Wyciek gazu”.
- **Opcja 2:** 6 kategorii, szósta to 🩹 **„Ranni”** zamiast „Wypadek”. Daje siatkę 2×3 i od razu rozwiązuje B6: zgłoszenie „Ranni” to kategoria „medyczne” w kolejce priorytetów, dostępna już w DEMO.
- **Rekomendacja:** opcja 2. Pasuje też do kroku 2 demo („zalana ulica, ranny”).
- **Kto:** Os. 2 · **Decyzja:** ______

#### B4. „Cofnij” a synchronizacja na żywo
US-02 usuwa zdarzenie z bazy, ale węzeł rozsyła zdarzenia w < 2 s (US-08). Zdarzenie może wyjść, zanim minie 5 s, a w G-Secie nie da się go potem usunąć.
- **Opcja 1:** zdarzenie trafia do kolejki sync dopiero po 5 s.
- **Opcja 2:** „Cofnij” po wysłaniu tworzy zdarzenie anulujące (jak zamknięcie).
- **Rekomendacja:** opcja 1 dla demo (prostsze), opcja 2 opisać jako zachowanie po upływie 5 s.
- **Kto:** Os. 1 + Os. 2 · **Decyzja:** ✅ **opcja 1:** nowe zdarzenie trafia do kolejki sync dopiero po 5 s. Po tym czasie zostaje tylko zamknięcie (`CLOSE`). Wpisane do UC-05, US-02.

#### B5. Format zdarzenia i hash
Do ustalenia przed 16:00, bo wszyscy z niego korzystają: kanoniczna serializacja przed hashowaniem (np. CBOR z posortowanymi kluczami albo JSON z posortowanymi kluczami) i funkcja hasha (np. SHA-256 z `@noble/hashes`).
- **Rekomendacja:** JSON z posortowanymi kluczami + SHA-256 (łatwo debugować); CBOR tylko w paczce QR.
- **Kto:** Os. 1 · **Decyzja:** ✅ **JSON z posortowanymi kluczami + SHA-256**, CBOR tylko w QR. Wpisane do T-01 razem z listą typów:

| Poziom | Typy zdarzeń |
|---|---|
| **DEMO** | `POINT` (punkt z danych startowych), `SOS`, `HAZARD {category}`, `LOCATION_UPDATE`, `LOCATION_CONFIRM`, `PROXIMITY_FIX`, `STOCK_DELTA` (zapasy i liczba osób), `POINT_STATUS` |
| **MVP** | `CONFIRM`, `DENY`, `SURVEY`, `CLOSE`, `TEAM`, `ASSIGN`, `TASK_STATUS` (przyjęte / w drodze / zamknięte) |

Poziom baterii to pole w `SOS` i `HAZARD`. Jeśli przyjmiemy C8, `LOCATION_CONFIRM` i `PROXIMITY_FIX` przechodzą do MVP.

#### B6. Zdarzenie „medyczne” w kolejce priorytetów
UC-21 ma kategorię „medyczne”, ale w DEMO nie ma takiego typu. „Ranny” pochodzi z ankiety SOS (UC-49, MVP).
- **Opcja 1:** „medyczne” = `SURVEY` z odpowiedzią „są ranni” (działa dopiero z MVP).
- **Opcja 2:** w demo pomijamy poziom „medyczne”: SOS → zasoby → reszta.
- **Opcja 3:** kafelek „Ranni” z B3 (opcja 2): „medyczne” = `HAZARD {category: injured}` już w DEMO, a od MVP także `SURVEY` z odpowiedzią „są ranni”.
- **Rekomendacja:** opcja 3, jeśli przyjmiemy kafelek „Ranni” w B3. W przeciwnym razie opcja 1, a do czasu ankiety kolejka po prostu nie ma takich zdarzeń.
- **Kto:** Os. 1 · **Decyzja:** ______

### Mogą poczekać

#### B7. Lista „Hot” (incydenty i punkty posortowane, z ikonami i powodem)
Nie ma jej w żadnym UC ani w budżecie godzin, a dobrze pokazuje jury deduplikację, wiarygodność i licznik przetrwania.
- **Rekomendacja:** wersja minimalna jako część US-19 (panel boczny sztabu już jest posortowany): dodać ikonę i jednozdaniowy powód. „Rośnie: +N w 10 min” i lista na telefonie mieszkańca: P1.
- **Kto:** Os. 3 · **Decyzja:** ______

#### B8. Gdzie liczona jest deduplikacja i wiarygodność
USE_CASES: liczy sztab. Lista Hot i znaczki na mapie mieszkańca wymagają liczenia też na telefonie.
- **Rekomendacja:** jeden moduł w kodzie wspólnym (jak T-01), uruchamiany i w PWA, i na dashboardzie. Algorytm jest deterministyczny, więc wynik będzie ten sam.
- **Kto:** Os. 3 · **Decyzja:** ______

#### B9. Rozmiar przycisków na ekranie głównym
US-01: SOS ≥ 1/3 ekranu. PROPOZYCJE: każdy z 3 przycisków ≥ 25% wysokości.
- **Rekomendacja:** SOS ≥ 1/3, pozostałe dwa ≥ 25%. Oba warunki da się spełnić naraz.
- **Kto:** Os. 2 · **Decyzja:** ______

#### B10. Zegary urządzeń a „wygrywa najnowszy”
Status punktu rozstrzyga `ts` z telefonu, a zegary offline mogą się rozjeżdżać.
- **Rekomendacja:** w demo akceptujemy ryzyko (telefony ustawione ręcznie). Na slajd: zegar Lamporta jako plan rozwoju.
- **Kto:** Os. 1 · **Decyzja:** ______

#### B11. Zapas leków w prognozie
PROPOZYCJE pokazują „Leki na 3 dni”, ale UC-33 nie ma modelu zużycia leków.
- **Rekomendacja:** w demo bez leków w prognozie (woda, żywność, paliwo). Leki tylko jako stan na liście punktu.
- **Kto:** Os. 3 · **Decyzja:** ______

#### B12. Drobne decyzje techniczne
| Kwestia | Opcje | Rekomendacja | Kto | Decyzja |
|---|---|---|---|---|
| Zapis na węźle | SQLite / JSONL | JSONL (zero zależności natywnych) | Os. 1 | |
| Sync: lista `id` czy hash per autor | lista / hash | lista `id` (przy setkach zdarzeń wystarczy) | Os. 1 | |
| Dashboard | osobna aplikacja / widok w PWA | widok w tej samej PWA, serwowany przez węzeł | Os. 3 | |
| Kafelki mapy | skąd i która dzielnica | dzielnica: ______; kafelki wygenerowane z ekstraktu OSM albo z PMTiles | Os. 2 | |
| `docs/DEMO_SETUP.md` | — | piszemy przy T-02 | Os. 1 | |
| Wideo zapasowe z QR | tak / nie | tak, nagrać po punkcie 04:00 | Os. 2 | |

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
- **Propozycja:** B8 (ten sam moduł deduplikacji i wiarygodności na telefonie) przenieść do decyzji blokujących. Wtedy telefon B od razu pokazuje „to zgłoszenie już istnieje, potwierdziłeś je”.
- **Decyzja:** ______

#### C6. Drobne poprawki
| Kwestia | Propozycja | Decyzja |
|---|---|---|
| ID zdarzenia w paczce QR | Nie wysyłać `id`, odbiorca przelicza je z treści: ~32 B mniej na zdarzenie (~18% mniej klatek). | |
| Remis w deduplikacji | Przy identycznym `ts` rozstrzygać po `id`, inaczej wynik może zależeć od kolejności napływu. | |
| Rozmiar mapy | Zmierzyć wagę kafelków dzielnicy w zoomie 12–17 (cała paczka idzie przez hotspot przy instalacji). Jeśli to dziesiątki MB, zejść do 13–16. | |
| Oszczędzanie energii (kryterium 20%) | Ciemny motyw i brak animacji wziąć do DEMO (~0,5 h), resztę UC-46 zostawić w P1. | |

#### C7. Połączenie telefonu z laptopem: ryzyka do sprawdzenia w teście o 13:30
| Ryzyko | Co zrobić |
|---|---|
| Android przy Wi-Fi bez internetu wysyła ruch przez dane komórkowe albo rozłącza się z siecią | Na telefonach demo: tryb samolotowy + ręcznie włączone Wi-Fi. Na pytanie „sieć nie ma internetu, pozostać połączonym?” odpowiedzieć „tak” i zaznaczyć „nie pytaj ponownie”. |
| Hotspot Windows nie włącza się, gdy laptop nie ma internetu | Zapas: osobny router Wi-Fi bez WAN albo hotspot jednego z telefonów z wyłączonymi danymi, do którego podłącza się też laptop. Nie używać Wi-Fi organizatora (izolacja klientów, blokowane porty). |
| Zapora Windows blokuje port serwera Node | Dodać regułę przychodzącą dla portu węzła (profil sieci prywatnej) i sprawdzić z telefonu. |
| Zmienny adres IP laptopa (certyfikat i flaga są na konkretny adres) | Hotspot Windows ma stały adres `192.168.137.1`; przy innym routerze ustawić stały IP. |
| Strona i WebSocket z różnych originów (CORS, mixed content) | Ten sam serwer i port serwuje PWA i `wss://`. |
| `@noble/ed25519` w wersji async używa `crypto.subtle`, którego nie ma poza secure context | Ustawić `ed.etc.sha512Sync` z `@noble/hashes/sha512` i używać metod synchronicznych. |
| Dane nie są szyfrowane, tylko podpisywane: paczkę QR może odczytać każdy, kto ją sfilmuje | Na demo akceptujemy. Na slajd: dane kryzysowe są współdzielone z założenia; pola prywatne (profil ICE, UC-04) w przyszłości szyfrowane kluczem publicznym sztabu. |

- **Decyzja:** kto robi test połączenia o 13:30: ______

#### C8. Niepewna pozycja (dodana w commicie `e7c5202`)
Pomysł jest dobry: okrąg zamiast pinezki uczciwie pokazuje, czego nie wiemy, i dobrze wygląda na mapie sztabu. Trzy rzeczy do ustalenia:
1. **`PROXIMITY_FIX` mówi o pozycji nadawcy paczki, a nie autora SOS.** Kurier C przekazujący SOS telefonu A przez QR albo hotspot daje pozycję C. Fix wolno stosować tylko do zdarzeń, których autorem jest nadawca, i tylko z wiekiem liczonym od chwili przekazania.
2. **Ponowne klastrowanie zmienia skład incydentów.** Gdy przyjdzie dokładniejsza pozycja, incydent może się podzielić albo połączyć, a `ASSIGN` z przydziałem ekipy wskazuje na incydent. Propozycja: ID incydentu = `id` najwcześniejszego zgłoszenia w klastrze, a `ASSIGN` odwołuje się do zgłoszenia, nie do incydentu.
3. **Budżet.** Na demo pozycje pochodzą z danych startowych, więc większość tej funkcji nie będzie widoczna, a kosztuje 1,5 h przy budżecie na styk. Propozycja: w DEMO tylko wzór na promień i okrąg na mapie sztabu. Pytanie „Czy jesteś w tym miejscu?” i `PROXIMITY_FIX` przenieść do MVP. Jeśli chcemy to pokazać, dodać do danych startowych jedno zgłoszenie ze starą pozycją.
- **Decyzja:** ______

---

## Po spotkaniu
- [ ] Wpisać decyzje do USE_CASES.md, USER_STORIES.md i PROPOZYCJE.md.
- [ ] Kolejny punkt kontrolny: **16:00** (HTTPS + `wss://` na telefonie, format zdarzenia ustalony).
