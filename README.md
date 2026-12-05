# ISKRA: sieć kryzysowa, która działa bez internetu

> Best Hacking League 2026, kategoria Software: *Cyfrowa Tarcza: Systemy Odporne na Kryzys*

Każdy telefon jest węzłem sieci. Zgłoszenia, zasoby i alarmy przechodzą z ręki do ręki, przez Wi-Fi bez internetu albo animowany kod QR, i trafiają do sztabu, nawet jeśli żaden telefon nie ma internetu.

**Status:** koncepcja. Implementacja w toku.

📋 Pełna lista przypadków użycia: [docs/USE_CASES.md](docs/USE_CASES.md)
🧩 Historyjki użytkownika (DEMO): [docs/USER_STORIES.md](docs/USER_STORIES.md)
🩹 Historyjki z perspektywy osoby rannej, przepływ danych i wszystkie drogi informacji do dyspozytora: [docs/HISTORIE_RANNY.md](docs/HISTORIE_RANNY.md)
🗂️ Model danych (typy zdarzeń, przechowywanie, protokół sync): [docs/MODEL_DANYCH.md](docs/MODEL_DANYCH.md)
🔍 Analiza podobnych rozwiązań: [docs/RESEARCH.md](docs/RESEARCH.md)
💡 Propozycje do decyzji (lista „Hot”, przyciski, uzasadnienie CRDT bez Automerge, ryzyko HTTPS): [docs/PROPOZYCJE.md](docs/PROPOZYCJE.md)
✅ Decyzje projektowe i otwarte pytania (z rekomendacjami i miejscem na decyzję): [docs/DECYZJE.md](docs/DECYZJE.md)
⏱️ Audyt wykonalności planu DEMO (stan 5.12, 15:44): blokery sprzętowe, budżet godzin, lista cięć: [docs/WYKONALNOSC.md](docs/WYKONALNOSC.md)
🤖 Zasady pracy, git (lekkie PR-y) i środowisko demo dla ludzi i agentów: [CLAUDE.md](CLAUDE.md)
📝 Notatka: jakość danych od ludzi i jak to rozwiązują wdrożone systemy (Waze, CoT/ATAK, CAP, USGS, kod NATO): [docs/JAKOSC_DANYCH.md](docs/JAKOSC_DANYCH.md)
📄 Treść zadania i kryteria oceny (BHL 2026, Software): [docs/Zadanie-SW.pdf](docs/Zadanie-SW.pdf)
🎯 Pigułka projektu dla mentora (historia jednego zgłoszenia): [docs/PIGULKA_MENTOR.md](docs/PIGULKA_MENTOR.md)

---

## Kluczowe funkcje

### 1. Synchronizacja „z ręki do ręki”
- Dane to **dziennik podpisanych, niezmiennych zdarzeń**. Zdarzeń się nie edytuje, tylko dopisuje nowe, a ID zdarzenia to hash jego treści. Pełny dziennik trzyma węzeł, a telefon ma skrzynkę nadawczą (zdarzenia, których węzeł jeszcze nie potwierdził) i migawkę stanu od węzła.
- Scalanie to suma zbiorów (**G-Set**, najprostszy CRDT). Kolejność i powtórzenia nie mają znaczenia, więc konfliktów nie ma z definicji. Stan liczymy z dziennika:
  - zapasy i liczba osób: suma zmian +/− (**PN-Counter**), więc dwie edycje offline się sumują, a nie nadpisują,
  - status punktu: wygrywa najnowszy zapis, remis rozstrzyga para `(czas, autor)` (**LWW-Register**).
- Kanały synchronizacji:
  - **Lokalne Wi-Fi bez internetu:** laptop w schronie działa jako węzeł brzegowy w sieci hotspotu. Po połączeniu telefon sam wysyła zdarzenia ze swojej skrzynki nadawczej i dostaje aktualny obraz sytuacji (migawkę stanu).
  - **Animowany kod QR:** telefon pokazuje sekwencję kodów w pętli, drugi telefon ją skanuje i zbiera brakujące klatki z kolejnych obiegów. Nie potrzeba żadnej sieci. 20 zdarzeń (~9 klatek) przechodzi w kilka sekund, nawet przy 20% zgubionych klatek.
  - *W planach rozwoju:* **SMS** ze skompresowanym pakietem tylko z danymi krytycznymi.
- **Data mule:** telefon nosi w skrzynce nadawczej zdarzenia, których węzeł jeszcze nie ma: własne i te odebrane od innych przez QR. Wolontariusz przechodzący między strefami sam przenosi więc cudze zgłoszenia, a zdarzenie znika z jego telefonu dopiero wtedy, gdy węzeł potwierdzi jego przyjęcie. Pełna historia jest tylko na węźle, więc telefon nie zapycha się dziennikiem całego kryzysu.

### 2. Priorytetyzacja przy słabym łączu
Wiadomości idą w kolejności **SOS → medyczne → zasoby → reszta**. Przy wąskim kanale (kilka klatek QR) przechodzi tylko to, od czego zależy życie.

