# Przypadki użycia (UC): ISKRA

## Aktorzy
| Aktor | Opis |
|---|---|
| **Mieszkaniec** | Osoba poszkodowana lub świadek zdarzenia. Ma tylko telefon, często bez sieci. |
| **Wolontariusz (kurier)** | Przemieszcza się między strefami i jego telefon fizycznie przenosi dane (data mule). |
| **Operator punktu** | Prowadzi schron, punkt wody lub punkt ładowania. Pracuje na laptopie, który jest węzłem brzegowym. |
| **Koordynator sztabu** | Ma obraz sytuacji, ocenia pilność zgłoszeń, przydziela zadania, wysyła komunikaty. |
| **Ekipa terenowa** | Służby lub ekipa techniczna wykonująca zadania. |
| **System** | Procesy automatyczne: synchronizacja, deduplikacja, ocena wiarygodności, prognozy. |

Priorytety: **MVP** to rzeczy do zrobienia na hackathon, **P1** to rozszerzenia, jeśli starczy czasu, **P2** to wizja wdrożenia.

---

## A. Uruchomienie i tożsamość
| ID | Przypadek użycia | Aktor | Opis i ograniczenie kryzysowe | Prio |
|---|---|---|---|---|
| UC-01 | Instalacja aplikacji do pracy offline | Wszyscy | Aplikacja i mapa trafiają do cache przy pierwszym uruchomieniu. Później działa w 100% bez sieci. | MVP |
| UC-02 | Utworzenie tożsamości urządzenia | System | Klucz Ed25519 generowany lokalnie. Bez rejestracji i bez serwera. | MVP |
| UC-03 | Nadanie roli (operator, sztab, ekipa) | Koordynator | Podpisany token roli przekazywany kodem QR. Działa offline i nie da się go podrobić. | P1 |
| UC-04 | Lokalny profil ICE | Mieszkaniec | Grupa krwi, przyjmowane leki, kontakt alarmowy. Opcjonalnie dołączany do SOS. | P2 |

## B. Zgłaszanie
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-05 | **Wyślij SOS** | Mieszkaniec | Jedno kliknięcie. Lokalizacja dodaje się sama, opcjonalnie liczba osób. Najwyższy priorytet w kolejce. | MVP |
| UC-06 | Zgłoś zagrożenie | Mieszkaniec | Kategorie: pożar, zalanie, zawalenie, gaz, blokada drogi. Dwa kliknięcia, opcjonalnie skompresowane zdjęcie. | MVP |
| UC-07 | Potwierdź lub zaprzecz zgłoszeniu w pobliżu | Mieszkaniec | Przyciski „też to widzę” i „już nieaktualne”. Zasilają ocenę wiarygodności. | MVP |
| UC-08 | Zgłoś potrzebę | Mieszkaniec | Woda, leki (np. insulina), prąd do sprzętu medycznego. | P1 |
| UC-09 | Zaoferuj pomoc lub zasób | Mieszkaniec | Np. „mam agregat”, „mam miejsce dla 4 osób”, „mam auto terenowe”. | P1 |
| UC-10 | Zamknij własne zgłoszenie („jestem bezpieczny”) | Mieszkaniec | Zgłoszenie znika z listy pilnych spraw. | MVP |
| UC-11 | Zgłoszenie bez GPS | Mieszkaniec | Wskazanie miejsca na mapie offline lub wybór punktu orientacyjnego. | P1 |
| UC-49 | **Ankieta SOS** (wzór: Apple SOS przez satelitę) | Mieszkaniec | Po kliknięciu SOS pojawiają się 3 duże pytania do klikania: *Co się stało? / Ile osób? / Czy ktoś jest ranny?* Odpowiedzi zajmują kilka bitów zamiast tekstu, więc mieszczą się w SMS-ie, a sztab może je automatycznie posortować według pilności. | MVP |
| UC-50 | **Poziom baterii w zgłoszeniu** | System | 1 bajt w pakiecie. Sztab widzi np. „bateria 8%”, czyli wie, że kontakt może się zaraz urwać. | MVP |

