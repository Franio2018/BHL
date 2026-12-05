# Przypadki użycia (UC): ISKRA, wersja 3

> Wersja po analizie wykonalności w 24h. Bazuje na v2 (WojakR) z poprawką UC-18 (Jakub Pietrala). Zmiany względem v2:
> - **Model danych:** zamiast Automerge mamy dziennik podpisanych zdarzeń (append-only). Scalanie to suma zbiorów, więc konfliktów nie ma z definicji (zob. „Założenia techniczne”).
> - **Nowa kolumna `h`:** szacowany czas pracy. Na końcu dokumentu jest budżet godzin i punkty kontrolne.
> - **Do P1 przeniesione:** UC-14, UC-39, UC-55 (komunikaty sztabu), bo nie mieszczą się w budżecie i nie występują w scenariuszu demo.
> - **UC-18:** w demo wystarcza pętla klatek. Kodowanie Luby Transform przeniesione do P1 (uzasadnienie przy UC-18).
> - **Poprawione:** wzór wiarygodności (UC-27), model zużycia paliwa (UC-33), wymagania platformy (UC-17, UC-50), awaryjna lokalizacja dla SOS (UC-05).
> - **Przypisanie osób** zmienione tak, żeby wyrównać obciążenie (osoba 3 miała ~20h).
> - **UC-53** (LoRa) usunięty: brak sprzętu i czasu.
> - **Zespół 3-osobowy (5.12, ~14:00):** zakres przeliczony na ~51 h. Robimy DEMO w całości, a z MVP tylko UC-01 i UC-25. Reszta MVP to rezerwa po punkcie kontrolnym o 04:00 (zob. „Budżet czasu”). Przypisania w kolumnie `Os.` zaktualizowane.
> - **Przebudowa po audycie wykonalności (5.12, ~17:00, [B25](DECYZJE.md)):** UC-38 i UC-15 w okrojonych wersjach w DEMO („Wyślij pomoc” i status dla zgłaszającego), mapa bez kafelków, demo na 1 telefonie (S24) i PWA na drugim laptopie jako „telefon A”, QR laptop → S24, cięcia (US-06, US-14, US-20 do MVP), okno deduplikacji zależne od kategorii (C9), nowe punkty kontrolne. Budżet i podział przeliczone niżej.

## Aktorzy
| Aktor | Opis |
|---|---|
| **Mieszkaniec** | Osoba poszkodowana lub świadek zdarzenia. Ma tylko telefon, często bez sieci. |
| **Wolontariusz (kurier)** | Przemieszcza się między strefami i jego telefon fizycznie przenosi dane (data mule). |
| **Operator punktu** | Prowadzi schron, punkt wody lub punkt ładowania. Zmienia zapasy w widoku operatora na telefonie, który działa offline (US-17); w schronie jest też laptop, który jest węzłem brzegowym. |
| **Koordynator sztabu** | Ma obraz sytuacji, ocenia pilność zgłoszeń, przydziela zadania, wysyła komunikaty. |
| **Ekipa terenowa** | Służby lub ekipa techniczna wykonująca zadania. |
| **System** | Procesy automatyczne: synchronizacja, deduplikacja, ocena wiarygodności, prognozy. |

## Priorytety
| Poziom | Znaczenie |
|---|---|
| **DEMO** | Rdzeń pokazywany na prezentacji. Musi działać na prawdziwych telefonach. Robimy najpierw. |
| **MVP** | Domyka proces od zgłoszenia do reakcji. Robimy po DEMO. |
| **P1** | Rozszerzenia, jeśli starczy czasu. |
| **P2** | Wizja wdrożenia (na slajd, nie do kodu). |

## Osoby
| Os. | Zakres |
|---|---|
| **1** | **Dane i węzeł:** szkielet repo, model zdarzeń, podpisy i ich weryfikacja, IndexedDB (`DexieStore`), HTTPS na laptopie, serwer węzła i jego strona sync, kolejka priorytetów, scalanie, nadawanie animowanego QR (C1), praca offline PWA (UC-01, B25). Prowadzi integrację. |
| **2** | **Telefon mieszkańca:** powłoka aplikacji i ustawienia (T-04) z paskiem stanu sieci, SOS, zgłoszenia, obsługa pozycji, mapa offline, klient sync na telefonie, odbiór animowanego QR, status własnych zgłoszeń (US-22) (B25) |
| **3** | **Sztab i schron:** dane startowe, deduplikacja i wiarygodność, widok operatora (zapasy), prognoza przetrwania, migawka (`points`, `snapshot`), dashboard z przyciskiem „Wyślij pomoc” (US-21) (B25). |

Podział idzie po warstwach, żeby każdy pracował w swoich plikach: osoba 1 to `core/` (zdarzenia, podpisy, magazyn, kolejka, scalanie, migawka) i `server/`, osoba 2 to widoki telefonu, osoba 3 to dashboard, widok operatora i funkcje stanu w `core/`: deduplikacja, wiarygodność, lista SOS, prognoza (B8), a po B25 także `points` i `snapshot`.