### 3. Weryfikacja zgłoszeń bez centralnego serwera
- Zgłoszenia bliskie w czasie i miejscu są łączone w jeden incydent, więc duplikaty znikają.
- Mieszkańcy w promieniu 500 m mogą jednym dotknięciem potwierdzić incydent („też to widzę”) albo mu zaprzeczyć („już nieaktualne”).
- Każdy incydent ma **wskaźnik wiarygodności**: ile niezależnych urządzeń go zgłosiło lub potwierdziło, czy potwierdzający był fizycznie blisko i ile było zaprzeczeń. Reputacja zgłaszających jest w planach rozwoju.
- Każde urządzenie podpisuje zdarzenia kluczem **Ed25519**, a zdarzenia ze złym podpisem są odrzucane przy imporcie, więc nikt nie zmieni cudzego zgłoszenia po drodze. Przed sztucznym tłumem (wiele kluczy w rękach jednej osoby) chronią bliskość potwierdzających, a w planach rozwoju tokeny ról i reputacja.
- Sztab widzi mapę incydentów: zweryfikowane, niepewne, prawdopodobny fałszywy alarm.

### 4. Licznik przetrwania schronów
Schrony i punkty raportują zapasy wody, żywności i paliwa oraz liczbę osób. Dashboard prognozuje czas przetrwania (np. „woda na 14h, paliwo na 6h”): woda i żywność liczone są na osobę, paliwo na godzinę pracy agregatu. Punkt, któremu zostało mniej niż 12 h, jest czerwony.

## Interfejs
- Ekran główny ma 3 duże przyciski: 🆘 **POTRZEBUJĘ POMOCY** / 📍 **ZGŁASZAM** / 🗺️ **GDZIE JEST WODA / PRĄD / SCHRONIENIE**.
- **SOS:** przytrzymanie przycisku przez 2 s (ochrona przed przypadkowym dotknięciem), a przez 5 s można cofnąć. Zamiast okienka „czy na pewno?” jest przycisk „Cofnij”.
- **Ankieta SOS** (wzór: Apple SOS przez satelitę): po wysłaniu pojawiają się 3 duże pytania do klikania: *Co się stało? / Ile osób? / Czy ktoś jest ranny?* Idą jako osobne zdarzenie, więc SOS na nie nie czeka. Do zgłoszenia dołącza się też poziom baterii.
- Zgłoszenie zagrożenia zajmuje 2 dotknięcia: „Zgłaszam” i kafelek kategorii (pożar, zalanie, zawalenie, wyciek gazu, blokada drogi, wypadek). Nie ma ekranu potwierdzenia, a przez 5 s można cofnąć, tak jak przy SOS.
- **Lokalizacja bez internetu:** bieżący fix GPS albo ostatnia znana pozycja z jej wiekiem. Brak fixu nigdy nie blokuje wysłania SOS.
- **Mapa zasobów** z datą ostatniej aktualizacji każdego punktu. Dane starsze niż 6 h mają ostrzeżenie „mogą być nieaktualne”.
- Ta sama aplikacja ma cztery widoki: **mieszkańca**, **operatora punktu** (zapasy i liczba osób), **ekipy terenowej** (lista zadań offline, zmiana statusu) i **sztabu** (mapa incydentów, licznik przetrwania). W prototypie rolę wybiera się przełącznikiem w ustawieniach.
- Wysoki kontrast i ciemny motyw oszczędzający baterię OLED.
- Stały pasek stanu sieci: `OFFLINE • 12 zdarzeń czeka • ostatni sync 4 min temu`.

## Technologie

| Warstwa | Technologia |
|---|---|
| Język i repo | TypeScript, npm workspaces: `core/` (wspólna logika), `app/` (PWA), `server/` (węzeł); Node 24; testy Vitest |
| Aplikacja | PWA: React + Vite, Service Worker (`vite-plugin-pwa`) |
| Dane lokalne | IndexedDB (Dexie) na telefonie: skrzynka nadawcza i migawka stanu. Własny CRDT: G-Set podpisanych zdarzeń + PN-Counter + LWW-Register, liczony na węźle |
| Mapa offline | Leaflet + kafelki jednej dzielnicy (zoom 12–17) dołączone do aplikacji |
| Węzeł brzegowy / sztab | Node.js + WebSocket (`wss://`) na laptopie w sieci hotspotu (na demo hotspot wystawia telefon); pełny dziennik w SQLite przez `node:sqlite` (zapas: JSONL) |
| HTTPS bez internetu | Certyfikat `mkcert` na laptopie, główny certyfikat zainstalowany na telefonach demo; awaryjnie flaga Chrome `unsafely-treat-insecure-origin-as-secure` |
| Sync przez QR | `qrcode`; skanowanie przez `BarcodeDetector` z `jsQR` jako zapasem; paczka CBOR + deflate dzielona na klatki ≤ 400 B |
| Kryptografia | `@noble/ed25519` + `@noble/hashes` (SHA-256, SHA-512), bez WebCrypto, więc działa także poza bezpiecznym kontekstem |
| Platforma demo | Android + Chrome |

