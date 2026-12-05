# CLAUDE.md: zasady pracy nad ISKRĄ (dla ludzi i agentów)

**ISKRA** to offline-first PWA do zgłaszania zagrożeń, SOS i koordynacji zasobów w kryzysie. Drużyna **jjBOSS**, Best Hacking League 2026, kategoria Software. Dokumenty projektu i interfejs aplikacji są po polsku.

## Terminy (6.12.2026)
- **09:00 zamrożenie kodu.** Od tej chwili tylko poprawki błędów.
- **11:45** prezentacja wysłana. **12:00** koniec pracy, potem jury czyta kod z `main`.
- Punkty kontrolne i budżet godzin: [docs/USE_CASES.md](docs/USE_CASES.md) („Budżet czasu”).

## Źródła prawdy (czytaj przed pisaniem kodu)
| Dokument | Co ustala |
|---|---|
| [docs/MODEL_DANYCH.md](docs/MODEL_DANYCH.md) | **Kontrakt danych:** koperta zdarzenia, typy, przechowywanie, migawka, protokół sync, paczka QR. Na tym piszemy `core/`. |
| [docs/DECYZJE.md](docs/DECYZJE.md) | Decyzje (A oraz B i C z ✅) i sprawy otwarte. Nie implementuj sprawy z pustym polem „Decyzja” bez pytania. |
| [docs/USER_STORIES.md](docs/USER_STORIES.md) | Historyjki DEMO z kryteriami akceptacji i definicją „gotowe”. |
| [docs/USE_CASES.md](docs/USE_CASES.md) | Przypadki użycia, priorytety (DEMO → MVP → P1 → P2), założenia techniczne. |
| [docs/HISTORIE_RANNY.md](docs/HISTORIE_RANNY.md), [docs/JAKOSC_DANYCH.md](docs/JAKOSC_DANYCH.md) | Perspektywa poszkodowanego, drogi informacji, jakość danych. |

Gdy dokumenty są sprzeczne, pierwszeństwo ma: MODEL_DANYCH.md → DECYZJE.md → USER_STORIES.md → USE_CASES.md → reszta. Sprzeczność zgłoś w PR-ze, nie rozstrzygaj sam.

**Zakres:** robimy poziom **DEMO**. MVP to rezerwa, P1 i P2 nie wchodzą do kodu. Nie dokładaj funkcji spoza bieżącej historyjki.

## Stos i struktura (DECYZJE B20)
npm workspaces, TypeScript wszędzie, Node 24 (`.nvmrc`):
```
core/     czysty TypeScript bez zależności od przeglądarki i Node: zdarzenia, podpisy,
          EventStore, stan liczony z dziennika (points, incidents, sosList, forecast, prioritize, merge, snapshot, radius)
app/      Vite + React + vite-plugin-pwa: widoki telefonu (mieszkaniec, operator, ekipa) i dashboard sztabu
server/   Node: HTTPS + WebSocket na tym samym porcie, SQLite przez node:sqlite (zapas: JSONL)
```
Biblioteki: Dexie (IndexedDB na telefonie), `@noble/ed25519` + `@noble/hashes`, Leaflet, Vitest.
Polecenia (`npm install`, `npm run dev`, `npm test`) uzupełniamy po postawieniu szkieletu.