**Prezentację robimy wspólnie.** Szkic narracji (problem, rozwiązanie, odniesienie do kryteriów) ma być gotowy do ~20:00, bo do finału jury wybiera na podstawie prezentacji i kodu. Każdy dopisuje slajd o swojej części. Zrzuty ekranu i dokumentację uzupełniamy po zamrożeniu kodu.

---

## Założenia techniczne (wynik analizy wykonalności)

### 1. Model danych: dziennik podpisanych zdarzeń zamiast Automerge
- Każda zmiana to **niezmienne zdarzenie** z polami `{v, id, type, author, ts, data, sig}` (wersja, id, typ, autor, czas, dane, podpis; [MODEL_DANYCH.md](MODEL_DANYCH.md), pkt 1). Zdarzeń się nie edytuje, tylko dopisuje nowe.
- **Scalanie** to suma zbiorów po `id` (grow-only set). Jest przemienne, łączne i idempotentne, więc to pełnoprawny CRDT. Konfliktów nie ma z definicji.
- **Stan** liczy się z dziennika:
  - zapasy: suma zmian +/−,
  - status punktu: ostatni zapis wygrywa, a remis rozstrzyga para `(czas, autor)`.
- **Dlaczego nie Automerge:** podpisywanie zmian Automerge wymaga dodatkowej warstwy, biblioteka waży kilkaset KB WASM, a po stronie sztabu i tak potrzebujemy listy zdarzeń. Własny dziennik to ~100 linii kodu.
- Przechowywanie według B22: pełny dziennik tylko na węźle (SQLite przez `node:sqlite`, zapas JSONL), a na telefonie w IndexedDB przez Dexie skrzynka nadawcza i migawka stanu od węzła. Podpisy przez `@noble/ed25519`, bo WebCrypto Ed25519 nie jest jeszcze wszędzie.

### 2. Platforma demo: Android + Chrome
- Na iOS nie ma `BarcodeDetector` (jest `jsQR` jako fallback) ani Battery API.
- Na demo używamy telefonów z Androidem. iOS zostaje na slajd z planami rozwoju.
- **Potwierdzony jest 1 telefon (Galaxy S24), który wystawia też hotspot** (B13), więc nie wchodzi w tryb samolotowy. Rolę „telefonu A” gra ta sama PWA w Chrome na drugim laptopie, a QR idzie laptop → S24 (B25).

### 3. Bezpieczny kontekst (HTTPS) w sieci bez internetu: **największe ryzyko**
Service Worker, kamera i geolokalizacja działają tylko przez HTTPS. Strona z `https://` nie może też łączyć się z `ws://`. W hotspocie bez internetu nie ma publicznego DNS ani Let’s Encrypt.

**Rozwiązanie:**
- Laptop serwuje PWA i WebSocket przez HTTPS z certyfikatem z `mkcert`.
- Na telefonach demo instalujemy główny certyfikat `mkcert`.
- Plan awaryjny: flaga Chrome `unsafely-treat-insecure-origin-as-secure` dla adresu laptopa.

Trzeba to zrobić i przetestować **w pierwszych 3 godzinach**, zanim powstanie reszta.

### 4. GPS bez internetu i niepewna pozycja
Fix GPS bez A-GPS w budynku może trwać minuty albo się nie udać. SOS nie może na niego czekać. Stara pozycja bez obróbki jest jednak myląca: w 14 minut można przejść ~1,2 km. Dlatego:
- **Pozycja to okrąg, nie punkt.** Każda pozycja ma promień niepewności `r = dokładność GPS + wiek × 1,4 m/s` (tempo marszu). Pozycja starsza niż 15 min to „ostatnio widziany tutaj”, czyli wskazówka do szukania, a nie cel dla ekipy.
- **Pozycja liczy się w chwili wysyłki.** Bez sieci SOS i tak czeka w kolejce, więc po jego wysłaniu aplikacja dalej szuka fixu i dopisuje `LOCATION_UPDATE`. GPS z fixem sprzed kilku minut jest „ciepły”, więc na zewnątrz nowy fix zwykle przychodzi w ciągu sekund.
- *(MVP, decyzja C8)* **Jedno pytanie zamiast zgadywania.** Gdy pozycja jest starsza niż 2 min, aplikacja pyta „Czy jesteś w tym miejscu? [Tak] [Pomiń]”. Osoba uwięziona w budynku zwykle się nie przemieszcza.
- *(MVP, decyzja C8)* **Pozycja z przekazania danych.** Skan QR wymaga odległości ~1 m, więc odbiorca zapisuje swoją pozycję jako `PROXIMITY_FIX` nadawcy. Połączenie z hotspotem schronu oznacza odległość ~50 m od schronu. Fix dotyczy tylko zdarzeń, których autorem jest nadawca, a nie cudzych zdarzeń, które niesie.
- **Deduplikacja nie ufa niepewnym pozycjom.** Zgłoszenie z promieniem > 200 m nie jest łączone automatycznie z innymi (UC-26).
- Na demo pozycje są ustawione w danych startowych. Jedno zgłoszenie w danych startowych ma starą pozycję, żeby na mapie sztabu było widać okrąg niepewności (C8).

---

