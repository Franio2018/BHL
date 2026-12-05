# Przypadki użycia (UC): ISKRA, wersja 2

> Poprawiona wersja [USE_CASES.md](USE_CASES.md), razem z UC‑49..UC‑54 z [analizy podobnych rozwiązań](RESEARCH.md). Zmiany:
> - nowy poziom **DEMO** (to, co pokazujemy w 5 minut),
> - UC‑33 przeniesiony do MVP/DEMO,
> - UC‑15, 38, 44, 45 oznaczone w tabelach jako MVP,
> - nowe UC‑55 (zaufany klucz sztabu); UC‑51 rozszerzony o zgłaszanie nieaktualnego punktu przez mieszkańca,
> - kolumny **Os.** (osoba 1–4 z README) i **Gotowe, gdy…** (dla DEMO),
> - UC‑05: przytrzymanie zamiast kliknięcia, UC‑06: bez zdjęcia, UC‑22: bez historii zmian,
> - UC‑18: klatki QR kodowane fontanną Luby Transform, więc zgubione klatki nie blokują odbioru,
> - mapowanie scenariusza demo na UC.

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

## Osoby (z README)
| Os. | Zakres |
|---|---|
| **1** | Silnik synchronizacji: CRDT, kolejka priorytetów, WebSocket |
| **2** | Przesył przez QR i SMS, kryptografia |
| **3** | Interfejs PWA i mapa offline |
| **4** | Dashboard sztabu, deduplikacja i wiarygodność, licznik przetrwania, dokumentacja |

---

## A. Uruchomienie i tożsamość
| ID | Przypadek użycia | Aktor | Opis i ograniczenie kryzysowe | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-01 | Instalacja aplikacji do pracy offline | Wszyscy | Aplikacja i mapa trafiają do cache przy pierwszym uruchomieniu. Później działa w 100% bez sieci. | MVP | 3 | |
| UC-02 | Utworzenie tożsamości urządzenia | System | Klucz Ed25519 generowany lokalnie. Bez rejestracji i bez serwera. | MVP | 2 | |
| UC-55 | **Zaufany klucz sztabu** | System | Klucz publiczny sztabu jest wpisany na stałe w aplikację przy instalacji. Na jego podstawie telefon weryfikuje komunikaty (UC‑14) i tokeny ról (UC‑03). | MVP | 2 | |
| UC-03 | Nadanie roli (operator, sztab, ekipa) | Koordynator | Token roli podpisany kluczem sztabu (UC‑55), przekazywany kodem QR. Działa offline i nie da się go podrobić. | P1 | 2 | |
| UC-04 | Lokalny profil ICE | Mieszkaniec | Grupa krwi, przyjmowane leki, kontakt alarmowy. Opcjonalnie dołączany do SOS. | P2 | 3 | |

## B. Zgłaszanie
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-05 | **Wyślij SOS** | Mieszkaniec | Przytrzymanie przycisku przez 2 s (ochrona przed przypadkowym dotknięciem). Lokalizacja dodaje się sama, opcjonalnie liczba osób. Przez 5 s można cofnąć. Najwyższy priorytet w kolejce. | DEMO | 3 | W trybie samolotowym przytrzymanie 2 s tworzy podpisane zdarzenie SOS z GPS, zapisane lokalnie i widoczne w kolejce. Przycisk „Cofnij” przez 5 s usuwa je przed wysłaniem. |
| UC-06 | **Zgłoś zagrożenie** | Mieszkaniec | Kategorie: pożar, zalanie, zawalenie, gaz, blokada drogi. Dwa dotknięcia, bez zdjęcia (zdjęcie: P2). | DEMO | 3 | Wybór kategorii i potwierdzenie (2 dotknięcia) zapisują zdarzenie w trybie samolotowym. |
| UC-07 | Potwierdź lub zaprzecz zgłoszeniu w pobliżu | Mieszkaniec | Przyciski „też to widzę” i „już nieaktualne”. Zasilają ocenę wiarygodności (UC‑27). | MVP | 3 | |
| UC-08 | Zgłoś potrzebę | Mieszkaniec | Woda, leki (np. insulina), prąd do sprzętu medycznego. | P1 | 3 | |
| UC-09 | Zaoferuj pomoc lub zasób | Mieszkaniec | Np. „mam agregat”, „mam miejsce dla 4 osób”, „mam auto terenowe”. | P1 | 3 | |
| UC-10 | Zamknij własne zgłoszenie („jestem bezpieczny”) | Mieszkaniec | Zgłoszenie znika z listy pilnych spraw. | MVP | 3 | |
| UC-11 | Zgłoszenie bez GPS | Mieszkaniec | Wskazanie miejsca na mapie offline lub wybór punktu orientacyjnego. | P1 | 3 | |
| UC-49 | **Ankieta SOS** (wzór: Apple SOS przez satelitę) | Mieszkaniec | Po wysłaniu SOS pojawiają się 3 duże pytania do klikania: *Co się stało? / Ile osób? / Czy ktoś jest ranny?* Odpowiedzi zajmują kilka bitów zamiast tekstu, więc mieszczą się w SMS-ie, a sztab może je automatycznie posortować według pilności. | MVP | 3 | |
| UC-50 | **Poziom baterii w zgłoszeniu** | System | 1 bajt w pakiecie. Sztab widzi np. „bateria 8%”, czyli wie, że kontakt może się zaraz urwać. | MVP | 3 | |
| — | Zdjęcie do zgłoszenia | Mieszkaniec | Skompresowane zdjęcie. Przenosimy do P2, bo nie mieści się w przepustowości QR (1–3 KB/s). | P2 | 3 | |