## Zasady techniczne, których nie łamiemy
- **Wszystko jest zdarzeniem.** Zdarzeń nie edytujemy, tylko dopisujemy nowe. Stan liczą czyste funkcje w `core/`. Szczegóły: MODEL_DANYCH.md.
- **Nie używaj `crypto.subtle` ani WebCrypto.** Telefon może działać poza bezpiecznym kontekstem. Podpisy i skróty tylko przez `@noble/*` w wersji synchronicznej. W `@noble/ed25519` 3.x: `ed.hashes.sha512 = sha512` (import z `@noble/hashes/sha2.js`); stare `ed.etc.sha512Sync` dotyczy v2 (sprawdzone spike'iem, [WYKONALNOSC.md](docs/WYKONALNOSC.md) S-2).
- **`core/` nie importuje niczego z przeglądarki ani z Node.** Ma działać w `app/`, `server/` i testach.
- **Offline-first:** każda funkcja telefonu działa w trybie samolotowym. Zapis do IndexedDB przed pokazaniem sukcesu.
- **Kody po angielsku, etykiety po polsku** (w danych `flood`, w interfejsie „Zalanie”).
- **Interfejs:** wysoki kontrast, ciemne tło, elementy dotykowe ≥ 48 px, tekst ≥ 16 px, bez zbędnych animacji.
- **Nigdy nie commituj** certyfikatów ani kluczy prywatnych (`certs/`, `*.pem`, `*-key.pem`). Wyjątek: klucz „seed” dla danych startowych, `seed/seed.key` w hex, nie `.pem` (MODEL_DANYCH.md, sekcja 5).
- Zmiana kontraktu danych (`core/events.ts`, MODEL_DANYCH.md) tylko po uzgodnieniu z osobą odpowiedzialną za model danych.

## Podział pracy (3 osoby)
| Osoba | Zakres | Katalogi |
|---|---|---|
| 1 | Dane i węzeł: szkielet repo, zdarzenia, podpisy, `DexieStore`, serwer i jego strona sync, kolejka, scalanie, HTTPS, nadawanie QR (C1), praca offline PWA (UC-01) | `core/`, `server/` |
| 2 | Telefon mieszkańca: powłoka i ustawienia (T-04), SOS, zgłoszenia, pozycja, mapa, klient sync, odbiór QR, status własnych zgłoszeń (US-22) | `app/` (widoki telefonu) |
| 3 | Sztab i schron: dane startowe, deduplikacja, wiarygodność, zapasy, prognoza, `points` i `snapshot`, dashboard z „Wyślij pomoc” (US-21) | `app/` (dashboard, operator), funkcje stanu w `core/` |

Podział po przebudowie zakresu: [DECYZJE.md](docs/DECYZJE.md), B25.

Pracuj w swoim zakresie. Zmiana w cudzym katalogu tylko w porozumieniu z właścicielem.

## Git: lekkie PR-y (DECYZJE B20)
1. **Gałąź na zadanie:** `os<N>-<krótki-opis>`, np. `os2-sos-button`, `os1-ws-sync`. Dokumenty: `docs/<opis>`.
2. **Przed rozpoczęciem i przed PR-em:** `git pull --rebase origin main` (konflikty mają wychodzić wcześnie, a nie o 22:00).
3. **Małe, częste PR-y**, co 1–2 h. Jeden PR = jedna historyjka albo jej część (`US-xx` w tytule).
   ```
   gh pr create --title "US-01: SOS jednym przytrzymaniem" --body "..."
   ```
4. **Autor scala swój PR sam** (`gh pr merge --squash --delete-branch`), bez czekania na review. **Wyjątek:** PR zmieniający `core/` wymaga szybkiego „OK” od drugiej osoby, bo od `core/` zależą wszyscy.
5. Przed scaleniem: `npm test` przechodzi, a aplikacja się buduje.
6. **Commity i opisy PR po polsku**, w trybie rozkazującym („Dodaj…”, „Popraw…”).
7. Dokumenty w `docs/` edytuje naraz jedna osoba.
8. Bez `--force` na `main` i bez pomijania hooków.

## Środowisko demo (DECYZJE B13)
- Hotspot: **Galaxy S24** Franka. Laptop: `10.197.44.29` (z DHCP). **Nie wyłączaj hotspotu**, bo po restarcie Android zmienia pulę adresów.
- **S24 nie wchodzi w tryb samolotowy**, bo to wyłącza hotspot, a po ponownym włączeniu Android może zmienić pulę adresów. Brak internetu na S24 = wyłączone dane komórkowe. Utratę łączności z węzłem pokazujemy, rozłączając Wi-Fi na laptopie albo zatrzymując serwer. Tryb samolotowy dotyczy tylko telefonów, które nie wystawiają hotspotu.
- Zapora: sieć hotspotu ma w Windowsie profil **publiczny**, a istniejące reguły przychodzące dla `node.exe` obowiązują właśnie w profilu publicznym. **Nie przełączaj profilu na prywatny bez testu z telefonu**, bo reguły mogą przestać działać. Jeśli telefon nie łączy się z węzłem: reguła przychodząca dla portu węzła z profilem „Dowolny” (wymaga administratora).
- **Port 8443 na laptopie zajmuje Docker.** Węzeł ma używać innego portu.
- **Offline na telefonie testujemy tylko po `vite build`** (serwowanym przez `server/`). W `vite dev` `vite-plugin-pwa` nie rejestruje pełnej PWA.
- Certyfikat: `mkcert` dla `10.197.44.29` i `localhost`, pliki w `certs/` (poza repo). Główny certyfikat `rootCA.pem` z `mkcert -CAROOT` instalujemy na telefonach. **`rootCA-key.pem` nigdy nie opuszcza laptopa.**
- Przy zmianie IP: `mkcert <nowy-ip> localhost` do `certs/` i restart serwera. Telefony nie wymagają ponownej instalacji certyfikatu, ale PWA trzeba otworzyć pod nowym adresem.
- PWA i WebSocket serwuje ten sam serwer i port, żeby uniknąć problemów z CORS i mixed content.
