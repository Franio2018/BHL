# ISKRA w pigułce (dla mentora)

**Drużyna jjBOSS · BHL 2026 · Software: „Cyfrowa Tarcza”**

## 1. Sytuacja, od której zaczynamy
Miasto zalewa powódź albo trwa blackout. Nie ma prądu, maszty komórkowe padły, internetu nie ma. Ludzie mają jednak naładowane telefony, a w punkcie pomocy stoi laptop z agregatem. Takim punktem może być schron, szpital polowy, kampus albo punkt poboru wody.

Trzech uczestników ma wtedy problem:
- **Mieszkaniec** widzi zalaną ulicę albo jest ranny i nie ma jak dać znać. Nie wie też, gdzie jest najbliższa woda, prąd, leki albo bezpieczne schronienie.
- **Sztab kryzysowy** nie wie, gdzie jest najgorzej, a pojedyncze zgłoszenia mogą być zdublowane albo fałszywe.
- **Obiekt odcięty od świata** (schron, szpital polowy, kampus) nie wie, na ile godzin starczy mu wody, energii i paliwa.

## 2. Nasz pomysł w jednym zdaniu
Skoro nie ma internetu, **informację niosą same telefony i ludzie**: zgłoszenie przechodzi z telefonu na telefon, aż trafi do laptopa w najbliższym punkcie pomocy, który pełni rolę lokalnego centrum.

## 3. Droga jednego zgłoszenia (tu widać, jak wszystko się łączy)
1. **Zgłoszenie.** Pani Anna widzi zalaną ulicę. Otwiera ISKRĘ, dotyka „Zgłaszam”, potem „Zalanie”. To dwa dotknięcia. Telefon zapisuje zgłoszenie u siebie, z pozycją GPS. Internet nie jest potrzebny.
2. **Przekazanie z ręki do ręki.** Telefon Anny nie ma zasięgu. Obok przechodzi wolontariusz Bartek. Anna pokazuje mu na ekranie animowany kod QR, Bartek skanuje go swoim telefonem i od tej chwili nosi jej zgłoszenie w kieszeni.
3. **Dotarcie do punktu pomocy.** Bartek dochodzi do schronu (albo szpitala polowego). Jego telefon sam łączy się z Wi-Fi laptopa (lokalna sieć, bez internetu) i oddaje wszystkie zgłoszenia, które niesie: swoje i cudze. Kasuje je dopiero, gdy laptop potwierdzi, że je ma.
4. **Porządkowanie w sztabie.** Laptop widzi, że trzy osoby zgłosiły zalanie w tym samym miejscu w ciągu kilku minut. Łączy je w **jeden incydent** zamiast trzech kropek na mapie. Im więcej niezależnych osób to zgłosiło, tym bardziej incydent jest wiarygodny. Mapa pokazuje: *pewne / niepewne / prawdopodobnie fałszywy alarm*.
5. **Najpierw to, co ratuje życie.** Jeśli ktoś dodał „Są ranni”, incydent staje się medyczny. Gdy kanał jest wąski (np. kilka klatek QR), telefon wysyła najpierw SOS, potem sprawy medyczne, a dopiero na końcu resztę.
6. **Mapa zasobów dla mieszkańców.** Ta sama mapa pokazuje mieszkańcom punkty wody, agregatów, leków i bezpiecznych schronień, z datą ostatniej aktualizacji. Dane starsze niż 6 h mają ostrzeżenie, że mogą być nieaktualne.
7. **Odcięty obiekt liczy, ile wytrzyma.** Obsługa schronu, szpitala polowego albo kampusu wpisuje zapasy i liczbę osób. Sztab widzi np. „woda na 14 h, paliwo do agregatu na 6 h”. Gdy zostaje mniej niż 12 h, punkt robi się czerwony i wiadomo, dokąd najpierw wysłać dostawę.