## A. Uruchomienie i tożsamość
| ID | Przypadek użycia | Aktor | Opis i ograniczenie kryzysowe | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-01 | Instalacja aplikacji do pracy offline | Wszyscy | Aplikacja i mapa trafiają do cache przy pierwszym uruchomieniu (`vite-plugin-pwa`). Później działa w 100% bez sieci. Offline testujemy tylko na buildzie. | MVP | 1 | 1,5 | Po instalacji i włączeniu trybu samolotowego aplikacja startuje z mapą. |
| UC-02 | Utworzenie tożsamości urządzenia | System | Klucz Ed25519 generowany lokalnie (`@noble/ed25519`), zapisany w IndexedDB. Bez rejestracji i bez serwera. | MVP | 1 | 1 | Każde zdarzenie ma podpis i ID autora. |
| UC-55 | Zaufany klucz sztabu | System | Klucz publiczny sztabu wpisany na stałe w aplikację. Na jego podstawie telefon weryfikuje komunikaty (UC-14) i tokeny ról (UC-03). | P1 | 1 | | |
| UC-03 | Nadanie roli (operator, sztab, ekipa) | Koordynator | Token roli podpisany kluczem sztabu (UC-55), przekazywany kodem QR. **W MVP rolę wybiera się przełącznikiem w ustawieniach.** | P1 | 1 | | |
| UC-04 | Lokalny profil ICE | Mieszkaniec | Grupa krwi, przyjmowane leki, kontakt alarmowy. Opcjonalnie dołączany do SOS. | P2 | 2 | | |

## B. Zgłaszanie
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-05 | **Wyślij SOS** | Mieszkaniec | Przytrzymanie przycisku przez 2 s (ochrona przed przypadkowym dotknięciem). Przez 5 s można cofnąć. Lokalizacja: bieżący fix GPS albo ostatnia znana pozycja z promieniem niepewności, uzupełniana później dokładniejszym fixem (zob. założenie 4; potwierdzenie „Czy jesteś w tym miejscu?” w MVP). Najwyższy priorytet w kolejce. | DEMO | 2 | 3 | W trybie samolotowym przytrzymanie 2 s tworzy podpisane zdarzenie SOS z pozycją, zapisane lokalnie i widoczne w kolejce. „Cofnij” przez 5 s usuwa je przed wysłaniem: zdarzenie trafia do kolejki synchronizacji dopiero po 5 s. Brak fixu GPS nie blokuje wysłania. Pozycja sprzed 14 min ma promień ~1,2 km. |
| UC-06 | **Zgłoś zagrożenie** | Mieszkaniec | 6 kategorii w siatce 2×3 (B3): pożar, zalanie, zawalenie, wyciek gazu, blokada drogi, wypadek. Dwa dotknięcia („Zgłaszam” i kafelek kategorii), bez ekranu potwierdzenia i bez zdjęcia. Zamiast potwierdzenia jest „Cofnij” przez 5 s, jak przy SOS. Na tym samym ekranie duży, opcjonalny przycisk **„Są ranni”** (B6): zgłoszenie z rannymi to 3 dotknięcia i trafia do kolejki jako „medyczne”. | DEMO | 2 | 2 | „Zgłaszam” i dotknięcie kategorii (2 dotknięcia) zapisują zdarzenie w trybie samolotowym. „Cofnij” przez 5 s usuwa je przed wysłaniem. „Są ranni” dopisuje `SURVEY {ref, injured: true}`, a sztab widzi przy incydencie oznaczenie rannych. |
| UC-07 | Potwierdź lub zaprzecz zgłoszeniu w pobliżu | Mieszkaniec | Przyciski „też to widzę” i „już nieaktualne” przy incydentach w promieniu 500 m. Zasilają ocenę wiarygodności (UC-27). | MVP | 3 | 2 | Potwierdzenie z drugiego telefonu zmienia kolor incydentu na mapie sztabu po sync. |
| UC-08 | Zgłoś potrzebę | Mieszkaniec | Woda, leki (np. insulina), prąd do sprzętu medycznego. | P1 | 2 | | |
| UC-09 | Zaoferuj pomoc lub zasób | Mieszkaniec | Np. „mam agregat”, „mam miejsce dla 4 osób”, „mam auto terenowe”. | P1 | 2 | | |
| UC-10 | Zamknij własne zgłoszenie („jestem bezpieczny”) | Mieszkaniec | Zdarzenie zamykające. Zgłoszenie znika z listy pilnych spraw. | MVP | 2 | 0,5 | |
| UC-11 | Zgłoszenie bez GPS | Mieszkaniec | Wskazanie miejsca na mapie offline lub wybór punktu orientacyjnego. | P1 | 2 | | |
| UC-49 | **Ankieta SOS** (wzór: Apple SOS przez satelitę) | Mieszkaniec | Po wysłaniu SOS pojawiają się 3 duże pytania: *Co się stało? / Ile osób? / Czy ktoś jest ranny?* Odpowiedzi idą jako osobne zdarzenie uzupełniające, więc SOS nie czeka na ankietę. Zajmują kilka bitów. | MVP | 2 | 2 | Odpowiedzi widać przy incydencie w sztabie. Pominięcie ankiety nie blokuje SOS. |
| UC-50 | Poziom baterii w zgłoszeniu | System | `navigator.getBattery()` (tylko Chrome). Gdy API niedostępne, pole jest puste. | MVP | 2 | 0,5 | Sztab widzi np. „bateria 8%”. |
| — | Zdjęcie do zgłoszenia | Mieszkaniec | Nie mieści się w przepustowości QR. | P2 | 2 | | |

