# CLAUDE.md: zasady pracy nad ISKRĄ (dla ludzi i agentów)

**ISKRA** to natywna aplikacja na Androida do zgłaszania zagrożeń i SOS, która przekazuje zgłoszenia między telefonami przez radio (Nearby Connections, BLE), bez internetu, a gdy nikogo nie ma w pobliżu, przez LoRa, SMS i latarnię BLE. Drużyna **jjBOSS**, Best Hacking League 2026, kategoria Software. Dokumenty i interfejs po polsku.

**Stan po zmianie projektu (5.12.2026):** wcześniejszy projekt (PWA + QR) jest tylko w tagu `v1-pwa`. Nie przywracaj z niego kodu ani dokumentów bez decyzji zespołu.

## Źródła prawdy (przeczytaj przed pisaniem kodu)
| Dokument | Co ustala |
|---|---|
| [docs/MODEL_DANYCH.md](docs/MODEL_DANYCH.md) | format na łączu, typy zdarzeń, przechowywanie, potwierdzenia, migawka |
| [docs/PROTOKOL_MESH.md](docs/PROTOKOL_MESH.md) | sesja plotki, ramki, tryby pracy, przyjmowanie zdarzeń, uprawnienia |
| [docs/DALEKI_ZASIEG.md](docs/DALEKI_ZASIEG.md) | węzeł, latarnia, LoRa, SMS, satelita, 112 |
| [docs/LOGIKA.md](docs/LOGIKA.md) | funkcje stanu w `core/` |
| [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md) | komponenty, stos, struktura repo |
| [docs/INTERFEJS.md](docs/INTERFEJS.md) | ekrany i teksty |
| [docs/FUNKCJE.md](docs/FUNKCJE.md) | lista funkcji z etapami |
| [docs/PRZYPADKI_UZYCIA.md](docs/PRZYPADKI_UZYCIA.md) | **zakres hackathonu:** przypadki użycia UC-1…UC-13 z kryteriami i planem godzinowym |
| [docs/PLAN.md](docs/PLAN.md) | historyjki z kryteriami, definicja „gotowe”, interfejs wtyczki `Mesh` |
| [docs/DECYZJE.md](docs/DECYZJE.md) | decyzje i otwarte pytania |
| [docs/SPRZET_I_SRODOWISKO.md](docs/SPRZET_I_SRODOWISKO.md) | sprzęt, narzędzia, konfiguracja telefonów i sieci demo |

Pierwszeństwo przy sprzeczności: MODEL_DANYCH.md → PROTOKOL_MESH.md → DECYZJE.md → reszta. Sprzeczność zgłoś w PR-ze, nie rozstrzygaj sam. Nie implementuj otwartego pytania (O-x bez decyzji) bez pytania.

## Zasady techniczne, których nie łamiemy
- **Wszystko jest zdarzeniem.** Zdarzeń nie edytujemy, tylko dopisujemy nowe. Stan liczą czyste funkcje w `core/`.
- **Podpisujemy bajty.** `id` = SHA-256 bajtów `body` dokładnie takich, jakie przyszły. **Nigdy nie koduj ponownie cudzego zdarzenia** (nie dekoduj → koduj → wysyłaj). Przechowuj i wysyłaj `raw`.
- **Pośrednik nie zmienia treści.** Przeskoki, czas odbioru i kanał są poza podpisem.
- **Tylko liczby całkowite w treści zdarzenia** (mikrostopnie, ms, jednostki z MODEL_DANYCH.md).
- **`NODE_ACK`, `ASSIGN` i migawki tylko od zaufanych węzłów.** Każda ścieżka przyjmowania idzie przez jeden `Ingest`.
- **Co musi działać przy zgaszonym ekranie, jest w Kotlinie** (`MeshService`). WebView może być w każdej chwili zabity.
- **`core/` nie importuje niczego z przeglądarki, Node ani Capacitora.** Działa w `app/`, `dashboard/`, `server/` i testach.
- **`@noble/ed25519` 3.x:** `ed.hashes.sha512 = sha512` (import z `@noble/hashes/sha2.js`); `ed.etc.sha512Sync` to API v2.
- **Nowa funkcja formatu = nowy wektor testowy** w `testvectors/`, sprawdzany w TS i w Kotlinie.
- **Zdarzenia dla LoRa i SMS** (`SOS`, `HAZARD`, `SURVEY`, `LOCATION_UPDATE`, `CLOSE`, `ASSIGN`, `NODE_ACK` z ≤ 8 id) mają `Wire` ≤ 220 B. Typ zdarzenia to liczba (`"t": 2`), nie nazwa. Nie dokładaj do nich pól bez sprawdzenia testu rozmiaru.
- **Offline-first:** każda funkcja telefonu działa w trybie samolotowym z ręcznie włączonym Bluetooth i Wi-Fi. Zapis do torby przed pokazaniem sukcesu.
- **Kody po angielsku, etykiety po polsku** (w danych `flood`, w interfejsie „Zalanie”).
- **Interfejs:** ciemne tło, wysoki kontrast, elementy dotykowe ≥ 48 px, tekst ≥ 16 px, bez zbędnych animacji.
- **Nigdy nie commituj** klucza węzła (`server/data/`), keystore'a APK, plików `*.pem`. Wyjątek: klucz „seed” i klucze testowe dla wektorów.
- **Prawo radiowe:** nie zmieniaj mocy ani regionu modułów LoRa poza `EU_868`.
- Zmiana kontraktu danych (MODEL_DANYCH.md, `core/src/events.ts`, `testvectors/`) tylko po uzgodnieniu z osobą odpowiedzialną za model danych.

