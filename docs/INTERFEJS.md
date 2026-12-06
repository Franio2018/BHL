# Interfejs

> Ekrany telefonu i dashboardu. Zasady: ciemne tło, wysoki kontrast, elementy dotykowe ≥ 48 px, tekst ≥ 16 px, bez zbędnych animacji, bez wolnego tekstu tam, gdzie wystarczy przycisk. Teksty w interfejsie po polsku, kody w danych po angielsku.

## Makiety
Grafiki w [makiety/](makiety/) pokazują układ i teksty ekranów z tego dokumentu. Przy sprzeczności wygrywa tekst dokumentu.

**Wzorzec stylu to ekrany 01–07** (od Głównej do Zgłoszono): granatowe tło, zaokrąglone karty z cienką obwódką, czerwony SOS z poświatą, pełne kolorowe ikony, duże przyciski. Ekrany 08–11 pokazują tylko układ i treść. Rysuj je w stylu ekranów 01–07, a nie dokładnie tak, jak wyglądają na grafikach.

| Nr | Ekran | Punkt |
|---|---|---|
| 01 | [Główna](makiety/01-glowna.webp) | 2 |
| 02 | [Odliczanie „Cofnij”](makiety/02-odliczanie.webp) | 3.2 |
| 03 | [Ankieta SOS](makiety/03-ankieta-sos.webp) | 3.3 |
| 04 | [SOS nadawane](makiety/04-sos-nadawane.webp) | 3.4 |
| 05 | [Ekipa w drodze](makiety/05-ekipa-w-drodze.webp) | 3.6 |
| 06 | [Zgłaszam: kategorie](makiety/06-zglaszam-kategorie.webp) | 4.1 |
| 07 | [Zgłoszono + Są ranni](makiety/07-zgloszono.webp) | 4.2–4.3 |
| 08 | [Mapa](makiety/08-mapa.webp) | 5 |
| 09 | [Łączność (szczegóły paska sieci)](makiety/09-lacznosc.webp) | 6 |
| 10 | [Moje](makiety/10-moje.webp) | 4.4 |
| 11 | [Ustawienia i role](makiety/11-ustawienia.webp) | 7 |

Dolny pasek ma cztery zakładki: Główna · Mapa · Moje · Łączność. Ustawienia otwiera ⚙ na ekranie głównym.

Znane odstępstwa grafik od dokumentu (w kodzie robimy według dokumentu):
- 03: „Wyciek gazu” ma ikonę dystrybutora, a powinien mieć butlę jak na 06.
- 04: tytuł w górnym pasku powtarza nagłówek karty. W pasku wystarczy „SOS”.
- 08: niepewny incydent („?”) ma mieć znaczek ❔, nie ✅, i okrąg niepewności wokół siebie, nie wokół SOS.
- 09: zielona ścieżka ma iść Ty → Urządzenie 2 → Sztab, nie z „Ty” prosto do Sztabu.
- 10: „Zawalenie” ma szarą ikonę, a powinno mieć pomarańczową jak na 06.
- 11: ikona „Operator punktu” (słuchawki) do zmiany, np. na skrzynkę lub magazyn.
- Brak grafiki dla ekranu „Pozycja nieznana” (3.7) i pierwszego uruchomienia (1).

## 1. Pierwsze uruchomienie
1. Jedno zdanie: „ISKRA przekazuje zgłoszenia między telefonami bez internetu. Twój telefon pomaga innym, nawet gdy leży w kieszeni.”
2. Zgody po kolei, każda z jednym zdaniem „po co”:
   - **Urządzenia w pobliżu / Bluetooth:** „żeby twoje zgłoszenie samo dotarło do ludzi obok”,
   - **Lokalizacja:** „żeby pomoc wiedziała, gdzie jesteś”,
   - **Powiadomienia:** „żeby ISKRA mogła działać w tle”,
   - **Bez optymalizacji baterii:** „żeby telefon nie wyłączał ISKRY” (na Samsungu dodatkowo instrukcja „Aplikacje nigdy nieusypiane”),
   - **SMS (opcjonalnie):** „żeby wysłać SOS SMS-em, gdy w pobliżu nie ma nikogo”.
3. Ekran główny. Bez rejestracji: klucz urządzenia powstaje sam.

## 2. Ekran główny

```
┌──────────────────────────────────┐
│ 📡 3 telefony obok · czeka na     │  ← pasek sieci (pkt 6)
│ sztab: 1 SOS · sztab: 14 min temu │
├──────────────────────────────────┤
│                                  │
│      🆘 POTRZEBUJĘ POMOCY         │  ← największy, czerwony,
│    dla ciebie lub osoby obok     │     przytrzymaj 2 s
│                                  │
├──────────────────────────────────┤
│         ⚠️ ZGŁASZAM               │  ← pomarańczowy, ≥ 64 px
├──────────────────────────────────┤
│  🗺️ WODA / PRĄD / SCHRONIENIE     │  ← niebieski → mapa, ≥ 64 px
├──────────────────────────────────┤
│  📞 112        ⚙                  │
└──────────────────────────────────┘
```