## C. Informacje dla mieszkańca
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-12 | **Mapa zasobów** | Mieszkaniec | Woda, punkty ładowania, schronienia, apteki, z filtrami. Działa offline. | DEMO | 3 | W trybie samolotowym mapa pokazuje punkty z ostatniego sync. Filtr po typie punktu działa. |
| UC-13 | Nawiguj do najbliższego punktu | Mieszkaniec | Trasa omija zgłoszone blokady i zalane ulice. | P1 | 3 | |
| UC-14 | Odbierz komunikat sztabu | Mieszkaniec | Komunikat podpisany kluczem sztabu (UC‑55), więc fałszywy komunikat zostanie odrzucony. | MVP | 2 | |
| UC-15 | Sprawdź status zgłoszenia | Mieszkaniec | Przyjęte, ekipa w drodze, zamknięte. | MVP | 3 | |
| UC-16 | Check-in rodzinny i szukanie osoby (wzór: Japonia 171) | Mieszkaniec | „Jestem bezpieczny” z **numerem telefonu jako kluczem**. Rodzina wpisuje numer bliskiej osoby i widzi jej ostatni check-in, nawet jeśli dotarł przez kuriera albo SMS. | P1 | 3 | |
| UC-51 | **Świeżość i weryfikacja punktów** (wzór: Ukraina, Diia) | Mieszkaniec | Każdy punkt pokazuje np. „zweryfikowano przez operatora 12 min temu” albo „dane sprzed 6h, mogą być nieaktualne”. Mieszkaniec może zgłosić „punkt nieaktualny” (np. skończyła się woda, schron pełny), co działa jak UC‑07 dla zasobów i obniża wiarygodność danych punktu, dopóki operator ich nie zaktualizuje. | MVP | 3 | |
| UC-54 | Pasywna mapa zasięgu | System | Telefony zapisują, gdzie ostatnio miały zasięg GSM lub internet. Po synchronizacji powstaje mapa „gdzie podejść, żeby wysłać SMS”. | P2 | 1 | |

## D. Synchronizacja i transport danych (rdzeń)
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-17 | **Automatyczny sync z węzłem brzegowym** | System | Wykrycie hotspotu lub LAN uruchamia wymianę brakujących zdarzeń. | DEMO | 1 | Po podłączeniu telefonu do hotspotu laptopa brakujące zdarzenia przechodzą w obie strony w < 5 s, bez żadnej akcji użytkownika. Połączenie działa na prawdziwym telefonie (`wss://`). |
| UC-18 | **Sync P2P przez animowany QR** | Mieszkaniec, Wolontariusz | Dwa telefony bez żadnej sieci wymieniają dane przez sekwencję kodów QR. Klatki kodowane fontanną Luby Transform, więc zgubione klatki nie blokują odbioru (zob. niżej). | DEMO | 2 | 20 zdarzeń przechodzi między dwoma telefonami w trybie samolotowym w < 30 s, także gdy skaner zgubi ok. 20% klatek. Zdarzenie z naruszonym podpisem zostaje odrzucone. |
| UC-19 | Sync przez SMS | System | Skompresowany pakiet tylko z danymi krytycznymi. Aplikacja otwiera SMS z gotową treścią (`sms:`), użytkownik wysyła go do bramki sztabu. | P2 | 2 | |
| UC-20 | Tryb kuriera (data mule) | Wolontariusz | Telefon przenosi cudze zdarzenia. Węzeł docelowy potwierdza dostarczenie, a potwierdzenie wraca do nadawcy. | P1 | 1 | |
| UC-21 | **Kolejka priorytetów** | System | Kolejność SOS → medyczne → zasoby → reszta, a w obrębie kategorii starsze najpierw. Przy wąskim kanale idą tylko dane krytyczne. | DEMO | 1 | Test: przy limicie kanału (np. 1 KB) jako pierwsze wychodzą wszystkie SOS, potem medyczne itd. Przy kanale QR z małą liczbą klatek nie wychodzą zdarzenia z kategorii „reszta”. |
| UC-22 | **Scalanie konfliktów** | System | Równoległe edycje offline scalają się bez utraty danych. Zapasy zapisywane jako zmiany (+/−), a nie nadpisanie wartości. Historia zmian: P1. | DEMO | 1 | Stan wody 100 l. Dwa urządzenia offline zapisują −10 l i −5 l. Po synchronizacji oba urządzenia pokazują 85 l. |
| UC-23 | Sync między węzłami (schron ↔ schron ↔ sztab) | System | Wymiana danych między węzłami brzegowymi, gdy pojawi się dowolne łącze. | P1 | 1 | |
| UC-24 | Wygasanie danych i limit pamięci | System | Stare i zamknięte zdarzenia są kompaktowane, żeby nie zapchać telefonu. | P2 | 1 | |
| UC-25 | **Wskaźnik stanu sieci** | Wszyscy | Np. „OFFLINE • 12 czeka • sync 4 min temu”. | MVP | 3 | |