## C. Informacje dla mieszkańca
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-12 | **Mapa zasobów** | Mieszkaniec | Woda, punkty ładowania, schronienia, apteki, z filtrami. Działa offline. | MVP |
| UC-13 | Nawiguj do najbliższego punktu | Mieszkaniec | Trasa omija zgłoszone blokady i zalane ulice. | P1 |
| UC-14 | Odbierz komunikat sztabu | Mieszkaniec | Komunikat podpisany kluczem sztabu, więc fałszywy komunikat zostanie odrzucony. | MVP |
| UC-15 | Sprawdź status zgłoszenia | Mieszkaniec | Przyjęte, ekipa w drodze, zamknięte. | P1 |
| UC-16 | Check-in rodzinny i szukanie osoby (wzór: Japonia 171) | Mieszkaniec | „Jestem bezpieczny” z **numerem telefonu jako kluczem**. Rodzina wpisuje numer bliskiej osoby i widzi jej ostatni check-in, nawet jeśli dotarł przez kuriera albo SMS. | P1 |
| UC-51 | **Świeżość i weryfikacja punktów** (wzór: Ukraina, Diia) | Mieszkaniec | Każdy punkt pokazuje np. „zweryfikowano przez operatora 12 min temu” albo „dane sprzed 6h, mogą być nieaktualne”. Ludzie nie idą do punktu, który już nie działa. | MVP |
| UC-54 | Pasywna mapa zasięgu | System | Telefony zapisują, gdzie ostatnio miały zasięg GSM lub internet. Po synchronizacji powstaje mapa „gdzie podejść, żeby wysłać SMS”. | P2 |

## D. Synchronizacja i transport danych (rdzeń)
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-17 | **Automatyczny sync z węzłem brzegowym** | System | Wykrycie hotspotu lub LAN uruchamia wymianę brakujących zdarzeń. | MVP |
| UC-18 | **Sync P2P przez animowany QR** | Mieszkaniec, Wolontariusz | Dwa telefony bez żadnej sieci wymieniają dane przez sekwencję kodów QR. Klatki kodowane fontanną Luby Transform, więc zgubione klatki nie blokują odbioru (zob. niżej). | MVP |
| UC-19 | Sync przez SMS | System | Skompresowany pakiet tylko z danymi krytycznymi, wysyłany do bramki SMS sztabu. | P2 |
| UC-20 | Tryb kuriera (data mule) | Wolontariusz | Telefon przenosi cudze zdarzenia. Węzeł docelowy potwierdza dostarczenie, a potwierdzenie wraca do nadawcy. | P1 |
| UC-21 | **Kolejka priorytetów** | System | Kolejność SOS → medyczne → zasoby → reszta, a w obrębie kategorii starsze najpierw. Przy wąskim kanale idą tylko dane krytyczne. | MVP |
| UC-22 | **Scalanie konfliktów** | System | CRDT scala równoległe edycje offline. Widoczna historia zmian. | MVP |
| UC-23 | Sync między węzłami (schron ↔ schron ↔ sztab) | System | Wymiana danych między węzłami brzegowymi, gdy pojawi się dowolne łącze. | P1 |
| UC-24 | Wygasanie danych i limit pamięci | System | Stare i zamknięte zdarzenia są kompaktowane, żeby nie zapchać telefonu. | P2 |
| UC-25 | **Wskaźnik stanu sieci** | Wszyscy | Np. „OFFLINE • 12 czeka • sync 4 min temu”. | MVP |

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
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-26 | **Deduplikacja i klastrowanie** | System | Zgłoszenia bliskie w miejscu, czasie i kategorii łączą się w jeden incydent. | MVP |
| UC-27 | **Ocena wiarygodności** | System | Liczy niezależne urządzenia, bliskość zgłaszających, potwierdzenia i zaprzeczenia. | MVP |
| UC-28 | Ręczna weryfikacja | Koordynator | Oznaczenie zgłoszenia jako potwierdzone lub fałszywe. | P1 |
| UC-29 | Reputacja urządzeń i wyciszanie spamu | System | Urządzenia z historią fałszywych zgłoszeń mają mniejszą wagę. | P2 |
| UC-30 | **Weryfikacja podpisów** | System | Zdarzenia zmanipulowane lub bez podpisu są odrzucane. | MVP |