## C. Informacje dla mieszkańca
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-12 | **Mapa zasobów** | Mieszkaniec | Woda, punkty ładowania, schronienia, apteki. Leaflet z jednym obrazkiem dzielnicy (`L.imageOverlay`) albo bez podkładu (B25); kafelki i filtry (US-06) w MVP. Nie pobieramy masowo kafelków z serwerów OSM, bo zabrania tego ich regulamin. | DEMO | 2 | 2 | Bez internetu mapa pokazuje punkty z ostatniego sync. |
| UC-13 | Nawiguj do najbliższego punktu | Mieszkaniec | Trasa omija zgłoszone blokady i zalane ulice. | P1 | 2 | | |
| UC-14 | Odbierz komunikat sztabu | Mieszkaniec | Komunikat podpisany kluczem sztabu (UC-55), więc fałszywy komunikat zostanie odrzucony. | P1 | 1 | | |
| UC-15 | **Sprawdź status zgłoszenia** | Mieszkaniec | **DEMO (okrojone, B25):** „czeka w telefonie”, „dotarło do sztabu”, „pomoc w drodze” z pola `mine` w migawce (US-22). **MVP:** „zamknięte” (UC-45) i status przez kuriera (`receipts`). | DEMO | 2 | 1 | Po sync telefon zgłaszającego pokazuje „pomoc w drodze”. |
| UC-16 | Check-in rodzinny i szukanie osoby (wzór: Japonia 171) | Mieszkaniec | „Jestem bezpieczny” z **numerem telefonu jako kluczem**. | P1 | 2 | | |
| UC-51 | **Świeżość punktów** (wzór: Ukraina, Diia) | Mieszkaniec | Każdy punkt pokazuje czas ostatniej aktualizacji od operatora, a po 6h ostrzeżenie „dane mogą być nieaktualne”. Zgłaszanie „punkt nieaktualny” przez mieszkańca: P1. | MVP | 2 | 1 | Punkt bez aktualizacji ponad 6h ma ostrzeżenie. |
| UC-54 | Pasywna mapa zasięgu | System | Telefony zapisują, gdzie ostatnio miały zasięg. | P2 | 1 | | |

## D. Synchronizacja i transport danych (rdzeń)
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-17 | **Automatyczny sync z węzłem brzegowym** | System | Wykrycie węzła uruchamia sync (węzeł: Os. 1, klient na telefonie: Os. 2, B25). Protokół według B22 ([MODEL_DANYCH.md](MODEL_DANYCH.md), pkt 7): telefon wysyła skrzynkę nadawczą (`push`), węzeł odpowiada `ack` (telefon usuwa przyjęte ze skrzynki) albo `reject` i odsyła migawkę stanu dla roli telefonu. Wymaga HTTPS z założenia 3. | DEMO | 1 | 5 | Po podłączeniu telefonu do hotspotu skrzynka trafia do węzła, a migawka wraca na telefon w < 5 s, bez akcji użytkownika, na prawdziwym telefonie (`wss://`). |
| UC-18 | **Sync P2P przez animowany QR** | Mieszkaniec, Wolontariusz | Dwa urządzenia bez żadnej sieci wymieniają dane przez sekwencję kodów QR. Na demo nadaje „telefon A” (PWA na laptopie), odbiera S24 przez `BarcodeDetector` (B25). **DEMO:** pętla klatek z nagłówkiem `(ID paczki, nr, K, hash)` (A8), a odbiornik zbiera brakujące numery. Kodowanie Luby Transform: P1 (zob. niżej). *(MVP, decyzja C8)* Odbiorca zapisuje swoją pozycję jako `PROXIMITY_FIX` nadawcy (skan wymaga odległości ~1 m). | DEMO | 2 | 4 | 20 zdarzeń przechodzi z ekranu laptopa na S24 bez sieci w < 30 s, także gdy skaner zgubi ok. 20% klatek. Zdarzenie z naruszonym podpisem zostaje odrzucone (test jednostkowy, B25). |
| UC-19 | Sync przez SMS | System | Skompresowany pakiet tylko z danymi krytycznymi (`sms:` z gotową treścią). | P2 | 1 | | |
| UC-20 | Tryb kuriera (data mule) | Wolontariusz | Telefon przenosi cudze zdarzenia. W modelu zdarzeń dzieje się to automatycznie (telefon C przekazuje dalej to, co dostał od A). Potwierdzenie dostarczenia: P1. | P1 | 1 | | |
| UC-21 | **Kolejka priorytetów** | System | Kolejność SOS → medyczne → zasoby → reszta, a w obrębie kategorii starsze najpierw. Przy wąskim kanale idą tylko dane krytyczne. | DEMO | 1 | 1 | Test jednostkowy: przy limicie 1 KB jako pierwsze wychodzą wszystkie SOS, potem medyczne itd. |
| UC-22 | **Scalanie bez konfliktów** | System | Suma zbiorów zdarzeń (założenie 1). Zapasy jako zmiany +/−, status jako ostatni zapis wygrywa (test konfliktu statusu, US-14, w MVP, B25). | DEMO | 1 | 1,5 | Stan wody 100 l. Dwa urządzenia offline zapisują −10 l i −5 l. Po sync oba urządzenia pokazują 85 l. |
| UC-23 | Sync między węzłami (schron ↔ schron ↔ sztab) | System | Ten sam protokół co UC-17, tylko węzeł–węzeł. | P1 | 1 | | |
| UC-24 | Wygasanie danych i limit pamięci | System | Kompaktowanie starych i zamkniętych zdarzeń. | P2 | 1 | | |
| UC-25 | **Wskaźnik stanu sieci** | Wszyscy | Np. „12 czeka • sync 4 min temu”, sam tekst w ekranie głównym (T-04, B25). | MVP | 2 | 0,5 | Licznik spada do 0 po sync. |

