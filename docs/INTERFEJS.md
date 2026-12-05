# Interfejs

> Ekrany telefonu i dashboardu. Zasady: ciemne tło, wysoki kontrast, elementy dotykowe ≥ 48 px, tekst ≥ 16 px, bez zbędnych animacji, bez wolnego tekstu tam, gdzie wystarczy przycisk. Teksty w interfejsie po polsku, kody w danych po angielsku.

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
│ 📡 3 telefony obok · niosę 2      │  ← pasek sieci (pkt 6)
│ ⚠ brak węzła · ostatni 14 min     │
├──────────────────────────────────┤
│                                  │
│      🆘 POTRZEBUJĘ POMOCY         │  ← ≥ 1/3 ekranu, czerwony,
│    dla ciebie lub osoby obok     │     przytrzymaj 2 s
│                                  │
├──────────────────────────────────┤
│         ⚠️ ZGŁASZAM               │  ← ≥ 25%, pomarańczowy
├──────────────────────────────────┤
│  🗺️ WODA / PRĄD / SCHRONIENIE     │  ← ≥ 25%, niebieski → mapa
├──────────────────────────────────┤
│  📞 112        ⚙                  │
└──────────────────────────────────┘
```

**Zasada trzech pytań:** *ja* jestem w niebezpieczeństwie → SOS; *widzę* zagrożenie → Zgłaszam; *szukam* pomocy → mapa.

## 3. SOS
1. Przytrzymanie 2 s (pierścień postępu, wibracja na końcu).
2. Ekran „Cofnij (5)” przez 5 s. Nic nie wychodzi z telefonu, dopóki trwa odliczanie.
3. Po 5 s ankieta, trzy duże pytania, każde można pominąć: *Co się stało?* (kafelki) / *Ile osób?* (1, 2, 3–5, więcej) / *Czy ktoś jest ranny?* (Tak / Nie). Odpowiedzi idą jako osobne `SURVEY`, SOS na nie nie czeka.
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

## 6. Pasek sieci
Jedna linia, zawsze widoczna:

| Stan | Tekst |
|---|---|
| Węzeł osiągalny | `🌐 połączono ze sztabem · wszystko dostarczone` |
| Mesh, bez węzła | `📡 3 telefony obok · niosę 5 (1 SOS) · sztab: 14 min temu` |
| Nikogo | `📡 nikogo w pobliżu · niosę 5 · sztab: 2 h temu` |
| Oszczędny | `🔋 tryb oszczędny · szukam rzadziej` |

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