## F. Punkt lub schron (obiekt autonomiczny)
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-31 | **Rejestracja punktu** | Operator | Typ punktu, lokalizacja, pojemność, godziny działania. | MVP |
| UC-32 | **Aktualizacja zapasów i liczby osób** | Operator | Woda, paliwo, leki, żywność, liczba osób. | MVP |
| UC-33 | Prognoza czasu przetrwania i alert | System | Np. „paliwo na 6h”, z alertem po przekroczeniu progu. | P1 |
| UC-34 | Symulacja „co jeśli” | Operator | Np. „przyjmiemy +50 osób”, „wyłączymy ogrzewanie”. | P2 |
| UC-35 | Rejestr osób w schronie | Operator | Check-in przez QR z telefonu mieszkańca. | P2 |
| UC-36 | Zamówienie dostawy | Operator | Zapotrzebowanie trafia do sztabu przez sync. | P1 |

## G. Sztab kryzysowy
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-37 | **Obraz sytuacji** | Koordynator | Mapa incydentów z kolorem wiarygodności, stan punktów, mapa cieplna. | MVP |
| UC-38 | Triage i przydział do ekipy | Koordynator | Ustalenie pilności i przypisanie incydentu do ekipy. | P1 |
| UC-39 | **Komunikat do strefy** | Koordynator | Podpisany komunikat do wybranego obszaru, np. „ewakuacja ul. X”. | MVP |
| UC-40 | Oznaczenie stref i zamkniętych dróg | Koordynator | Wpływa na trasy z UC-13. | P1 |
| UC-41 | Planowanie dostaw | Koordynator | Punkty uszeregowane od najkrótszego prognozowanego czasu przetrwania. | P2 |
| UC-42 | Zarządzanie uprawnieniami | Koordynator | Wydawanie i odwoływanie tokenów ról. | P1 |
| UC-43 | Eksport raportu sytuacji | Koordynator | PDF lub JSON wygenerowany offline. | P2 |
| UC-52 | Widok publiczny i sztabowy (wzór: Ushahidi) | System, Koordynator | Mapa mieszkańca pokazuje incydenty zanonimizowane. Szczegóły (numer telefonu, profil ICE) widzi tylko sztab. Odpowiedź na pytania o RODO. | P1 |

## H. Ekipa terenowa
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-44 | Lista zadań offline | Ekipa | Zadania pobrane przy ostatnim sync. Zmiana statusu działa offline. | P1 |
| UC-45 | Raport z akcji i zamknięcie incydentu | Ekipa | Zamknięcie trafia do sztabu i do mieszkańca (UC-15). | P1 |

## I. Odporność urządzenia
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-46 | Tryb oszczędzania baterii | Wszyscy | Rzadszy GPS, brak animacji, ciemny motyw. | P1 |
| UC-47 | Wiele języków (PL, UA, EN) | Mieszkaniec | Interfejs zrozumiały także dla osób nie mówiących po polsku. | P2 |
| UC-48 | Backup węzła brzegowego | Operator | Eksport i odtworzenie bazy, np. z pendrive’a. | P2 |

---

## Lista MVP
UC-01, UC-02, UC-05, UC-06, UC-07, UC-10, UC-12, UC-14, UC-17, UC-18, UC-21, UC-22, UC-25, UC-26, UC-27, UC-30, UC-31, UC-32, UC-37, UC-39, UC-49, UC-50, UC-51, oraz UC-38, UC-44, UC-45 i UC-15 dobrane z P1, żeby zamknąć łańcuch od zgłoszenia do reakcji (razem 27).

UC-49…UC-52 i UC-54 wynikają z analizy podobnych rozwiązań (UC-53, transport LoRa, został usunięty: brak sprzętu i czasu): [RESEARCH.md](RESEARCH.md).

## Główny proces od zgłoszenia do reakcji
```
UC-05 SOS + UC-49 ankieta + UC-50 bateria (offline)
  → UC-21 kolejka priorytetów
  → UC-18 QR / UC-20 kurier
  → UC-17 węzeł brzegowy
  → UC-26 deduplikacja + UC-27 wiarygodność
  → UC-37 sztab widzi incydent
  → UC-38 przydział
  → UC-44 ekipa w terenie
  → UC-45 zamknięcie
  → UC-15 mieszkaniec widzi „pomoc w drodze / zamknięte”
```
Żeby na demo zamknąć cały łańcuch, do MVP dobieramy trzy pozycje oznaczone jako P1: **UC-38, UC-44/45 i UC-15**.