## E. Weryfikacja zgłoszeń
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-26 | **Deduplikacja i klastrowanie** | System | Deterministycznie, żeby każdy węzeł dostał ten sam wynik. Zgłoszenia przetwarzamy w kolejności `(ts, id)`. Zgłoszenie dołącza do istniejącego incydentu tej samej kategorii, jeśli leży w promieniu 200 m od pierwszego zgłoszenia incydentu i mieści się w oknie od ostatniego: 30 min dla `fire`, `gas`, `accident`, 6 h dla `flood`, `collapse`, `roadblock` (C9, B25). W przeciwnym razie tworzy nowy incydent. Zgłoszenia z promieniem niepewności > 200 m nie są łączone automatycznie (założenie 4). | DEMO | 3 | 2 | Dwa zgłoszenia „zalanie” 50 m od siebie tworzą jeden incydent. Zgłoszenie „pożar” w tym samym miejscu albo „zalanie” 1 km dalej tworzy osobny. |
| UC-27 | **Ocena wiarygodności** | System | Wynik = +1 za każde unikalne urządzenie zgłaszające, +1 za każde unikalne potwierdzenie (UC-07), +0,5 dodatkowo, jeśli potwierdzający był w promieniu 300 m, −1 za każde zaprzeczenie. Progi: **≥ 2** zweryfikowane, **0 < wynik < 2** niepewne, **≤ 0** prawdopodobny fałszywy alarm. | DEMO | 3 | 1,5 | Jedno zgłoszenie: niepewne. Dwa niezależne zgłoszenia: zweryfikowane. Jedno zgłoszenie z jednym zaprzeczeniem: fałszywy alarm. |
| UC-28 | Ręczna weryfikacja | Koordynator | Oznaczenie zgłoszenia jako potwierdzone lub fałszywe. | P1 | 3 | | |
| UC-29 | Reputacja urządzeń i wyciszanie spamu | System | Urządzenia z historią fałszywych zgłoszeń mają mniejszą wagę. | P2 | 3 | | |
| UC-30 | **Weryfikacja podpisów** | System | Zdarzenia zmanipulowane lub bez podpisu są odrzucane przy każdym imporcie (WebSocket i QR). Przed sztucznym tłumem (wiele kluczy) chronią bliskość, tokeny ról i reputacja (P1/P2). | MVP | 1 | 1 | Zmanipulowane zdarzenie nie trafia do bazy i jest zalogowane. |

## F. Punkt lub schron (obiekt autonomiczny)
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-31 | Rejestracja punktu | Operator | Na demo punkty są wczytane z danych startowych (JSON). Formularz: P1. | MVP | 3 | 0,5 | Punkty z JSON-a są na mapach mieszkańca i sztabu. |
| UC-32 | **Aktualizacja zapasów i liczby osób** | Operator | Woda, paliwo, leki, żywność, liczba osób. | DEMO | 3 | 1,5 | Operator zmienia stan zapasu w ≤ 3 kliknięciach. Zmiana zapisuje się jako zdarzenie +/− (UC-22). |
| UC-33 | **Prognoza czasu przetrwania i alert** | System | Każdy zasób ma własny model zużycia: **woda i żywność** liczone na osobę (np. woda 3 l/os./dobę), **paliwo** liczone na godzinę pracy agregatu (np. 2 l/h), niezależnie od liczby osób. Normy konfigurowalne. Prognoza punktu = minimum z zasobów. | DEMO | 3 | 1,5 | Poniżej 12 h punkt jest czerwony. Zmiana liczby osób od razu zmienia prognozę wody, ale nie paliwa. |
| UC-34 | Symulacja „co jeśli” | Operator | Np. „przyjmiemy +50 osób”, „wyłączymy ogrzewanie”. | P2 | 3 | | |
| UC-35 | Rejestr osób w schronie | Operator | Check-in przez QR z telefonu mieszkańca. | P2 | 3 | | |
| UC-36 | Zamówienie dostawy | Operator | Zapotrzebowanie trafia do sztabu przez sync. | P1 | 3 | | |

