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

## C. Informacje dla mieszkańca
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-12 | **Mapa zasobów** | Mieszkaniec | Woda, punkty ładowania, schronienia, apteki, z filtrami. Działa offline. | MVP |
| UC-13 | Nawiguj do najbliższego punktu | Mieszkaniec | Trasa omija zgłoszone blokady i zalane ulice. | P1 |
| UC-14 | Odbierz komunikat sztabu | Mieszkaniec | Komunikat podpisany kluczem sztabu, więc fałszywy komunikat zostanie odrzucony. | MVP |
| UC-15 | Sprawdź status zgłoszenia | Mieszkaniec | Przyjęte, ekipa w drodze, zamknięte. | P1 |
| UC-16 | Check-in rodzinny i szukanie osoby | Mieszkaniec | „Jestem bezpieczny” widoczne dla bliskich, wyszukiwanie osób w schronach. | P2 |

## D. Synchronizacja i transport danych (rdzeń)
| ID | Przypadek użycia | Aktor | Opis | Prio |
|---|---|---|---|---|
| UC-17 | **Automatyczny sync z węzłem brzegowym** | System | Wykrycie hotspotu lub LAN uruchamia wymianę brakujących zdarzeń. | MVP |
| UC-18 | **Sync P2P przez animowany QR** | Mieszkaniec, Wolontariusz | Dwa telefony bez żadnej sieci wymieniają dane przez sekwencję kodów QR. | MVP |
| UC-19 | Sync przez SMS | System | Skompresowany pakiet tylko z danymi krytycznymi, wysyłany do bramki SMS sztabu. | P2 |
| UC-20 | Tryb kuriera (data mule) | Wolontariusz | Telefon przenosi cudze zdarzenia. Węzeł docelowy potwierdza dostarczenie, a potwierdzenie wraca do nadawcy. | P1 |
| UC-21 | **Kolejka priorytetów** | System | Kolejność SOS → medyczne → zasoby → reszta, a w obrębie kategorii starsze najpierw. Przy wąskim kanale idą tylko dane krytyczne. | MVP |
| UC-22 | **Scalanie konfliktów** | System | CRDT scala równoległe edycje offline. Widoczna historia zmian. | MVP |
| UC-23 | Sync między węzłami (schron ↔ schron ↔ sztab) | System | Wymiana danych między węzłami brzegowymi, gdy pojawi się dowolne łącze. | P1 |
| UC-24 | Wygasanie danych i limit pamięci | System | Stare i zamknięte zdarzenia są kompaktowane, żeby nie zapchać telefonu. | P2 |
| UC-25 | **Wskaźnik stanu sieci** | Wszyscy | Np. „OFFLINE • 12 czeka • sync 4 min temu”. | MVP |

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

## Główny proces od zgłoszenia do reakcji
```
UC-05 SOS (offline)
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