**Zasada trzech pytań:** *ja* jestem w niebezpieczeństwie → SOS; *widzę* zagrożenie → Zgłaszam; *szukam* pomocy → mapa.

**Całość mieści się bez przewijania**, także na małym telefonie (Galaxy A3, ~360×616 dp). SOS bierze miejsce, które zostaje po pozostałych przyciskach. Na niskim ekranie znika podpis pod SOS i dolny rząd, a 📞 112 przechodzi do karty sieci (decyzja z 6.12, PR #74; wcześniej „Zgłaszam” i „Woda” po ≥ 25% ekranu, co na A3 zostawiało za mało miejsca na SOS).

## 3. SOS
1. Przytrzymanie 2 s (pierścień postępu, wibracja na końcu).
2. Ekran „Cofnij (5)” przez 5 s. Nic nie wychodzi z telefonu, dopóki trwa odliczanie. Krótka wibracja co sekundę (4, 3, 2, 1), tylko przy SOS. „Cofnij” widoczny bez przewijania.
3. Po 5 s ankieta, trzy duże pytania, każde można pominąć: *Co się stało?* (kafelki) / *Ile osób?* (1, 2, 3–5, 6+) / *Czy ktoś jest ranny?* (Tak / Nie). Odpowiedzi idą jako osobne `SURVEY`, SOS na nie nie czeka.
4. **Ekran czekania** (zostaje, dopóki nie przyjdzie potwierdzenie):

```
┌──────────────────────────────────┐
│  🆘 TWOJE SOS JEST NADAWANE        │
│                                  │
│  📡 Telefony obok      0          │
│  🌐 Węzeł / internet   brak       │
│  📻 LoRa               brak modułu│
│  ✉️ SMS                wysłano 1×  │
│  🔦 Latarnia           nadaje     │
│                                  │
│  Twoja pozycja dla 112:          │
│  52.21850 N  20.99001 E  ±20 m   │
│  (sprzed 3 min)                  │
│                                  │
│  [ 📞 Zadzwoń 112 ]               │
│  [ Jestem bezpieczny ]           │
└──────────────────────────────────┘
```

5. Po potwierdzeniu: **„✓ Sztab otrzymał twoje SOS (14:02). Zostań na miejscu, jeśli możesz.”**
6. Po przydziale ekipy (`ASSIGN`) ekran czekania zmienia się na zielony nagłówek, z wibracją i powiadomieniem nawet przy zgaszonym ekranie:

```
┌──────────────────────────────────┐
│  🚑 EKIPA W DRODZE                │
│  OSP Ekipa 1 · wysłana 14:07      │
│                                  │
│  Zostań na miejscu, jeśli możesz. │
│  Twoja pozycja dla ekipy i 112:  │
│  52.21850 N  20.99001 E  ±20 m   │
│                                  │
│  [ 📞 Zadzwoń 112 ]               │
│  [ Jestem bezpieczny ]           │
└──────────────────────────────────┘
```
7. Bez fixu GPS SOS i tak wychodzi (`noLocation`). Gdy fix się pojawi, telefon dosyła `LOCATION_UPDATE`.

## 4. Zgłaszam
1. „Zgłaszam” → siatka 2×3:
```
🔥 Pożar         🌊 Zalanie          🏚️ Zawalenie
☣️ Wyciek gazu   🚧 Blokada drogi    🚗 Wypadek
```
2. Dotknięcie kafelka zapisuje zgłoszenie od razu. Ekran: „✓ Zgłoszono: Wypadek” + duży przycisk **🩹 SĄ RANNI** + „Cofnij (5)”.
3. Jeśli w pobliżu (≤ 200 m, to samo okno czasu) jest już takie zgłoszenie w torbie albo migawce: „To zdarzenie już zgłoszono (2 osoby). Twoje zgłoszenie je potwierdza.”
4. Status zgłoszenia na liście „Moje”: „czeka · przekazano 3 telefonom” → „✓ dotarło do sztabu 14:05” → „🚑 ekipa w drodze 14:07”.

## 5. Mapa
- Leaflet. Na start ciemne tło z siatką i skalą (bez podkładu), potem kafelki jednej dzielnicy w aplikacji (PMTiles), gdy będzie czas.
- Punkty (woda, prąd, schronienie, apteka) z filtrami, kolorem prognozy i wiekiem danych („sprzed 7 h, mogą być nieaktualne”).
- Incydenty z ikoną wiarygodności (✅ zweryfikowane, ❔ niepewne, ⚠️ fałszywy alarm) i liczbą zgłoszeń. Niepewna pozycja jako okrąg.
- Zdarzenia z torby, których sztab jeszcze nie ma, mają znaczek „📡 z sieci telefonów”.
- Lista „W pobliżu”: przy punkcie odległość od ostatniej pozycji telefonu („350 m od ciebie”, „1,2 km od ciebie”); bez pozycji bez odległości.

## 6. Pasek sieci
Jedna linia, zawsze widoczna:

| Stan | Tekst |
|---|---|
| Węzeł osiągalny | `🌐 połączono ze sztabem · wszystko dostarczone` |
| Węzeł osiągalny, moje jeszcze idą | `🌐 połączono ze sztabem · wysyłam 1 SOS` |
| Mesh, bez węzła | `📡 3 telefony obok · czeka na sztab: 1 SOS · sztab: 14 min temu` |
| Nikogo, nic nie czeka | `📡 nikogo w pobliżu · sztab: 2 h temu` |
| Oszczędny | `🔋 tryb oszczędny · szukam rzadziej` |

„Czeka na sztab” liczy tylko **moje** SOS i zgłoszenia zagrożeń, które nie dotarły jeszcze do sztabu (bez czasu na „Cofnij”): „1 SOS”, „2 zgłoszenia”, „1 SOS i 3 zgłoszenia”. Odpowiedzi z ankiety i zdarzenia, które telefon niesie dla innych, się nie liczą; te drugie są w Łączności („Niosę dla innych”). Gdy nic nie czeka, tej części nie ma (decyzja z 6.12, PR #74; wcześniej „niosę N (M SOS)”, co liczyło też ankietę i cudze zdarzenia).

Dotknięcie paska otwiera szczegóły: lista łączy i ich stan, liczba odebranych / wysłanych / odrzuconych zdarzeń. Ten ekran pokazujemy jury.

## 7. Role (przełącznik w ⚙)
- **Mieszkaniec:** jak wyżej.
- **Operator punktu:** wybór punktu, stany zapasów z przyciskami −10 / −1 / +1 / +10 dla każdego zasobu, liczba osób, status (otwarty / pełny / zamknięty). Zmiana w ≤ 3 dotknięciach. Prognoza przelicza się od razu.
- **Ekipa:** lista przydzielonych zadań (z migawki `staff`), statusy: przyjęte / w drodze / zamknięte.
- **Bramka SMS:** ekran z licznikiem odebranych SMS-ów `ISK1` (tylko na telefonie sztabu).

## 8. Powiadomienie stałe (Android)
`ISKRA działa · 3 telefony obok · niosę 2 zgłoszenia`. Gdy telefon odbierze cudze SOS z pobliża: osobne powiadomienie o wysokim priorytecie „W pobliżu ktoś wzywa pomocy (~150 m)”, z dźwiękiem tylko raz.

## 9. Dashboard sztabu
- Mapa: incydenty (kolor wiarygodności, okrąg niepewności), SOS (czerwone, z baterią i wiekiem pozycji), punkty (kolor prognozy).
- Panel boczny: lista „pilne” w kolejności `prioritize`, przy każdej pozycji kanał i liczba przeskoków („przyszło przez LoRa”, „mesh, 4 przeskoki”) i jednozdaniowy powód wiarygodności („2 niezależne zgłoszenia”).
- Licznik przetrwania punktów (czerwone na górze).
- Pasek kanałów węzła: „bramka LoRa: OK, ostatni pakiet 2 min temu”, „bramka SMS: OK”, „odrzucone fałszywki: 3”.
- **„Wyślij pomoc”** przy każdym SOS i incydencie na liście „pilne” i w dymku na mapie: wybór ekipy z listy (ekipy z danych startowych) i jedno kliknięcie „Wyślij”. Węzeł tworzy `ASSIGN` podpisany swoim kluczem, który płynie do sieci jak każde zdarzenie. Pozycja dostaje „🚑 OSP Ekipa 1 · 14:07” i schodzi pod pozycje bez przydziału. Ponowne kliknięcie zmienia ekipę (nowe `ASSIGN`).
- **„Zamknij”** przy każdej pozycji (z potwierdzeniem „Na pewno?”): węzeł tworzy `CLOSE` z `reason: resolved`, podpisany swoim kluczem. Tylko takie `CLOSE` (albo `CLOSE` autora zgłoszenia) zamyka incydent lub SOS ([LOGIKA.md](LOGIKA.md), pkt 3).