## G. Sztab kryzysowy
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-37 | **Obraz sytuacji** | Koordynator | Mapa incydentów z kolorem wiarygodności, stan punktów z prognozą. Niepewna pozycja rysowana jako okrąg zamiast pinezki. Mapa cieplna: P1. Odświeżanie przez WebSocket. Panel szczegółów (US-20) w MVP (B25). | DEMO | 3 | 2,5 | Incydenty mają kolor według UC-27. Punkty pokazują prognozę z UC-33. Widok odświeża się po sync bez przeładowania strony. |
| UC-38 | **Triage i przydział pomocy** | Koordynator | **DEMO (okrojone, B25):** przycisk „Wyślij pomoc” tworzy `ASSIGN {ref}` bez ekipy (US-21). **MVP:** wybór ekipy z danych startowych i lista zadań ekipy (UC-44). | DEMO | 3 | 1 | Po kliknięciu SOS lub incydent ma znaczek „pomoc wysłana”, a telefon zgłaszającego po sync pokazuje „pomoc w drodze” (UC-15). |
| UC-39 | Komunikat do strefy | Koordynator | Komunikat podpisany kluczem sztabu (UC-55) do wybranego obszaru, np. „ewakuacja ul. X”. | P1 | 3 | | |
| UC-40 | Oznaczenie stref i zamkniętych dróg | Koordynator | Wpływa na trasy z UC-13. | P1 | 3 | | |
| UC-41 | Planowanie dostaw | Koordynator | Punkty uszeregowane od najkrótszego prognozowanego czasu przetrwania. | P2 | 3 | | |
| UC-42 | Zarządzanie uprawnieniami | Koordynator | Wydawanie i odwoływanie tokenów ról. | P1 | 1 | | |
| UC-43 | Eksport raportu sytuacji | Koordynator | PDF lub JSON wygenerowany offline. | P2 | 3 | | |
| UC-52 | Widok publiczny i sztabowy (wzór: Ushahidi) | System, Koordynator | Mapa mieszkańca pokazuje incydenty zanonimizowane. Szczegóły widzi tylko sztab. | P1 | 3 | | |

## H. Ekipa terenowa
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-44 | Lista zadań offline | Ekipa | Widok w tej samej PWA po przełączeniu roli (UC-03 w wersji MVP). Zadania z ostatniego sync. Zmiana statusu offline. | MVP | 2 | 2 | Ekipa widzi przydzielony incydent w trybie samolotowym i może zmienić jego status. |
| UC-45 | Raport z akcji i zamknięcie incydentu | Ekipa | Zdarzenie „zamknięte” trafia do sztabu i do mieszkańca (UC-15). | MVP | 2 | 1 | Po sync incydent znika z listy aktywnych w sztabie. |

## I. Odporność urządzenia
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-46 | Tryb oszczędzania baterii | Wszyscy | Rzadszy GPS, brak animacji, ciemny motyw. Ciemny motyw i brak zbędnych animacji są w DEMO jako część definicji „gotowe” (C6, B25); reszta w P1. | P1 | 2 | | |
| UC-47 | Wiele języków (PL, UA, EN) | Mieszkaniec | Interfejs zrozumiały także dla osób nie mówiących po polsku. | P2 | 2 | | |
| UC-48 | Backup węzła brzegowego | Operator | Eksport i odtworzenie bazy, np. z pendrive’a. | P2 | 1 | | |

---

## UC-18: kodowanie Luby Transform (P1)

### Dlaczego nie w DEMO
Paczka demo to 20 zdarzeń po ~180 B, czyli ~3,6 KB. Podpisy są losowe, więc kompresja prawie nic nie daje. Przy ~400 B na klatkę daje to **K ≈ 9 klatek**.

Sama poprawka niżej mówi, że dla K < ~10 LT ma duży narzut i wysyłamy zwykłą pętlę. W demo fontanna więc w ogóle by się nie włączyła.

Pętla 9 klatek przy 5 fps trwa ~2 s. Przy 20% strat zwykle wystarczają 2–3 obiegi, czyli **~6 s, a limit to 30 s**.

LT warto dodać (P1), gdy paczki urosną, np. przy synchronizacji pełnej mapy punktów. Własny dekoder LT to ryzyko błędów trudnych do debugowania w nocy. Alternatywą jest gotowa biblioteka z fontanną: `@ngraveio/bc-ur`.

### Opis algorytmu (Jakub Pietrala)
**Problem.** Przy prostym podziale danych na N klatek odbiornik musi złapać każdą z nich. Kamera gubi klatki (rozmycie, odblask, drżąca ręka, za wolny skaner), więc nadawca musi kręcić całą pętlę od nowa, a odbiorca czeka na tę jedną brakującą klatkę. Nie ma kanału zwrotnego, żeby powiedzieć, której brakuje.

