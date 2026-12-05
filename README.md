# ISKRA: sieć kryzysowa, która działa bez internetu

> Best Hacking League 2026, kategoria Software: *Cyfrowa Tarcza: Systemy Odporne na Kryzys*

Każdy telefon jest węzłem sieci. Zgłoszenia, zasoby i alarmy przechodzą z ręki do ręki, przez Wi-Fi bez internetu, kod QR albo SMS, i trafiają do sztabu, nawet jeśli żaden telefon nie ma internetu.

**Status:** koncepcja. Implementacja w toku.

📋 Pełna lista przypadków użycia: [docs/USE_CASES.md](docs/USE_CASES.md)
🧩 Historyjki użytkownika (DEMO): [docs/USER_STORIES.md](docs/USER_STORIES.md)
🔍 Analiza podobnych rozwiązań: [docs/RESEARCH.md](docs/RESEARCH.md)
💡 Propozycje do decyzji (lista „Hot”, przyciski, CRDT bez Automerge, ryzyko HTTPS): [docs/PROPOZYCJE.md](docs/PROPOZYCJE.md)

---

## Kluczowe funkcje

### 1. Synchronizacja „z ręki do ręki”
- Dane to podpisane zdarzenia w formacie **CRDT** (Automerge). Po odzyskaniu sieci konflikty rozwiązują się automatycznie.
- Są trzy kanały synchronizacji, a aplikacja sama wybiera najlepszy dostępny:
  - **Lokalne Wi-Fi bez internetu:** laptop w schronie działa jako węzeł brzegowy z hotspotem.
  - **Animowany kod QR:** telefon pokazuje sekwencję kodów, drugi telefon ją skanuje. Nie potrzeba żadnej sieci.
  - **SMS:** skompresowany pakiet około 140 bajtów, wysyłany tylko z danymi krytycznymi.
- **Data mule:** wolontariusz przechodzący między strefami sam przenosi zaległe zgłoszenia na swoim telefonie.

### 2. Priorytetyzacja przy słabym łączu
Wiadomości idą w kolejności **SOS → medyczne → zasoby → reszta**. Przy wąskim kanale (SMS, kilka klatek QR) przechodzi tylko to, od czego zależy życie.

### 3. Weryfikacja zgłoszeń bez centralnego serwera
- Zgłoszenia bliskie w czasie i miejscu są łączone w jeden incydent, więc duplikaty znikają.
- Każdy incydent ma **wskaźnik wiarygodności**: ile niezależnych urządzeń go potwierdziło, czy ktoś był fizycznie blisko i jaką reputację ma zgłaszający.
- Każde urządzenie podpisuje zdarzenia kluczem **Ed25519**, więc nie da się podrobić potwierdzeń.
- Sztab widzi mapę incydentów: zweryfikowane, niepewne, prawdopodobny fałszywy alarm.

### 4. Licznik przetrwania schronów
Schrony i punkty raportują zapasy wody, paliwa i leków oraz liczbę osób. Dashboard prognozuje czas przetrwania (np. „woda na 14h, paliwo na 6h”) i podpowiada, który punkt zaopatrzyć pierwszy.

## Interfejs
- Ekran główny ma 3 duże przyciski: 🆘 **POTRZEBUJĘ POMOCY** / 📍 **ZGŁASZAM** / 🗺️ **GDZIE JEST WODA / PRĄD / SCHRONIENIE**.
- Zgłoszenie zajmuje maksymalnie 2 kliknięcia. Lokalizacja uzupełnia się automatycznie.
- Wysoki kontrast, ciemny motyw oszczędzający baterię OLED i tryb oszczędzania energii.
- Stały pasek stanu sieci: `OFFLINE • 12 zdarzeń czeka • ostatni sync 4 min temu`.

## Technologie

| Warstwa | Technologia |
|---|---|
| Aplikacja | PWA: React + Vite, Service Worker |
| Dane lokalne | IndexedDB (Dexie) + Automerge (CRDT) |
| Mapa offline | Leaflet + mapa w cache (PMTiles) |
| Węzeł brzegowy / sztab | Node.js + WebSocket na laptopie z hotspotem |
| Sync przez QR | `qrcode` + `jsQR`, dane dzielone na klatki |
| Kryptografia | WebCrypto (Ed25519) |

## Scenariusz demo
1. Trzy telefony i laptop sztabu. Internet zostaje wyłączony.
2. Telefon A zgłasza „zalana ulica, ranny”. Telefon B zgłasza to samo, więc system łączy oba zgłoszenia w jeden incydent i podnosi jego wiarygodność.
3. Telefon A przekazuje dane telefonowi C przez animowany QR, bez żadnej sieci.
4. Telefon C łączy się z hotspotem schronu. Mapa sztabu się zapełnia, a licznik przetrwania zaczyna odliczać.
5. Dwie osoby offline edytowały ten sam stan zapasów. Po połączeniu dane scalają się bez konfliktu.

## Plan prac
- **Osoba 1:** silnik synchronizacji (CRDT, kolejka priorytetów, WebSocket)
- **Osoba 2:** przesył przez QR i SMS oraz kryptografia
- **Osoba 3:** interfejs PWA i mapa offline
- **Osoba 4:** dashboard sztabu, deduplikacja i wiarygodność, licznik przetrwania, dokumentacja

**Kolejność cięcia zakresu przy braku czasu:** SMS → reputacja zgłaszających → licznik przetrwania. Rdzeń, którego nie tniemy, to CRDT i sync przez QR.
