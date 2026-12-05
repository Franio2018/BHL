# ISKRA: sieć kryzysowa, która działa bez internetu

> Best Hacking League 2026, kategoria Software: *Cyfrowa Tarcza: Systemy Odporne na Kryzys*

Każdy telefon jest węzłem sieci. Zgłoszenia, zasoby i alarmy przechodzą z ręki do ręki, przez Wi-Fi bez internetu albo animowany kod QR, i trafiają do sztabu, nawet jeśli żaden telefon nie ma internetu.

**Status:** koncepcja. Implementacja w toku.

📋 Pełna lista przypadków użycia: [docs/USE_CASES.md](docs/USE_CASES.md)
🧩 Historyjki użytkownika (DEMO): [docs/USER_STORIES.md](docs/USER_STORIES.md)
🔍 Analiza podobnych rozwiązań: [docs/RESEARCH.md](docs/RESEARCH.md)
💡 Propozycje do decyzji (lista „Hot”, przyciski, uzasadnienie CRDT bez Automerge, ryzyko HTTPS): [docs/PROPOZYCJE.md](docs/PROPOZYCJE.md)

---

## Kluczowe funkcje

### 1. Synchronizacja „z ręki do ręki”
- Dane to **dziennik podpisanych, niezmiennych zdarzeń**. Zdarzeń się nie edytuje, tylko dopisuje nowe, a ID zdarzenia to hash jego treści.
- Scalanie to suma zbiorów (**G-Set**, najprostszy CRDT). Kolejność i powtórzenia nie mają znaczenia, więc konfliktów nie ma z definicji. Stan liczymy z dziennika:
  - zapasy i liczba osób: suma zmian +/− (**PN-Counter**), więc dwie edycje offline się sumują, a nie nadpisują,
  - status punktu: wygrywa najnowszy zapis, remis rozstrzyga para `(czas, autor)` (**LWW-Register**).
- Kanały synchronizacji:
  - **Lokalne Wi-Fi bez internetu:** laptop w schronie działa jako węzeł brzegowy z hotspotem. Telefon sam wymienia brakujące zdarzenia po połączeniu.
  - **Animowany kod QR:** telefon pokazuje sekwencję kodów, drugi telefon ją skanuje. Nie potrzeba żadnej sieci.
  - *W planach rozwoju:* **SMS** ze skompresowanym pakietem tylko z danymi krytycznymi.
- **Data mule:** każdy telefon trzyma i oddaje cały zbiór zdarzeń, więc wolontariusz przechodzący między strefami sam przenosi cudze zgłoszenia.

### 2. Priorytetyzacja przy słabym łączu
Wiadomości idą w kolejności **SOS → medyczne → zasoby → reszta**. Przy wąskim kanale (kilka klatek QR) przechodzi tylko to, od czego zależy życie.

### 3. Weryfikacja zgłoszeń bez centralnego serwera
- Zgłoszenia bliskie w czasie i miejscu są łączone w jeden incydent, więc duplikaty znikają.
- Każdy incydent ma **wskaźnik wiarygodności**: ile niezależnych urządzeń go zgłosiło lub potwierdziło, czy potwierdzający był fizycznie blisko i ile było zaprzeczeń. Reputacja zgłaszających jest w planach rozwoju.
- Każde urządzenie podpisuje zdarzenia kluczem **Ed25519**, a zdarzenia ze złym podpisem są odrzucane przy imporcie, więc nie da się podrobić potwierdzeń.
- Sztab widzi mapę incydentów: zweryfikowane, niepewne, prawdopodobny fałszywy alarm.

### 4. Licznik przetrwania schronów
Schrony i punkty raportują zapasy wody, żywności i paliwa oraz liczbę osób. Dashboard prognozuje czas przetrwania (np. „woda na 14h, paliwo na 6h”): woda i żywność liczone są na osobę, paliwo na godzinę pracy agregatu. Punkt, któremu zostało mniej niż 12 h, jest czerwony.

## Interfejs
- Ekran główny ma 3 duże przyciski: 🆘 **POTRZEBUJĘ POMOCY** / 📍 **ZGŁASZAM** / 🗺️ **GDZIE JEST WODA / PRĄD / SCHRONIENIE**.
- Zgłoszenie zajmuje maksymalnie 2 kliknięcia. Lokalizacja uzupełnia się automatycznie.
- Wysoki kontrast, ciemny motyw oszczędzający baterię OLED i tryb oszczędzania energii.
- Stały pasek stanu sieci: `OFFLINE • 12 zdarzeń czeka • ostatni sync 4 min temu`.

## Technologie

| Warstwa | Technologia |
|---|---|
| Aplikacja | PWA: React + Vite, Service Worker |
| Dane lokalne | IndexedDB (Dexie), własny CRDT: G-Set podpisanych zdarzeń + PN-Counter + LWW-Register |
| Mapa offline | Leaflet + kafelki jednej dzielnicy (zoom 12–17) dołączone do aplikacji |
| Węzeł brzegowy / sztab | Node.js + WebSocket (`wss://`) na laptopie z hotspotem |
| HTTPS bez internetu | Certyfikat `mkcert` na laptopie, główny certyfikat zainstalowany na telefonach demo; awaryjnie flaga Chrome `unsafely-treat-insecure-origin-as-secure` |
| Sync przez QR | `qrcode`; skanowanie przez `BarcodeDetector` z `jsQR` jako zapasem; paczka CBOR + deflate dzielona na klatki ≤ 400 B |
| Kryptografia | `@noble/ed25519` (działa także tam, gdzie WebCrypto nie ma Ed25519) |
| Platforma demo | Android + Chrome |

## Scenariusz demo
1. Trzy telefony i laptop sztabu. Internet zostaje wyłączony.
2. Telefon A zgłasza „zalana ulica, ranny”. Telefon B zgłasza to samo, więc system łączy oba zgłoszenia w jeden incydent i podnosi jego wiarygodność.
3. Telefon A przekazuje dane telefonowi C przez animowany QR, bez żadnej sieci.
4. Telefon C łączy się z hotspotem schronu. Mapa sztabu się zapełnia, a licznik przetrwania zaczyna odliczać.
5. Dwie osoby offline edytowały ten sam stan zapasów. Po połączeniu dane scalają się bez konfliktu.
6. *(jeśli MVP gotowe)* Sztab przydziela incydent ekipie, ekipa go zamyka, a mieszkaniec widzi status.

## Plan prac
- **Osoba 1:** fundament: model zdarzeń, IndexedDB, sync przez WebSocket, kolejka priorytetów, serwer węzła
- **Osoba 2:** przesył przez QR, kryptografia, HTTPS na węźle, widok ekipy terenowej
- **Osoba 3:** interfejs PWA mieszkańca i mapa offline
- **Osoba 4:** dashboard sztabu, deduplikacja i wiarygodność, punkty i prognoza przetrwania

Prezentację i dokumentację robimy wspólnie po zamrożeniu kodu. Budżet godzin i punkty kontrolne są w [docs/USE_CASES.md](docs/USE_CASES.md).

**Kolejność cięcia MVP przy opóźnieniu:** ankieta SOS (UC-49) → świeżość punktów (UC-51) → potwierdzenia (UC-07) → przydział i zamknięcie przez ekipę (UC-44/45/15/38). Poziomu DEMO nie tniemy.