**Pomysł.** Kod fontannowy Luby Transform (LT):
1. Paczka danych (już po kolejce priorytetów z UC-21 i kompresji) dzielona jest na K bloków źródłowych o równej długości.
2. Nadawca generuje nieskończony strumień klatek. Każda klatka to XOR losowo wybranych bloków źródłowych. Liczbę bloków (stopień) losujemy z rozkładu Robust Soliton.
3. Nagłówek klatki zawiera: ID paczki, K, długość danych i seed generatora. Z seeda odbiornik odtwarza, które bloki zostały zXOR-owane, więc nie przesyłamy listy indeksów.
4. Odbiornik dekoduje metodą „peelingu”: klatka stopnia 1 odsłania blok, który następnie usuwamy XOR-em z pozostałych klatek, i tak dalej, aż odtworzy wszystkie K bloków.
5. Po zdekodowaniu sprawdzamy hash całej paczki i podpisy zdarzeń (UC-30), a skaner pokazuje „odebrano ✓”.

**Co to daje.**
- **Kolejność i straty nie mają znaczenia.** Wystarczy dowolne ok. K·(1+ε) klatek (w praktyce 5–15% narzutu), a nie konkretne N.
- **Brak kanału zwrotnego nie przeszkadza.** Nadawca nie musi wiedzieć, co zgubiono, bo po prostu nadaje dalej.
- **Wielu odbiorców naraz.** Kilka telefonów może skanować ten sam ekran (np. w schronie) i każdy kończy, gdy zbierze swoje klatki.
- **Postęp jest uczciwy.** Pasek „zdekodowano X/K bloków” rośnie przy każdej przydatnej klatce, zamiast stać na 99%.

**Ograniczenia i ustalenia.**
- Dla małych paczek (K < ~10) LT ma duży narzut, więc wysyłamy wtedy po prostu wszystkie klatki w pętli, a fontannę włączamy od progu.
- Pierwsze K klatek można nadać jako systematyczne (blok i w klatce i), a dopiero potem klatki LT. Przy dobrym skanowaniu odbiór kończy się bez narzutu.
- Rozmiar bloku dobieramy pod pojemność QR przy poziomie korekcji M lub L: korekcja wewnątrz QR chroni przed uszkodzonymi modułami, a LT przed całymi zgubionymi klatkami.
- Implementacja to kilkadziesiąt linii (PRNG z seedem, rozkład Robust Soliton, XOR na `Uint8Array`) bez nowych zależności obok `qrcode` + `jsQR`.

---

## Budżet czasu

Po przebudowie B25 (5.12, ~17:00). Poprzednia wersja liczyła 51 h od 13:00; do ~17:00 nie powstał kod, więc liczymy od nowa.

| Pozycja | h |
|---|---|
| DEMO (14 UC, historyjki US-01…US-22 bez US-06, US-14, US-20) | 29,5 |
| Fundament spoza UC: model zdarzeń z podpisami, IndexedDB, HTTPS, dane startowe, powłoka aplikacji (T-01…T-04) | 7 |
| MVP w planie: UC-01 (praca offline PWA), UC-25 (pasek stanu sieci) | 2 |
| Funkcje stanu poza historyjkami: `points()`, `snapshot()` | 1 |
| Integracja i testy na S24 i drugim laptopie | 5 |
| **Razem kod i integracja** | **44,5** |
| **Dostępne do 09:00:** 3 osoby × ~12 h (17:00 → 09:00 minus sen i jedzenie) | **~36** |
| Prezentacja, dokumentacja, wideo zapasowe (po części po 09:00) | 4,5 |

**Brakuje ~8 h.** Liczymy na to, że agenci przyspieszą kod szablonowy (podpisy, magazyny, typy), ale plan nie ma zapasu. UC-02 i UC-30 (tożsamość i weryfikacja podpisów) są w fundamencie: T-01, US-08 i US-11. UC-31 to dane startowe z T-03.

| Os. | DEMO | Fundament i MVP | Razem kodu |
|---|---|---|---|
| 1 | UC-17 węzeł + US-08 (3,5h), UC-18: US-09 i US-11 (2h), UC-21 (1h), UC-22 (1,5h) | T-01, T-02 (4h), UC-01 (1,5h) | 13,5 |
| 2 | UC-05, 06, 12 (7h), UC-17 klient (1,5h), UC-18: US-10 (2h), UC-15 (1h) | T-04 (1,5h), UC-25 (0,5h) | 13,5 |
| 3 | UC-26, 27, 32, 33, 37, 38 (10h) | T-03 (1,5h), `points` i `snapshot` (1h) | 12,5 |

**MVP poza planem (rezerwa).** Robimy dopiero, gdy o 04:00 cały scenariusz demo działa, w tej kolejności:
1. UC-07 („też to widzę” / „już nieaktualne”, 2h): pozwala pokazać na scenie odsiany fałszywy alarm, a to przykład z kryterium innowacyjności,
2. US-20 (szczegóły incydentu), US-06 (filtr mapy), US-14 (test konfliktu statusu),
3. UC-49 i UC-50 (ankieta SOS, bateria),
4. UC-10 i UC-51,
5. UC-38 i UC-15 w pełnej wersji (ekipy, „zamknięte”), UC-44, UC-45.

**Cięcie, gdy o 00:30 przepływ zgłoszenie → węzeł → dashboard nie działa:** QR w całości (US-09, US-10; zostaje wideo) → US-13 tylko jako test jednostkowy → okrąg niepewności tylko na dashboardzie. `LOCATION_UPDATE` zostaje, bo wymaga go decyzja C8.