### Poprawka do UC-18: kodowanie Luby Transform zamiast stałej sekwencji klatek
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

## E. Weryfikacja zgłoszeń
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-26 | **Deduplikacja i klastrowanie** | System | Zgłoszenia bliskie w miejscu, czasie i kategorii łączą się w jeden incydent. | DEMO | 4 | Zgłoszenia tej samej kategorii w promieniu 200 m i w odstępie do 30 min tworzą jeden incydent. Inna kategoria lub większa odległość tworzy osobny incydent. |
| UC-27 | **Ocena wiarygodności** | System | Liczy niezależne urządzenia, bliskość zgłaszających, potwierdzenia i zaprzeczenia. | DEMO | 4 | Wynik = +1 za każde unikalne urządzenie zgłaszające lub potwierdzające, +0,5 jeśli było w promieniu 300 m, −1 za każde zaprzeczenie. ≥ 3: zweryfikowane, 1–2,5: niepewne, ≤ 0: prawdopodobny fałszywy alarm. (Progi do ustalenia.) |
| UC-28 | Ręczna weryfikacja | Koordynator | Oznaczenie zgłoszenia jako potwierdzone lub fałszywe. | P1 | 4 | |
| UC-29 | Reputacja urządzeń i wyciszanie spamu | System | Urządzenia z historią fałszywych zgłoszeń mają mniejszą wagę. | P2 | 4 | |
| UC-30 | **Weryfikacja podpisów** | System | Zdarzenia zmanipulowane lub bez podpisu są odrzucane. Podpis chroni przed manipulacją treścią. Przed sztucznym tłumem (wiele kluczy z jednego miejsca) chronią bliskość, tokeny ról i reputacja. | MVP | 2 | |

## F. Punkt lub schron (obiekt autonomiczny)
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-31 | Rejestracja punktu | Operator | Typ punktu, lokalizacja, pojemność, godziny działania. Na demo punkty mogą być wczytane z danych startowych. | MVP | 4 | |
| UC-32 | **Aktualizacja zapasów i liczby osób** | Operator | Woda, paliwo, leki, żywność, liczba osób. | DEMO | 4 | Operator zmienia stan zapasu w ≤ 3 kliknięciach. Zmiana zapisuje się jako zdarzenie +/− (UC‑22). |
| UC-33 | **Prognoza czasu przetrwania i alert** | System | Np. „paliwo na 6h”, z alertem po przekroczeniu progu. | DEMO | 4 | Prognoza = zapas ÷ (zużycie na osobę na godzinę × liczba osób), z konfigurowalnymi normami (np. woda 3 l/os./dobę). Poniżej 12 h punkt jest oznaczony na czerwono. Zmiana liczby osób od razu zmienia prognozę. |
| UC-34 | Symulacja „co jeśli” | Operator | Np. „przyjmiemy +50 osób”, „wyłączymy ogrzewanie”. | P2 | 4 | |
| UC-35 | Rejestr osób w schronie | Operator | Check-in przez QR z telefonu mieszkańca. | P2 | 4 | |
| UC-36 | Zamówienie dostawy | Operator | Zapotrzebowanie trafia do sztabu przez sync. | P1 | 4 | |