## Podział pracy
| Osoba | Zakres | Katalogi |
|---|---|---|
| 1 | Dane i węzeł: format, podpisy, wektory testowe, węzeł, bramka LoRa, symulator | `core/` (codec, crypto, events, prioritize), `server/`, `testvectors/`, `tools/` |
| 2 | Android natywny: `MeshService`, torba, protokół, łącza | `app/android/` |
| 3 | UI i sztab: ekrany telefonu, dashboard, logika stanu | `app/src/`, `dashboard/`, `core/src/state/` |

Pracuj w swoim zakresie. Zmiana w cudzym katalogu tylko w porozumieniu z właścicielem. Interfejs wtyczki `Mesh` zmieniają razem Os. 2 i Os. 3.

## Git: lekkie PR-y
1. Gałąź na zadanie: `os<N>-<opis>` (kod), `docs/<opis>` (dokumenty).
2. Przed rozpoczęciem i przed PR-em: `git pull --rebase origin main`.
3. Małe, częste PR-y; jeden PR = jedna historyjka `N-xx` albo jej część (numer w tytule).
   ```
   gh pr create --title "N-04: SOS jednym przytrzymaniem" --body "..."
   ```
4. Autor scala sam (`gh pr merge --squash --delete-branch`). **Wyjątek:** zmiana `core/`, `testvectors/` albo formatu wymaga „OK” drugiej osoby.
5. Przed scaleniem: `npm test` oraz `./gradlew test assembleDebug` w `app/android`.
6. Commity i opisy PR po polsku, w trybie rozkazującym („Dodaj…”, „Popraw…”).
7. Dokumenty w `docs/` edytuje naraz jedna osoba.
8. Bez `--force` na `main` i bez pomijania hooków.

## Polecenia
Uzupełniamy po postawieniu szkieletu (etap E0):
```
npm install                  # w korzeniu (Windows, nie WSL)
npm test                     # Vitest: core, server
npm run dev -w server        # węzeł na porcie 5080
npm run dev -w dashboard
npm run build -w app && npx cap sync android    # UI do projektu Androida
cd app/android && ./gradlew test assembleDebug  # testy JUnit i APK
npx cap run android          # instalacja na podłączonym telefonie
```

## Środowisko demo
- Szczegóły: [docs/SPRZET_I_SRODOWISKO.md](docs/SPRZET_I_SRODOWISKO.md). Telefony nie potrzebują certyfikatów ani HTTPS: aplikacja łączy się z węzłem zwykłym HTTP w sieci lokalnej.
- **Port 8443 na laptopie zajmuje Docker.** Węzeł używa portu 5080.
- **Zapora:** sieć demo ma w Windowsie profil publiczny, a reguły przychodzące dla `node.exe` obowiązują w profilu publicznym. Nie przełączaj profilu bez testu z telefonu. Jeśli telefon nie widzi węzła: reguła dla TCP 5080 i UDP 5353 (mDNS) z profilem „Dowolny” (wymaga administratora).
- **Telefon, który wystawia hotspot, nie wchodzi w tryb samolotowy** (to wyłącza hotspot). Pozostałe telefony do testów offline: tryb samolotowy + ręcznie włączony Bluetooth i Wi-Fi.
- Na czas demo wyłącz Docker i ZeroTier (dodatkowe karty sieciowe mylą mDNS).

## Wskazówki do pracy z AI
- Dawaj agentowi **jedną historyjkę** (`N-xx` z [docs/PLAN.md](docs/PLAN.md)) i odpowiednie pliki z `docs/` jako kontekst. Kryteria akceptacji z historyjki to cel.
- Kod Androida: najpierw **czysta logika z testami JUnit** (np. `GossipSession`, `Ingest`), potem cienka warstwa z API Androida. Logiki bez testów na atrapach nie scalamy.
- Sprawdzaj nazwy API Androida i bibliotek w aktualnej dokumentacji; agent może podać nieistniejącą metodę albo starą wersję.
- Nic, co dotyczy radia, nie jest „gotowe”, dopóki nie zadziała na **prawdziwych telefonach** przy zgaszonym ekranie. Emulator nie ma Bluetooth.
