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

## Aktorzy
| Aktor | Opis |
|---|---|
| **Mieszkaniec** | Osoba poszkodowana lub świadek zdarzenia. Ma tylko telefon, często bez sieci. |
| **Wolontariusz (kurier)** | Przemieszcza się między strefami i jego telefon fizycznie przenosi dane (data mule). |
| **Operator punktu** | Prowadzi schron, punkt wody lub punkt ładowania. Pracuje na laptopie, który jest węzłem brzegowym. |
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
| **1** | **Dane i węzeł:** model zdarzeń, podpisy i ich weryfikacja, IndexedDB, HTTPS na laptopie, serwer węzła, sync przez WebSocket, kolejka priorytetów, scalanie, pasek stanu sieci. Prowadzi integrację. |
| **2** | **Telefon mieszkańca:** SOS, zgłoszenia, obsługa pozycji, mapa offline, nadawanie i odbiór animowanego QR |
| **3** | **Sztab i schron:** dane startowe, deduplikacja i wiarygodność, widok operatora (zapasy), prognoza przetrwania, dashboard, praca offline PWA. |

Podział idzie po warstwach, żeby każdy pracował w swoich plikach: osoba 1 to `core/` i `server/`, osoba 2 to widoki telefonu, osoba 3 to dashboard i widok operatora.

**Prezentację robimy wspólnie.** Szkic narracji (problem, rozwiązanie, odniesienie do kryteriów) ma być gotowy do ~20:00, bo do finału jury wybiera na podstawie prezentacji i kodu. Każdy dopisuje slajd o swojej części. Zrzuty ekranu i dokumentację uzupełniamy po zamrożeniu kodu.

---

## Założenia techniczne (wynik analizy wykonalności)

### 1. Model danych: dziennik podpisanych zdarzeń zamiast Automerge
- Każda zmiana to **niezmienne zdarzenie** z polami `{id, typ, autor, czas, dane, podpis}`. Zdarzeń się nie edytuje, tylko dopisuje nowe.
- **Scalanie** to suma zbiorów po `id` (grow-only set). Jest przemienne, łączne i idempotentne, więc to pełnoprawny CRDT. Konfliktów nie ma z definicji.
- **Stan** liczy się z dziennika:
  - zapasy: suma zmian +/−,
  - status punktu: ostatni zapis wygrywa, a remis rozstrzyga para `(czas, autor)`.
- **Dlaczego nie Automerge:** podpisywanie zmian Automerge wymaga dodatkowej warstwy, biblioteka waży kilkaset KB WASM, a po stronie sztabu i tak potrzebujemy listy zdarzeń. Własny dziennik to ~100 linii kodu.
- Przechowywanie w IndexedDB przez Dexie. Podpisy przez `@noble/ed25519`, bo WebCrypto Ed25519 nie jest jeszcze wszędzie.

### 2. Platforma demo: Android + Chrome
- Na iOS nie ma `BarcodeDetector` (jest `jsQR` jako fallback) ani Battery API.
- Na demo używamy telefonów z Androidem. iOS zostaje na slajd z planami rozwoju.

### 3. Bezpieczny kontekst (HTTPS) w sieci bez internetu: **największe ryzyko**
Service Worker, kamera i geolokalizacja działają tylko przez HTTPS. Strona z `https://` nie może też łączyć się z `ws://`. W hotspocie bez internetu nie ma publicznego DNS ani Let’s Encrypt.

**Rozwiązanie:**
- Laptop serwuje PWA i WebSocket przez HTTPS z certyfikatem z `mkcert`.
- Na telefonach demo instalujemy główny certyfikat `mkcert`.
- Plan awaryjny: flaga Chrome `unsafely-treat-insecure-origin-as-secure` dla adresu laptopa.

Trzeba to zrobić i przetestować **w pierwszych 3 godzinach**, zanim powstanie reszta.