## Scenariusz demo
Sprzęt: laptop węzła z dashboardem, telefon Galaxy S24 (wystawia hotspot) i drugi laptop z tą samą PWA w Chrome jako „telefon A” (B25). Szczegóły: [USE_CASES.md](docs/USE_CASES.md), „Scenariusz demo”.

1. Internet wyłączony, węzeł „poza zasięgiem” (laptop węzła rozłącza Wi-Fi).
2. „Telefon A” zgłasza „Zalanie”. S24 zgłasza „Zalanie” i dotyka „Są ranni”.
3. „Telefon A” wysyła SOS (przytrzymanie 2 s), a potem przekazuje dane na S24 przez animowany QR, bez żadnej sieci. SOS idzie w paczce jako pierwsze (kolejka priorytetów).
4. Węzeł wraca w zasięg. S24 sam oddaje dane: oba zalania łączą się w jeden incydent z rannymi i wyższą wiarygodnością, SOS pojawia się jako „przez kuriera”, licznik przetrwania odlicza.
5. Dwie osoby offline edytowały ten sam stan zapasów. Po połączeniu dane scalają się bez konfliktu.
6. Sztab klika „Wyślij pomoc”, a S24 i „telefon A” pokazują „🚑 pomoc w drodze”: proces od zgłoszenia do reakcji.

## Plan prac
Zespół ma **3 osoby** (~36 h kodu do 09:00 po przebudowie B25). Podział idzie po warstwach, żeby każdy pracował w swoich plikach:
- **Osoba 1, dane i węzeł:** model zdarzeń z podpisami, IndexedDB, HTTPS na laptopie, serwer węzła, sync przez WebSocket, kolejka priorytetów, scalanie, nadawanie animowanego QR, praca offline PWA. Prowadzi integrację.
- **Osoba 2, telefon mieszkańca:** powłoka aplikacji z paskiem stanu, SOS, zgłoszenia, obsługa pozycji, mapa offline, klient sync, odbiór animowanego QR, status „pomoc w drodze”.
- **Osoba 3, sztab i schron:** dane startowe, deduplikacja i wiarygodność, widok operatora (zapasy), prognoza przetrwania, migawka stanu, dashboard z przyciskiem „Wyślij pomoc”.

**Prezentację robimy wspólnie:** szkic narracji do ~20:00, a każdy dopisuje slajd o swojej części.

**Zakres (B25):** poziom DEMO (14 UC, w tym okrojone UC-38 „Wyślij pomoc” i UC-15 status zgłoszenia), z MVP tylko praca offline PWA (UC-01) i pasek stanu sieci (UC-25). Demo kończy się na kroku 6. Reszta MVP to rezerwa po punkcie kontrolnym o 04:00, w kolejności: potwierdzenia i odsiewanie fałszywego alarmu (UC-07) → szczegóły incydentu, filtr mapy, test statusu punktu (US-20, US-06, US-14) → ankieta SOS i bateria (UC-49/50) → zamknięcie zgłoszenia i świeżość punktów (UC-10/51) → ekipy (pełne UC-38/15, UC-44/45).

**Punkty kontrolne (B25):** 18:00 szkielet, `core/events.ts`, HTTPS i `wss://` na S24 · 20:00 szkic prezentacji · 00:00 zgłoszenie z S24 na dashboardzie · 00:30 decyzja „QR albo wideo” · 04:00 cały scenariusz demo działa · 09:00 zamrożenie kodu · 11:45 prezentacja wysłana.

Szczegóły (budżet godzin, przypisania UC i historyjek, kolejność cięcia DEMO) są w [docs/USE_CASES.md](docs/USE_CASES.md) i [docs/USER_STORIES.md](docs/USER_STORIES.md).

## Plany rozwoju (poza zakresem hackathonu)
- **Kodowanie fontannowe Luby Transform** dla QR: odbiornik kończy po dowolnych ~K·(1+ε) klatkach, w dowolnej kolejności, i kilka telefonów może skanować jeden ekran naraz. Przydatne przy większych paczkach (zob. [UC-18](docs/USE_CASES.md)).
- **Sync przez SMS** ze skompresowanym pakietem tylko z danymi krytycznymi.
- **Podpisane komunikaty sztabu** do wybranej strefy (np. „ewakuacja ul. X”) i **tokeny ról** przekazywane kodem QR, oparte na zaufanym kluczu sztabu.
- **Sync węzeł ↔ węzeł** (schron ↔ schron ↔ sztab) i potwierdzenie dostarczenia dla kuriera.
- **Check-in rodzinny** z numerem telefonu jako kluczem (wzór: Japonia 171).
- **Nawigacja do najbliższego punktu** z omijaniem zgłoszonych blokad i zalanych ulic.
- **Reputacja urządzeń**, ręczna weryfikacja przez sztab, widok publiczny (zanonimizowany) i sztabowy.
- Tryb oszczędzania baterii, wiele języków (PL, UA, EN), wsparcie dla iOS, zdjęcia w zgłoszeniach.