## 4. Dlaczego nic się nie gubi ani nie nadpisuje
Każde zgłoszenie to osobny wpis, którego nikt nie edytuje. Można tylko dopisać nowy. Gdy dwa telefony się spotykają, po prostu wymieniają brakujące wpisy. Dzięki temu:
- kolejność i powtórki nie mają znaczenia: to samo zgłoszenie dostarczone dwa razy liczy się raz,
- dwie osoby, które offline zmieniły stan zapasów (jedna „+10 butelek”, druga „−5”), po połączeniu dostają poprawny wynik **+5**, a nie wersję tego, kto zsynchronizował się ostatni,
- każdy wpis jest podpisany cyfrowo przez telefon autora, więc nikt po drodze nie podrobi ani nie zmieni cudzego zgłoszenia.

## 5. Interfejs dla kogoś w stresie
Na ekranie głównym są tylko trzy duże przyciski: **POTRZEBUJĘ POMOCY**, **ZGŁASZAM**, **GDZIE JEST WODA / PRĄD / SCHRONIENIE**. SOS wysyła się przytrzymaniem przez 2 sekundy, żeby nie zadziałał przypadkiem. Nie ma pytań „czy na pewno?”, zamiast tego przez 5 sekund można nacisnąć „Cofnij”. Ciemne tło, duży kontrast, duże przyciski.

## 6. Co pokażemy na demo
Trzy telefony i laptop, internet wyłączony na oczach jury:
1. Telefony A i B zgłaszają zalanie, B dodaje „Są ranni”. Sztab dostanie z tego **jeden** incydent medyczny, a nie dwa.
2. Telefon A wysyła SOS, a potem przekazuje swoje dane telefonowi C kodem QR, bez żadnej sieci. SOS idzie jako pierwsze.
3. C wchodzi do zasięgu Wi-Fi punktu pomocy. Mapa sztabu się zapełnia, a licznik przetrwania obiektu (w demo: schronu) zaczyna odliczać.
4. Dwie osoby zmieniły offline ten sam stan zapasów. Po połączeniu wynik jest poprawny i nikt nic nie stracił.

## 7. Jak to się ma do zadania
Zadanie podsuwa cztery wyzwania. Nasz jeden przepływ obejmuje trzy z nich:

| Wyzwanie z zadania | Jak to robi ISKRA |
|---|---|
| Lokalna koordynacja zasobów i pomocy sąsiedzkiej (offline-first): mapa wody, agregatów, leków, bezpiecznych schronień | Mapa zasobów z datą aktualizacji, działa offline; mieszkańcy i służby dopisują i aktualizują punkty |
| Weryfikacja zagrożeń: duplikaty, fałszywe alarmy, obraz sytuacji dla sztabu | Łączenie zgłoszeń w incydenty, wskaźnik wiarygodności, mapa sztabu |
| Czas przetrwania odciętego obiektu (np. szpitala polowego lub kampusu) | Licznik przetrwania z zapasów wody, żywności i paliwa; ten sam dla schronu, szpitala polowego i kampusu |

Czwarte wyzwanie (dyspozytornia floty i trasy ekip) dotykamy tylko priorytetami zgłoszeń; przydział ekipom jest w rezerwie. Wszystko działa offline, z naciskiem na mały transfer i priorytety.

## 8. Czego świadomie nie robimy w 24 h
SMS-ów, synchronizacji między kilkoma schronami, nawigacji z omijaniem zalanych ulic i reputacji użytkowników. To są plany rozwoju.

## 9. Technologie (w skrócie)
Aplikacja webowa instalowana na telefonie (PWA: React, TypeScript) z lokalną bazą w przeglądarce i mapą offline. Na laptopie: serwer Node.js z bazą SQLite, połączony z telefonami przez Wi-Fi. Podpisy cyfrowe Ed25519.

## 10. O co chcemy zapytać
- Czy przekazywanie przez QR i Wi-Fi punktu pomocy przekonuje jako „działa bez internetu”, czy jury będzie oczekiwać czegoś więcej (np. SMS)?
- Czy liczenie wiarygodności po liczbie niezależnych zgłoszeń wystarczy? Wiemy, że ktoś z wieloma telefonami mógłby to oszukać.
- Czy zakres jest realny na 24 h, czy coś wyciąć wcześniej?