### 4. GPS bez internetu i niepewna pozycja
Fix GPS bez A-GPS w budynku może trwać minuty albo się nie udać. SOS nie może na niego czekać. Stara pozycja bez obróbki jest jednak myląca: w 14 minut można przejść ~1,2 km. Dlatego:
- **Pozycja to okrąg, nie punkt.** Każda pozycja ma promień niepewności `r = dokładność GPS + wiek × 1,4 m/s` (tempo marszu). Pozycja starsza niż 30 min to „ostatnio widziany tutaj”, czyli wskazówka do szukania, a nie cel dla ekipy.
- **Pozycja liczy się w chwili wysyłki.** Bez sieci SOS i tak czeka w kolejce, więc po jego wysłaniu aplikacja dalej szuka fixu i dopisuje `LOCATION_UPDATE`. GPS z fixem sprzed kilku minut jest „ciepły”, więc na zewnątrz nowy fix zwykle przychodzi w ciągu sekund.
- **Jedno pytanie zamiast zgadywania.** Gdy pozycja jest starsza niż 2 min, aplikacja pyta „Czy jesteś w tym miejscu? [Tak] [Pomiń]”. Osoba uwięziona w budynku zwykle się nie przemieszcza.
- **Pozycja z przekazania danych.** Skan QR wymaga odległości ~1 m, więc odbiorca zapisuje swoją pozycję jako `PROXIMITY_FIX` nadawcy. Połączenie z hotspotem schronu oznacza odległość ~50 m od schronu.
- **Deduplikacja nie ufa niepewnym pozycjom.** Zgłoszenie z promieniem > 200 m nie jest łączone automatycznie z innymi (UC-26).
- Na demo pozycje są ustawione w danych startowych.

---

## A. Uruchomienie i tożsamość
| ID | Przypadek użycia | Aktor | Opis i ograniczenie kryzysowe | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-01 | Instalacja aplikacji do pracy offline | Wszyscy | Aplikacja i mapa trafiają do cache przy pierwszym uruchomieniu (`vite-plugin-pwa`). Później działa w 100% bez sieci. | MVP | 3 | 1,5 | Po instalacji i włączeniu trybu samolotowego aplikacja startuje z mapą. |
| UC-02 | Utworzenie tożsamości urządzenia | System | Klucz Ed25519 generowany lokalnie (`@noble/ed25519`), zapisany w IndexedDB. Bez rejestracji i bez serwera. | MVP | 1 | 1 | Każde zdarzenie ma podpis i ID autora. |
| UC-55 | Zaufany klucz sztabu | System | Klucz publiczny sztabu wpisany na stałe w aplikację. Na jego podstawie telefon weryfikuje komunikaty (UC-14) i tokeny ról (UC-03). | P1 | 1 | | |
| UC-03 | Nadanie roli (operator, sztab, ekipa) | Koordynator | Token roli podpisany kluczem sztabu (UC-55), przekazywany kodem QR. **W MVP rolę wybiera się przełącznikiem w ustawieniach.** | P1 | 1 | | |
| UC-04 | Lokalny profil ICE | Mieszkaniec | Grupa krwi, przyjmowane leki, kontakt alarmowy. Opcjonalnie dołączany do SOS. | P2 | 2 | | |

