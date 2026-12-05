# Zasady pracy nad ISKRĄ 2.0 (dla ludzi i agentów AI)

> Następca głównego [CLAUDE.md](../CLAUDE.md) dla przebudowy. Dopóki zespół nie zatwierdzi przebudowy (O-10 w [DECYZJE.md](DECYZJE.md)), obowiązuje główny `CLAUDE.md`. Po zatwierdzeniu treść tego pliku przenosimy do głównego `CLAUDE.md`.

**ISKRA 2.0** to natywna aplikacja na Androida do zgłaszania zagrożeń i SOS, która przekazuje zgłoszenia między telefonami przez radio (Nearby Connections, BLE), bez internetu, a gdy nikogo nie ma w pobliżu, przez LoRa, SMS i latarnię BLE. Dokumenty i interfejs po polsku.

## Źródła prawdy (przeczytaj przed pisaniem kodu)
| Dokument | Co ustala |
|---|---|
| [MODEL_DANYCH.md](MODEL_DANYCH.md) | format na łączu, typy zdarzeń, przechowywanie, potwierdzenia, migawka |
| [PROTOKOL_MESH.md](PROTOKOL_MESH.md) | sesja plotki, ramki, tryby pracy, przyjmowanie zdarzeń, uprawnienia |
| [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md) | węzeł, latarnia, LoRa, SMS, satelita, 112 |
| [LOGIKA.md](LOGIKA.md) | funkcje stanu w `core/` |
| [ARCHITEKTURA.md](ARCHITEKTURA.md) | komponenty, stos, struktura repo |
| [INTERFEJS.md](INTERFEJS.md) | ekrany i teksty |
| [PLAN.md](PLAN.md) | historyjki z kryteriami, definicja „gotowe”, interfejs wtyczki `Mesh` |
| [DECYZJE.md](DECYZJE.md) | decyzje i otwarte pytania |

Pierwszeństwo przy sprzeczności: MODEL_DANYCH.md → PROTOKOL_MESH.md → DECYZJE.md → reszta. Sprzeczność zgłoś w PR-ze, nie rozstrzygaj sam. Nie implementuj otwartego pytania (O-x bez decyzji) bez pytania.

## Zasady techniczne, których nie łamiemy
- **Wszystko jest zdarzeniem.** Zdarzeń nie edytujemy, tylko dopisujemy nowe. Stan liczą czyste funkcje w `core/`.
- **Podpisujemy bajty.** `id` = SHA-256 bajtów `body` dokładnie takich, jakie przyszły. **Nigdy nie koduj ponownie cudzego zdarzenia** (nie dekoduj → koduj → wysyłaj). Przechowuj i wysyłaj `raw`.
- **Pośrednik nie zmienia treści.** Przeskoki, czas odbioru i kanał są poza podpisem.
- **Tylko liczby całkowite w treści zdarzenia** (mikrostopnie, ms, jednostki z MODEL_DANYCH.md).
- **`NODE_ACK` i migawki tylko od zaufanych węzłów.** Każda ścieżka przyjmowania idzie przez jeden `Ingest`.
- **Co musi działać przy zgaszonym ekranie, jest w Kotlinie** (`MeshService`). WebView może być w każdej chwili zabity.
- **`core/` nie importuje niczego z przeglądarki, Node ani Capacitora.** Działa w `app/`, `dashboard/`, `server/` i testach.
- **Nowa funkcja formatu = nowy wektor testowy** w `testvectors/`, sprawdzany w TS i w Kotlinie.
- **Zdarzenia dla LoRa i SMS** (`SOS`, `HAZARD`, `SURVEY`, `LOCATION_UPDATE`, `CLOSE`) mają `Wire` ≤ 220 B. Nie dokładaj do nich pól bez sprawdzenia testu rozmiaru.
- **Offline-first:** każda funkcja telefonu działa w trybie samolotowym z ręcznie włączonym Bluetooth i Wi-Fi. Zapis do torby przed pokazaniem sukcesu.
- **Kody po angielsku, etykiety po polsku.**
- **Interfejs:** ciemne tło, wysoki kontrast, elementy dotykowe ≥ 48 px, tekst ≥ 16 px, bez zbędnych animacji.
- **Nigdy nie commituj** klucza węzła (`server/data/`), keystore'a APK, plików `*.pem`. Wyjątek: klucz „seed” i klucze testowe dla wektorów.
- **Prawo radiowe:** nie zmieniaj mocy ani regionu modułów LoRa poza `EU_868`.

## Podział pracy
| Osoba | Katalogi |
|---|---|
| 1: dane i węzeł | `core/` (codec, crypto, events, prioritize), `server/`, `testvectors/`, `tools/` |
| 2: Android natywny | `app/android/` |
| 3: UI i sztab | `app/src/`, `dashboard/`, `core/src/state/` |

Pracuj w swoim zakresie. Zmiana w cudzym katalogu tylko w porozumieniu z właścicielem. Interfejs wtyczki `Mesh` zmieniają razem Os. 2 i Os. 3.

## Git
1. Gałąź na zadanie: `os<N>-<opis>` (kod), `docs/<opis>` (dokumenty).
2. Przed rozpoczęciem i przed PR-em: `git pull --rebase origin main`.
3. Małe, częste PR-y; jeden PR = jedna historyjka `N-xx` albo jej część (numer w tytule).
4. Autor scala sam. **Wyjątek:** zmiana `core/`, `testvectors/` albo formatu wymaga „OK” drugiej osoby.
5. Przed scaleniem: `npm test` oraz `./gradlew test assembleDebug` w `app/android`.
6. Commity i opisy PR po polsku, w trybie rozkazującym.
7. Bez `--force` na `main` i bez pomijania hooków.

## Polecenia
Uzupełniamy po postawieniu szkieletu (E0):
```
npm install                  # w korzeniu (Windows, nie WSL)
npm test                     # Vitest: core, server
npm run dev -w server        # węzeł na porcie 5080
npm run dev -w dashboard
npm run build -w app && npx cap sync android    # UI do projektu Androida
cd app/android && ./gradlew test assembleDebug  # testy JUnit i APK
npx cap run android          # instalacja na podłączonym telefonie
```

## Wskazówki do pracy z AI
- Dawaj agentowi **jedną historyjkę** (`N-xx` z [PLAN.md](PLAN.md)) i odpowiednie pliki z tego katalogu jako kontekst. Kryteria akceptacji z historyjki to cel.
- Kod Androida: proś najpierw o **czystą logikę z testami JUnit** (np. `GossipSession`, `Ingest`), a dopiero potem o cienką warstwę z API Androida. Logiki bez testów na atrapach nie scalamy.
- Sprawdzaj nazwy API Androida i bibliotek w aktualnej dokumentacji. Agent może podać nieistniejącą metodę albo starą wersję (tak było z `@noble/ed25519`: w v3 jest `ed.hashes.sha512`, nie `ed.etc.sha512Sync`).
- Nic, co dotyczy radia, nie jest „gotowe”, dopóki nie zadziała na **prawdziwych telefonach** przy zgaszonym ekranie. Emulator nie ma Bluetooth.
