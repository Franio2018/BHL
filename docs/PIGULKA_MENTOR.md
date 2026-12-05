# ISKRA: sieć kryzysowa, która działa bez internetu

**Drużyna jjBOSS · BHL 2026 · Software: „Cyfrowa Tarcza”**

## Problem
W blackoucie albo przy powodzi pada internet i chmura. Mieszkańcy nie mają jak wezwać pomocy ani zgłosić zagrożenia. Sztab nie wie, co się dzieje, a schron nie wie, na ile starczy mu zapasów.

## Rozwiązanie w jednym zdaniu
Każdy telefon jest węzłem sieci. Zgłoszenia, SOS i stan zapasów przechodzą z ręki do ręki: przez animowany kod QR albo lokalne Wi-Fi z laptopa w schronie. Tak docierają do sztabu, nawet jeśli żaden telefon nie ma internetu.

## Jak to działa
1. **Offline-first PWA.** Każda funkcja telefonu działa w trybie samolotowym, a dane zapisują się lokalnie.
2. **Dziennik zdarzeń.** Dane to podpisane (Ed25519), niezmienne zdarzenia. Scalanie to suma zbiorów (CRDT), więc po odzyskaniu łącza nie ma konfliktów. Dwie osoby offline zmieniają ten sam stan zapasów i obie zmiany się sumują.
3. **Data mule.** Wolontariusz przenosi na telefonie cudze zgłoszenia między strefami. Usuwa je dopiero wtedy, gdy węzeł potwierdzi odbiór.
4. **Priorytety przy wąskim łączu.** Kolejność: SOS → medyczne → zasoby → reszta.
5. **Weryfikacja zgłoszeń.** Zgłoszenia bliskie w czasie i miejscu łączą się w jeden incydent. Incydent dostaje wskaźnik wiarygodności: zweryfikowany, niepewny albo fałszywy alarm.
6. **Licznik przetrwania schronu.** Np. „woda na 14 h, paliwo na 6 h”. Poniżej 12 h punkt robi się czerwony.

**Pokrywamy 3 z 4 wyzwań z treści zadania:** lokalną koordynację zasobów, weryfikację zagrożeń i czas przetrwania obiektu.

## Interfejs pod stres
Trzy duże przyciski: SOS, Zgłaszam, Gdzie woda/prąd/schron. SOS wysyła się przytrzymaniem przez 2 s, a zgłoszenie zagrożenia to 2 dotknięcia. Zamiast okienka „czy na pewno?” przez 5 s widać przycisk „Cofnij”. Ciemne tło i wysoki kontrast.

## Demo (3 telefony + laptop, internet wyłączony)
1. Telefony A i B zgłaszają „Zalanie”, B dodaje „Są ranni”. Powstaje jeden incydent medyczny o wyższej wiarygodności.
2. A przekazuje dane do C animowanym QR, bez żadnej sieci.
3. C łączy się z hotspotem schronu. Mapa sztabu się zapełnia, a licznik przetrwania zaczyna odliczać.
4. Dwie zmiany zapasów zrobione offline scalają się bez konfliktu.

## Technologie
TypeScript, React + Vite (PWA), IndexedDB (Dexie), Leaflet z mapą offline, Node + WebSocket po HTTPS (mkcert) na laptopie, SQLite, `@noble/ed25519`.

## Zakres
Robimy poziom DEMO (12 przypadków użycia) plus pracę offline i pasek stanu sieci. Przydział zadań ekipom i ankieta SOS to rezerwa, jeśli starczy czasu. SMS, sync między schronami i nawigację z omijaniem blokad zostawiamy na plany rozwoju.

## Pytania do mentora
- Czy QR + Wi-Fi z laptopa przekonuje jako „brak internetu”, czy jury będzie oczekiwać czegoś więcej (np. SMS)?
- Czy wskaźnik wiarygodności bez reputacji użytkowników wystarczy? Wiemy, że nie chroni przed sztucznym tłumem (Sybil).
- Czy zakres jest realny na 24 h, czy coś wyciąć wcześniej?