## B. Zgłaszanie
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
<<<<<<< Updated upstream
| UC-05 | **Wyślij SOS** | Mieszkaniec | Przytrzymanie przycisku przez 2 s (ochrona przed przypadkowym dotknięciem). Przez 5 s można cofnąć. Lokalizacja: bieżący fix GPS albo ostatnia znana pozycja z promieniem niepewności, uzupełniana później dokładniejszym fixem lub potwierdzeniem „Czy jesteś w tym miejscu?” (zob. założenie 4). Najwyższy priorytet w kolejce. | DEMO | 2 | 3,5 | W trybie samolotowym przytrzymanie 2 s tworzy podpisane zdarzenie SOS z pozycją, zapisane lokalnie i widoczne w kolejce. „Cofnij” przez 5 s usuwa je przed wysłaniem. Brak fixu GPS nie blokuje wysłania. Pozycja sprzed 14 min ma promień ~1,2 km. |
| UC-06 | **Zgłoś zagrożenie** | Mieszkaniec | Kategorie: pożar, zalanie, zawalenie, gaz, blokada drogi. Dwa dotknięcia, bez zdjęcia. | DEMO | 2 | 1,5 | Wybór kategorii i potwierdzenie (2 dotknięcia) zapisują zdarzenie w trybie samolotowym. |
| UC-07 | Potwierdź lub zaprzecz zgłoszeniu w pobliżu | Mieszkaniec | Przyciski „też to widzę” i „już nieaktualne” przy incydentach w promieniu 500 m. Zasilają ocenę wiarygodności (UC-27). | MVP | 3 | 2 | Potwierdzenie z drugiego telefonu zmienia kolor incydentu na mapie sztabu po sync. |
| UC-08 | Zgłoś potrzebę | Mieszkaniec | Woda, leki (np. insulina), prąd do sprzętu medycznego. | P1 | 2 | | |
| UC-09 | Zaoferuj pomoc lub zasób | Mieszkaniec | Np. „mam agregat”, „mam miejsce dla 4 osób”, „mam auto terenowe”. | P1 | 2 | | |
| UC-10 | Zamknij własne zgłoszenie („jestem bezpieczny”) | Mieszkaniec | Zdarzenie zamykające. Zgłoszenie znika z listy pilnych spraw. | MVP | 2 | 0,5 | |
| UC-11 | Zgłoszenie bez GPS | Mieszkaniec | Wskazanie miejsca na mapie offline lub wybór punktu orientacyjnego. | P1 | 2 | | |
| UC-49 | **Ankieta SOS** (wzór: Apple SOS przez satelitę) | Mieszkaniec | Po wysłaniu SOS pojawiają się 3 duże pytania: *Co się stało? / Ile osób? / Czy ktoś jest ranny?* Odpowiedzi idą jako osobne zdarzenie uzupełniające, więc SOS nie czeka na ankietę. Zajmują kilka bitów. | MVP | 2 | 2 | Odpowiedzi widać przy incydencie w sztabie. Pominięcie ankiety nie blokuje SOS. |
=======
| UC-05 | **Wyślij SOS** | Mieszkaniec | Przytrzymanie przycisku przez 2 s (ochrona przed przypadkowym dotknięciem). Przez 5 s można cofnąć. Lokalizacja: bieżący fix GPS albo ostatnia znana pozycja z promieniem niepewności, uzupełniana później dokładniejszym fixem lub potwierdzeniem „Czy jesteś w tym miejscu?” (zob. założenie 4). Najwyższy priorytet w kolejce. | DEMO | 3 | 3,5 | W trybie samolotowym przytrzymanie 2 s tworzy podpisane zdarzenie SOS z pozycją, zapisane lokalnie i widoczne w kolejce. „Cofnij” przez 5 s usuwa je przed wysłaniem: zdarzenie trafia do kolejki synchronizacji dopiero po 5 s. Brak fixu GPS nie blokuje wysłania. Pozycja sprzed 14 min ma promień ~1,2 km. |
| UC-06 | **Zgłoś zagrożenie** | Mieszkaniec | Kategorie: pożar, zalanie, zawalenie, gaz, blokada drogi. Dwa dotknięcia („Zgłaszam” i kafelek kategorii), bez ekranu potwierdzenia i bez zdjęcia. Zamiast potwierdzenia jest „Cofnij” przez 5 s, jak przy SOS. | DEMO | 3 | 1,5 | „Zgłaszam” i dotknięcie kategorii (2 dotknięcia) zapisują zdarzenie w trybie samolotowym. „Cofnij” przez 5 s usuwa je przed wysłaniem. |
| UC-07 | Potwierdź lub zaprzecz zgłoszeniu w pobliżu | Mieszkaniec | Przyciski „też to widzę” i „już nieaktualne” przy incydentach w promieniu 500 m. Zasilają ocenę wiarygodności (UC-27). | MVP | 4 | 2 | Potwierdzenie z drugiego telefonu zmienia kolor incydentu na mapie sztabu po sync. |
| UC-08 | Zgłoś potrzebę | Mieszkaniec | Woda, leki (np. insulina), prąd do sprzętu medycznego. | P1 | 3 | | |
| UC-09 | Zaoferuj pomoc lub zasób | Mieszkaniec | Np. „mam agregat”, „mam miejsce dla 4 osób”, „mam auto terenowe”. | P1 | 3 | | |
| UC-10 | Zamknij własne zgłoszenie („jestem bezpieczny”) | Mieszkaniec | Zdarzenie zamykające. Zgłoszenie znika z listy pilnych spraw. | MVP | 3 | 0,5 | |
| UC-11 | Zgłoszenie bez GPS | Mieszkaniec | Wskazanie miejsca na mapie offline lub wybór punktu orientacyjnego. | P1 | 3 | | |
| UC-49 | **Ankieta SOS** (wzór: Apple SOS przez satelitę) | Mieszkaniec | Po wysłaniu SOS pojawiają się 3 duże pytania: *Co się stało? / Ile osób? / Czy ktoś jest ranny?* Odpowiedzi idą jako osobne zdarzenie uzupełniające, więc SOS nie czeka na ankietę. Zajmują kilka bitów. | MVP | 3 | 2 | Odpowiedzi widać przy incydencie w sztabie. Pominięcie ankiety nie blokuje SOS. |
>>>>>>> Stashed changes
| UC-50 | Poziom baterii w zgłoszeniu | System | `navigator.getBattery()` (tylko Chrome). Gdy API niedostępne, pole jest puste. | MVP | 2 | 0,5 | Sztab widzi np. „bateria 8%”. |
| — | Zdjęcie do zgłoszenia | Mieszkaniec | Nie mieści się w przepustowości QR. | P2 | 2 | | |