## Punkty kontrolne
| Godzina | Musi działać | Jeśli nie działa |
|---|---|---|
| **18:00** | Szkielet repo i `core/events.ts`. HTTPS na laptopie, S24 otwiera PWA i łączy się po `wss://`, zapora sprawdzona, `BarcodeDetector` sprawdzony (B25). | Przechodzimy na flagę Chrome (założenie 3). Nikt nie zaczyna nowego UC, dopóki to nie działa. |
| **20:00** | Szkic prezentacji (jedna osoba, 30 min): problem, rozwiązanie, odniesienie do kryteriów. | Kontynuujemy, ale slajdy muszą powstać przed snem. |
| **00:00** | Zgłoszenie z S24 dociera do dashboardu (UC-05/06 + UC-17 + UC-37), bez QR. | — |
| **00:30** | Ostatnia decyzja o QR. | Jeśli przepływ z 00:00 nie działa: QR odpada, zostaje wideo (cięcie wyżej). |
| **04:00** | Cały scenariusz demo (kroki 1–6) działa od początku do końca. | Rezerwa MVP odpada w całości, poprawiamy tylko DEMO. |
| **09:00** | **Zamrożenie kodu.** Od teraz tylko poprawki błędów. | Nagrywamy wideo zapasowe z działającej części. |
| **11:45** | Prezentacja wysłana. | — |

Po B25 krok 6 (reakcja sztabu i status u zgłaszającego) należy do DEMO.

---

## Podsumowanie poziomów
| Poziom | UC |
|---|---|
| **DEMO** (14) | 05, 06, 12, 15 (okrojone), 17, 18, 21, 22, 26, 27, 32, 33, 37, 38 (okrojone) |
| **MVP** (12, w tym 3 w fundamencie) | w planie: 01, 25; w fundamencie: 02, 30, 31; rezerwa: 07, 49, 50, 10, 51, 44, 45; pełne wersje 15 i 38 |
| **P1** | 03, 08, 09, 11, 13, 14, 16, 20, 23, 28, 36, 39, 40, 42, 46, 52, 55, LT w UC-18 |
| **P2** | 04, 19, 24, 29, 34, 35, 41, 43, 47, 48, 54, zdjęcia |

## Główny proces od zgłoszenia do reakcji
```
UC-05 SOS (offline)                         [DEMO]
  + UC-49 ankieta + UC-50 bateria           [MVP]
  → UC-21 kolejka priorytetów               [DEMO]
  → UC-18 QR                                [DEMO]
  → UC-17 węzeł brzegowy                    [DEMO]
  → UC-26 deduplikacja + UC-27 wiarygodność [DEMO]
  → UC-37 sztab widzi incydent              [DEMO]
  → UC-38 „Wyślij pomoc”                    [DEMO, okrojone; ekipy: MVP]
  → UC-15 mieszkaniec widzi „pomoc w drodze” [DEMO, okrojone]
  → UC-44 ekipa w terenie                   [MVP]
  → UC-45 zamknięcie i „zamknięte” w UC-15  [MVP]
```

## Scenariusz demo → UC
Sprzęt (B25): laptop węzła z dashboardem, S24 (hotspot i telefon B/C), drugi laptop z PWA w Chrome jako „telefon A”. S24 ma wyłączone dane komórkowe i nigdy nie wchodzi w tryb samolotowy.

| Krok | Co pokazujemy | UC |
|---|---|---|
| 1 | Internet wyłączony. Laptop węzła rozłącza Wi-Fi („schron poza zasięgiem”), dashboard działa dalej lokalnie. Drugi laptop też bez sieci. | UC-01, UC-25 |
| 2 | „Telefon A” (laptop) zgłasza „Zalanie”. S24 zgłasza „Zalanie” i dotyka „Są ranni”. | UC-06 |
| 3 | „Telefon A” wysyła SOS, a potem przekazuje dane na S24 przez animowany QR z ekranu. SOS idzie w paczce jako pierwsze. | UC-05, UC-18, UC-21, UC-30 |
| 4 | Laptop węzła wraca do sieci hotspotu. S24 sam oddaje skrzynkę: na dashboardzie dwa zgłoszenia łączą się w jeden incydent z rannymi i wyższą wiarygodnością, pojawia się SOS „przez kuriera”, licznik przetrwania odlicza. | UC-17, UC-26, UC-27, UC-37, UC-33 |
| 5 | Operator na S24 i na drugim laptopie zmienił offline zapas wody (−10 l i −5 l). Drugi laptop łączy się z hotspotem i dane scalają się bez konfliktu. | UC-32, UC-22 |
| 6 | Dyspozytor klika „Wyślij pomoc” przy incydencie i SOS. S24 pokazuje „🚑 pomoc w drodze” przy swoim zgłoszeniu, a „telefon A” przy swoim SOS. | UC-38, UC-15 |

Uwaga do kroku 2: deduplikację i wiarygodność liczy węzeł, a urządzenia bez kontaktu z węzłem nie znają nawzajem swoich zgłoszeń (C5), więc efekt widać dopiero w kroku 4. Na scenie mówimy o tym w kroku 2, a pokazujemy w kroku 4.