## G. Sztab kryzysowy
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-37 | **Obraz sytuacji** | Koordynator | Mapa incydentów z kolorem wiarygodności, stan punktów, mapa cieplna (mapa cieplna: P1). | DEMO | 4 | Incydenty na mapie mają kolor według UC‑27 (zielony, żółty, szary). Punkty pokazują prognozę z UC‑33. Widok odświeża się po sync bez przeładowania strony. |
| UC-38 | Triage i przydział do ekipy | Koordynator | Ustalenie pilności i przypisanie incydentu do ekipy. | MVP | 4 | |
| UC-39 | Komunikat do strefy | Koordynator | Komunikat podpisany kluczem sztabu (UC‑55) do wybranego obszaru, np. „ewakuacja ul. X”. | MVP | 4 | |
| UC-40 | Oznaczenie stref i zamkniętych dróg | Koordynator | Wpływa na trasy z UC-13. | P1 | 4 | |
| UC-41 | Planowanie dostaw | Koordynator | Punkty uszeregowane od najkrótszego prognozowanego czasu przetrwania. | P2 | 4 | |
| UC-42 | Zarządzanie uprawnieniami | Koordynator | Wydawanie i odwoływanie tokenów ról. | P1 | 2 | |
| UC-43 | Eksport raportu sytuacji | Koordynator | PDF lub JSON wygenerowany offline. | P2 | 4 | |
| UC-52 | Widok publiczny i sztabowy (wzór: Ushahidi) | System, Koordynator | Mapa mieszkańca pokazuje incydenty zanonimizowane. Szczegóły (numer telefonu, profil ICE) widzi tylko sztab. Odpowiedź na pytania o RODO. | P1 | 4 | |

## H. Ekipa terenowa
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-44 | Lista zadań offline | Ekipa | Zadania pobrane przy ostatnim sync. Zmiana statusu działa offline. | MVP | 3 | |
| UC-45 | Raport z akcji i zamknięcie incydentu | Ekipa | Zamknięcie trafia do sztabu i do mieszkańca (UC-15). | MVP | 3 | |

## I. Odporność urządzenia
| ID | Przypadek użycia | Aktor | Opis | Prio | Os. | Gotowe, gdy… |
|---|---|---|---|---|---|---|
| UC-46 | Tryb oszczędzania baterii | Wszyscy | Rzadszy GPS, brak animacji, ciemny motyw. | P1 | 3 | |
| UC-47 | Wiele języków (PL, UA, EN) | Mieszkaniec | Interfejs zrozumiały także dla osób nie mówiących po polsku. | P2 | 3 | |
| UC-48 | Backup węzła brzegowego | Operator | Eksport i odtworzenie bazy, np. z pendrive’a. | P2 | 1 | |

---

## Podsumowanie poziomów
| Poziom | UC |
|---|---|
| **DEMO** (12) | 05, 06, 12, 17, 18, 21, 22, 26, 27, 32, 33, 37 |
| **MVP** (17) | 01, 02, 07, 10, 14, 15, 25, 30, 31, 38, 39, 44, 45, 49, 50, 51, 55 |

## Główny proces od zgłoszenia do reakcji
```
UC-05 SOS (offline)                         [DEMO]
  + UC-49 ankieta + UC-50 bateria           [MVP]
  → UC-21 kolejka priorytetów               [DEMO]
  → UC-18 QR / UC-20 kurier                 [DEMO / P1]
  → UC-17 węzeł brzegowy                    [DEMO]
  → UC-26 deduplikacja + UC-27 wiarygodność [DEMO]
  → UC-37 sztab widzi incydent              [DEMO]
  → UC-38 przydział                         [MVP]
  → UC-44 ekipa w terenie                   [MVP]
  → UC-45 zamknięcie                        [MVP]
  → UC-15 mieszkaniec widzi „pomoc w drodze / zamknięte” [MVP]
```
Poziom DEMO pokrywa proces do momentu, w którym sztab widzi incydent. Pozycje MVP domykają łańcuch aż do reakcji.

## Scenariusz demo (z README) → UC
| Krok | Co pokazujemy | UC |
|---|---|---|
| 1 | Trzy telefony i laptop sztabu. Internet zostaje wyłączony. | UC‑01, UC‑25 |
| 2 | Telefony A i B zgłaszają „zalana ulica, ranny”. System łączy oba zgłoszenia w jeden incydent i podnosi jego wiarygodność. | UC‑05, UC‑06, UC‑26, UC‑27 |
| 3 | Telefon A przekazuje dane telefonowi C przez animowany QR. | UC‑18, UC‑21, UC‑30 |
| 4 | Telefon C łączy się z hotspotem schronu. Mapa sztabu się zapełnia, licznik przetrwania odlicza. | UC‑17, UC‑37, UC‑33 |
| 5 | Dwie osoby offline zmieniły ten sam stan zapasów. Po połączeniu dane scalają się bez konfliktu. | UC‑32, UC‑22 |
| 6 *(jeśli MVP gotowe)* | Sztab przydziela incydent ekipie, ekipa go zamyka, mieszkaniec widzi status. | UC‑38, UC‑44, UC‑45, UC‑15 |