## C. Informacje dla mieszkańca
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-12 | **Mapa zasobów** | Mieszkaniec | Woda, punkty ładowania, schronienia, apteki, z filtrami. Leaflet + kafelki **jednej dzielnicy** (zoom 12–17) dołączone do aplikacji. Nie pobieramy masowo kafelków z serwerów OSM, bo zabrania tego ich regulamin. | DEMO | 2 | 4 | W trybie samolotowym mapa pokazuje punkty z ostatniego sync. Filtr po typie punktu działa. |
| UC-13 | Nawiguj do najbliższego punktu | Mieszkaniec | Trasa omija zgłoszone blokady i zalane ulice. | P1 | 2 | | |
| UC-14 | Odbierz komunikat sztabu | Mieszkaniec | Komunikat podpisany kluczem sztabu (UC-55), więc fałszywy komunikat zostanie odrzucony. | P1 | 1 | | |
| UC-15 | Sprawdź status zgłoszenia | Mieszkaniec | Przyjęte, ekipa w drodze, zamknięte. Status wyliczany ze zdarzeń UC-38 i UC-45. | MVP | 2 | 1 | Po sync telefon zgłaszającego pokazuje „ekipa w drodze”. |
| UC-16 | Check-in rodzinny i szukanie osoby (wzór: Japonia 171) | Mieszkaniec | „Jestem bezpieczny” z **numerem telefonu jako kluczem**. | P1 | 2 | | |
| UC-51 | **Świeżość punktów** (wzór: Ukraina, Diia) | Mieszkaniec | Każdy punkt pokazuje czas ostatniej aktualizacji od operatora, a po 6h ostrzeżenie „dane mogą być nieaktualne”. Zgłaszanie „punkt nieaktualny” przez mieszkańca: P1. | MVP | 2 | 1 | Punkt bez aktualizacji ponad 6h ma ostrzeżenie. |
| UC-54 | Pasywna mapa zasięgu | System | Telefony zapisują, gdzie ostatnio miały zasięg. | P2 | 1 | | |

## D. Synchronizacja i transport danych (rdzeń)
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-17 | **Automatyczny sync z węzłem brzegowym** | System | Wykrycie węzła uruchamia wymianę brakujących zdarzeń. Protokół: klient wysyła listę znanych `id` (albo ich hash per autor), serwer odsyła brakujące i odbiera brakujące u siebie. Wymaga HTTPS z założenia 3. | DEMO | 1 | 5 | Po podłączeniu telefonu do hotspotu laptopa brakujące zdarzenia przechodzą w obie strony w < 5 s, bez akcji użytkownika, na prawdziwym telefonie (`wss://`). |
| UC-18 | **Sync P2P przez animowany QR** | Mieszkaniec, Wolontariusz | Dwa telefony bez żadnej sieci wymieniają dane przez sekwencję kodów QR. **DEMO:** pętla klatek z nagłówkiem `(ID paczki, nr, K)`, a odbiornik zbiera brakujące numery. Kodowanie Luby Transform: P1 (zob. niżej). Odbiorca zapisuje swoją pozycję jako `PROXIMITY_FIX` nadawcy (skan wymaga odległości ~1 m). | DEMO | 2 | 5,5 | 20 zdarzeń przechodzi między dwoma telefonami w trybie samolotowym w < 30 s, także gdy skaner zgubi ok. 20% klatek. Zdarzenie z naruszonym podpisem (przełącznik deweloperski) zostaje odrzucone. |
| UC-19 | Sync przez SMS | System | Skompresowany pakiet tylko z danymi krytycznymi (`sms:` z gotową treścią). | P2 | 1 | | |
| UC-20 | Tryb kuriera (data mule) | Wolontariusz | Telefon przenosi cudze zdarzenia. W modelu zdarzeń dzieje się to automatycznie (telefon C przekazuje dalej to, co dostał od A). Potwierdzenie dostarczenia: P1. | P1 | 1 | | |
| UC-21 | **Kolejka priorytetów** | System | Kolejność SOS → medyczne → zasoby → reszta, a w obrębie kategorii starsze najpierw. Przy wąskim kanale idą tylko dane krytyczne. | DEMO | 1 | 1,5 | Test jednostkowy: przy limicie 1 KB jako pierwsze wychodzą wszystkie SOS, potem medyczne itd. |
| UC-22 | **Scalanie bez konfliktów** | System | Suma zbiorów zdarzeń (założenie 1). Zapasy jako zmiany +/−, status jako ostatni zapis wygrywa. | DEMO | 1 | 2 | Stan wody 100 l. Dwa urządzenia offline zapisują −10 l i −5 l. Po sync oba urządzenia pokazują 85 l. |
| UC-23 | Sync między węzłami (schron ↔ schron ↔ sztab) | System | Ten sam protokół co UC-17, tylko węzeł–węzeł. | P1 | 1 | | |
| UC-24 | Wygasanie danych i limit pamięci | System | Kompaktowanie starych i zamkniętych zdarzeń. | P2 | 1 | | |
| UC-25 | **Wskaźnik stanu sieci** | Wszyscy | Np. „OFFLINE • 12 czeka • sync 4 min temu”. | MVP | 1 | 1 | Licznik spada do 0 po sync. |

## E. Weryfikacja zgłoszeń
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | h | Gotowe, gdy… |
|---|---|---|---|---|---|---|---|
| UC-26 | **Deduplikacja i klastrowanie** | System | Deterministycznie, żeby każdy węzeł dostał ten sam wynik. Zgłoszenia przetwarzamy według czasu. Zgłoszenie dołącza do istniejącego incydentu tej samej kategorii, jeśli leży w promieniu 200 m od pierwszego zgłoszenia incydentu i nie później niż 30 min od ostatniego. W przeciwnym razie tworzy nowy incydent. Zgłoszenia z promieniem niepewności > 200 m nie są łączone automatycznie (założenie 4). | DEMO | 3 | 2 | Dwa zgłoszenia „zalanie” 50 m od siebie tworzą jeden incydent. Zgłoszenie „pożar” w tym samym miejscu albo „zalanie” 1 km dalej tworzy osobny. |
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
| UC-37 | **Obraz sytuacji** | Koordynator | Mapa incydentów z kolorem wiarygodności, stan punktów z prognozą. Niepewna pozycja rysowana jako okrąg zamiast pinezki. Mapa cieplna: P1. Odświeżanie przez WebSocket. | DEMO | 3 | 4,5 | Incydenty mają kolor według UC-27. Punkty pokazują prognozę z UC-33. Widok odświeża się po sync bez przeładowania strony. |
| UC-38 | Triage i przydział do ekipy | Koordynator | Zdarzenie „przydział” wiąże incydent z ekipą (lista ekip z danych startowych). | MVP | 3 | 1,5 | Przydzielony incydent pojawia się na liście ekipy po sync. |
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
| UC-46 | Tryb oszczędzania baterii | Wszyscy | Rzadszy GPS, brak animacji, ciemny motyw. | P1 | 2 | | |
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

| Pozycja | h |
|---|---|
| DEMO (12 UC, historyjki US-01…US-20) | 34 |
| Fundament spoza UC: model zdarzeń z podpisami, IndexedDB, HTTPS, dane startowe (T-01…T-03) | 5 |
| MVP w planie: UC-01 (praca offline PWA), UC-25 (pasek stanu sieci) | 2,5 |
| Integracja i testy na prawdziwych telefonach | 5 |
| Prezentacja, dokumentacja, nagranie zapasowego wideo z demo | 4,5 |
| **Razem** | **51** |
| **Dostępne:** 3 osoby × ~17 h efektywnej pracy (13:00 → 11:45, minus sen i jedzenie) | **~51** |

Plan jest na styk i **nie ma rezerwy**, więc trzymamy się punktów kontrolnych. UC-02 i UC-30 (tożsamość i weryfikacja podpisów) są w fundamencie: T-01, US-08 i US-11. UC-31 to dane startowe z T-03.

| Os. | DEMO | Fundament i MVP | Razem kodu | Integracja / prezentacja |
|---|---|---|---|---|
| 1 | UC-17, 21, 22 + US-11 (9h) | T-01, T-02 (4h), UC-25 (1h) | 14 | prowadzi integrację; prezentacja (~3h) |
| 2 | UC-05, 06, 12, 18 (14h) | — | 14 | integracja i prezentacja (~3h) |
| 3 | UC-26, 27, 32, 33, 37 (11h) | T-03 (1h), UC-01 (1,5h) | 13,5 | integracja i prezentacja (~3,5h) |

**MVP poza planem (rezerwa).** Robimy dopiero, gdy o 04:00 cały scenariusz demo działa, w tej kolejności:
1. UC-07 („też to widzę” / „już nieaktualne”, 2h): pozwala pokazać na scenie odsiany fałszywy alarm, a to przykład z kryterium innowacyjności,
2. UC-49 i UC-50 (ankieta SOS, bateria),
3. UC-10 i UC-51,
4. UC-38, 44, 45 i 15 (krok 6 demo).

**Cięcie DEMO, gdy o 22:00 jesteśmy w tyle:** US-06 (filtr mapy) → US-20 (szczegóły incydentu) → US-14 (status punktu) → uproszczenie US-03 do samej ostatniej znanej pozycji z promieniem (bez pytania i bez `LOCATION_UPDATE`).

## Punkty kontrolne
| Godzina | Musi działać | Jeśli nie działa |
|---|---|---|
| **16:00** | HTTPS na laptopie, telefon otwiera PWA i łączy się po `wss://`. Format zdarzenia ustalony. | Przechodzimy na flagę Chrome (założenie 3). Nikt nie zaczyna nowego UC, dopóki to nie działa. |
| **20:00** | Szkic prezentacji (cały zespół): problem, rozwiązanie, odniesienie do kryteriów. | Kontynuujemy, ale slajdy muszą powstać przed snem. |
| **22:00** | Zdarzenie z telefonu dociera do laptopa (UC-05 + UC-17). QR przesyła choć jedną paczkę. | Upraszczamy UC-18 do jednego statycznego kodu QR na zdarzenie. |
| **04:00** | Cały scenariusz demo (kroki 1–5) działa od początku do końca. | Rezerwa MVP odpada w całości, poprawiamy tylko DEMO. |
| **09:00** | **Zamrożenie kodu.** Od teraz tylko poprawki błędów. | Nagrywamy wideo zapasowe z działającej części. |
| **11:45** | Prezentacja wysłana. | — |

Przy 3 osobach demo kończy się na kroku 5. Krok 6 pokazujemy tylko wtedy, gdy zostanie czas na rezerwę MVP.

---

## Podsumowanie poziomów
| Poziom | UC |
|---|---|
| **DEMO** (12) | 05, 06, 12, 17, 18, 21, 22, 26, 27, 32, 33, 37 |
| **MVP** (14 + fundament) | w planie: 01, 25; w fundamencie: 02, 30, 31; rezerwa: 07, 49, 50, 10, 51, 38, 44, 45, 15 |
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
  → UC-38 przydział                         [MVP]
  → UC-44 ekipa w terenie                   [MVP]
  → UC-45 zamknięcie                        [MVP]
  → UC-15 mieszkaniec widzi „pomoc w drodze / zamknięte” [MVP]
```

## Scenariusz demo → UC
| Krok | Co pokazujemy | UC |
|---|---|---|
| 1 | Trzy telefony i laptop sztabu. Internet zostaje wyłączony. | UC-01, UC-25 |
| 2 | Telefony A i B zgłaszają „zalana ulica, ranny”. System łączy oba zgłoszenia w jeden incydent i podnosi jego wiarygodność. | UC-05, UC-06, UC-26, UC-27 |
| 3 | Telefon A przekazuje dane telefonowi C przez animowany QR. | UC-18, UC-21, UC-30 |
| 4 | Telefon C łączy się z hotspotem schronu. Mapa sztabu się zapełnia, licznik przetrwania odlicza. | UC-17, UC-37, UC-33 |
| 5 | Dwie osoby offline zmieniły ten sam stan zapasów. Po połączeniu dane scalają się bez konfliktu. | UC-32, UC-22 |
| 6 *(jeśli MVP gotowe)* | Sztab przydziela incydent ekipie, ekipa go zamyka, mieszkaniec widzi status. | UC-38, UC-44, UC-45, UC-15 |

Uwaga do kroku 2: deduplikację i wiarygodność liczy sztab, więc efekt widać dopiero po kroku 4. Na scenie mówimy o tym w kroku 2, a pokazujemy w kroku 4.
