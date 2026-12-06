# ISKRA: SOS, które samo przechodzi z kieszeni do kieszeni

> Best Hacking League 2026, kategoria Software: *Cyfrowa Tarcza: Systemy Odporne na Kryzys*. Drużyna **jjBOSS**.

Gdy w kryzysie pada sieć komórkowa, każda zwykła aplikacja alarmowa milknie. **ISKRA zamienia telefony ludzi w sieć ratunkową:** zgłoszenie albo SOS samo przechodzi z telefonu na telefon przez Bluetooth i Wi-Fi, **bez internetu i bez klikania**, aż dotrze do sztabu. Sztab wysyła ekipę, a „✓ dotarło do sztabu” i „🚑 Ekipa w drodze” wracają do zgłaszającego tą samą drogą.

<p align="center">
  <img src="docs/img/a3_glowna.jpg" width="200" alt="Ekran główny ISKRY na Galaxy A3 z 2016 r. w trybie samolotowym">
  <img src="docs/img/s24_lacznosc.jpg" width="170" alt="Ekran Łączność na Galaxy S24: 1 telefon obok, niosę 5 zgłoszeń">
  <img src="docs/img/a3_moje.jpg" width="200" alt="Lista Moje zgłoszenia na Galaxy A3: dotarło do sztabu">
  <img src="docs/img/a3_mapa.jpg" width="200" alt="Mapa offline na Galaxy A3 z punktami wody, prądu i schronień">
</p>
<p align="center"><sub>Prawdziwe zrzuty: Galaxy A3 (2016, Android 7.0, tryb samolotowy) i Galaxy S24. Główna · Łączność · Moje zgłoszenia · Mapa offline.</sub></p>

**W liczbach:** ok. **70 m** między dwoma telefonami w zatłoczonym budynku hackathonu (każdy telefon po drodze to kolejne ok. 70 m) · zgłoszenie na telefonie obok po **ok. 6 s**, bez dotknięcia · w symulacji **100 telefonów** ma zgłoszenie po **53 s** · **320** testów Vitest i **70** JUnit.

**Wyzwania z zadania, które łączymy:** weryfikacja zagrożeń (zgłoszenia od mieszkańców, odsiewanie duplikatów i fałszywych alarmów) + lokalna koordynacja zasobów offline-first (punkty wody, prądu i schronień z prognozą zapasów) + dyspozycja ekip.

**Najszybciej zobaczyć działanie:** [Szybki podgląd w przeglądarce](#szybki-podgląd-bez-telefonu-ok-3-min) (3 polecenia, bez telefonu).

## Kryteria oceny: gdzie to jest w projekcie

| Kryterium | Co zrobiliśmy | Gdzie |
|---|---|---|
| **Pomysłowość (30%)** | Telefony zamiast infrastruktury: **wystarczy jeden, który dotrze do sztabu**, żeby sztab wiedział o wszystkich; odpowiedź wraca tą samą drogą. | [core/src/state/](core/src/state/), [gossip.ts](app/src/mesh/gossip.ts) |
| **Odporność (20%)** | Offline-first, zapis lokalny przed sukcesem, synchronizacja bez kliknięcia, SOS ≤ 220 B, najpierw SOS i ranni. | [prioritize.ts](core/src/prioritize.ts), [sync.ts](app/src/mesh/sync.ts), [bag.ts](app/src/mesh/bag.ts) |
| **Praktyczność (20%)** | Pełna pętla zgłoszenie → sztab → „Ekipa w drodze” sprawdzona na prawdziwych telefonach w trybie samolotowym; przycisk 112. | [app/src/screens/](app/src/screens/), [dashboard/src/](dashboard/src/), [server/src/](server/src/) |
| **Design (20%)** | SOS jednym przytrzymaniem, zgłoszenie w 2–3 dotknięciach, bez konta; wysoki kontrast, duże przyciski, „Cofnij” zamiast „Czy na pewno?”. | [app/src/screens/](app/src/screens/), [styles.css](app/src/styles.css) |
| **Kompletność (10%)** | Działa na Galaxy S24 i 10-letnim Galaxy A3; ten sam format bajt w bajt w TypeScripcie i Kotlinie. | [core/test/](core/test/), [testvectors/](testvectors/), [mesh/](app/android/mesh/src/test/kotlin/pl/jjboss/iskra/mesh/) |

## Jak działa: pokój pełen ludzi, zero internetu

1. **Ania widzi wypadek.** Jej telefon jest w trybie samolotowym. Przytrzymuje SOS przez 2 s albo wybiera „Zgłaszam” → „Wypadek” → „Są ranni”. Zgłoszenie od razu trafia do *torby* telefonu (lokalna baza); przez 5 s można je cofnąć.
2. **Telefon obok sam je bierze** (ok. 6 s, zero kliknięć). Najpierw SOS i zgłoszenia z rannymi. Odbiorca widzi „📡 z sieci telefonów, 1 przeskok”.
3. **Ktoś w łańcuchu dociera do sztabu.** Wystarczy jeden telefon w Wi-Fi węzła albo z internetem. Dashboard pokazuje incydent: SOS na górze, dwa zgłoszenia z jednego miejsca to jeden „zweryfikowany” incydent.
4. **Odpowiedź wraca tą samą drogą.** Koordynator klika „Wyślij pomoc”. Podpisane potwierdzenie i przydział ekipy płyną przez telefony z powrotem, także do telefonu Ani, który nigdy nie był w sieci sztabu.

<p align="center"><img src="docs/img/dash.jpg" width="820" alt="Dashboard sztabu: mapa offline z incydentami i punktami, panel Pilne z SOS na górze i przyciskami Wyślij pomoc"></p>
<p align="center"><sub>Dashboard sztabu: panel „Pilne”, mapa offline z OpenStreetMap, „Wyślij pomoc” jednym kliknięciem.</sub></p>

## Stan prototypu (6.12.2026)

**Sprawdzone na prawdziwych telefonach** (Galaxy S24 i Galaxy A3 w trybie samolotowym, laptop jako węzeł):
- zgłoszenie bez internetu w 2–3 dotknięciach; SOS z 5 s na „Cofnij”; zgłoszenie przetrwa zabicie aplikacji;
- zgłoszenie samo przechodzi na telefon obok (ok. 6 s od zapisu, w tym 5 s na „Cofnij”), a stamtąd do węzła (ok. 1 s);
- dashboard: incydent z typem, liczbą zgłoszeń, wiarygodnością i kanałem; „Wyślij pomoc”;
- „✓ dotarło do sztabu” i „🚑 Ekipa w drodze” wracają przez telefony do telefonu, który nigdy nie był w sieci węzła;
- pasek sieci, punkty wody, prądu i schronień z zapasami i prognozą, podpisana migawka przez sieć telefonów;
- czuwanie po własnym SOS: latarka wzorem SOS i alarm (S24).

**Sprawdzone testami automatycznymi:** łączenie zgłoszeń w zweryfikowany incydent niezależnie od kolejności, „Już nieaktualne”, odrzucanie podrobionych podpisów i potwierdzeń od niezaufanych węzłów, plotka na 2–10 telefonach bez duplikatów, ten sam format w TypeScripcie i Kotlinie.

**Ograniczenia (uczciwie):**
- Aplikacja musi być na ekranie. Praca w kieszeni przy zgaszonym ekranie, a więc oszczędzanie baterii, wymaga usługi w Kotlinie: jej rdzeń (torba, plotka, `Ingest`, `NodeLink`) jest napisany i przetestowany w `app/android/mesh`, ale jeszcze niepodpięty.
- Adres węzła ustawia się przy budowaniu APK albo skryptem. Węzeł ogłasza się przez mDNS, ale szukanie po stronie telefonu nie jest jeszcze podpięte.
- Dashboard nie ma logowania: zakładamy zaufaną sieć lokalną sztabu.
- LoRa, SMS i latarnia BLE są zaprojektowane, nie zbudowane.

## Jak uruchomić

Potrzebne: **Node 24+** (węzeł używa wbudowanego `node:sqlite`). Polecenia uruchamiaj w korzeniu repo (na Windowsie w PowerShellu albo Git Bashu, nie z WSL).

```bash
npm install
npm test          # Vitest: core, węzeł, aplikacja, dashboard, dane startowe, symulator
```

### Szybki podgląd bez telefonu (ok. 3 min)

Aplikacja telefonu działa w przeglądarce z atrapą radia, ale na prawdziwych, podpisanych zdarzeniach. Najpierw raz utwórz klucz węzła i dopisz go do zaufanych (inaczej „telefon” odrzuci przydział ekipy):

```bash
npm run keygen -- --add     # server/data/node.key (poza repo) + klucz publiczny w seed/nodes.json
```

Potem każde polecenie w osobnym terminalu:

```bash
npm run dev -w server       # węzeł sztabu, port 5080
npm run dev -w dashboard    # sztab:   http://localhost:5174
npm run dev -w app          # telefon: http://localhost:5173
```

Co kliknąć:
1. Na „telefonie” (najlepiej w trybie urządzenia mobilnego w narzędziach przeglądarki) przejdź kreator zgód, potem „Zgłaszam” → „Wypadek” → „Są ranni” albo przytrzymaj SOS przez 2 s.
2. Po 5 s (okno „Cofnij”) atrapa oddaje torbę węzłowi (w przeglądarce co 10 s); zgłoszenie pojawia się na dashboardzie w panelu „Pilne” i na mapie.
3. Na dashboardzie „Wyślij pomoc” → wybierz ekipę. Na „telefonie” pojawi się „🚑 Ekipa w drodze”.

<details><summary><b>Na prawdziwych telefonach (APK, węzeł na laptopie, rozwiązywanie problemów)</b></summary>

Dodatkowo potrzebne: JDK 17, Android SDK i telefon z Androidem 7.0+ i Usługami Google Play.

1. **Klucz węzła** (raz na laptop): `npm run keygen -- --add`. Tworzy `server/data/node.key` (poza repo) i dopisuje klucz publiczny do `seed/nodes.json`. Musi to być zrobione **przed** zbudowaniem APK, inaczej telefony odrzucą potwierdzenia i przydziały.
2. **Migawka startowa** do APK: `npm run seed:snapshot`.
3. **Adres węzła i budowa aplikacji.** Bez zmiennej aplikacja używa `http://192.168.137.1:5080` (laptop jako hotspot Windows).

   Git Bash:
   ```bash
   VITE_NODE_URL=http://<IP laptopa>:5080 npm run build -w app
   ```
   PowerShell:
   ```powershell
   $env:VITE_NODE_URL='http://<IP laptopa>:5080'; npm run build -w app
   ```
4. **APK i instalacja:**
   ```bash
   cd app && npx cap sync android
   cd android && ./gradlew test assembleDebug                 # testy JUnit i APK (JAVA_HOME = JDK 17)
   adb install -r app/build/outputs/apk/debug/app-debug.apk   # na każdy telefon (adb -s <serial>)
   ```
5. **Węzeł i dashboard na laptopie:** `npm run build -w dashboard`, potem `npm run dev -w server`. Dashboard jest pod `http://<IP laptopa>:5080/`.
6. **Telefony:**
   - Jeden telefon w sieci laptopa wystarczy. Pozostałe: tryb samolotowy, potem ręcznie włączony Bluetooth i Wi-Fi (bez łączenia z siecią), lokalizacja włączona. Ich zgłoszenia dojdą przez telefony obok.
   - Telefon, który wystawia hotspot, nie wchodzi w tryb samolotowy (to wyłącza hotspot).
   - Uruchom ISKRĘ na każdym telefonie, przejdź kreator zgód i zostaw aplikację na ekranie. Telefony same się znajdą i połączą (zwykle 2–18 s).
   - Na Androidzie 7 zaktualizuj Google Chrome ze Sklepu Play (WebView wymaga Chrome ≥ 87).

**Gdy coś nie działa:**
- Telefon nie widzi węzła: w zaporze Windows dodaj regułę przychodzącą TCP 5080 dla `node.exe`. Wyłącz Docker i VPN-y (dodatkowe karty sieciowe mylą adresy).
- Zmiana adresu węzła bez przebudowy APK (przez USB): `node tools/demo-node-url.mjs http://<IP laptopa>:5080`.
- Reset demo (pusta baza węzła, czyste telefony): `powershell -ExecutionPolicy Bypass -File tools\demo-reset.ps1 -Apply -Phones`.
- Log telefonu: `adb logcat -s IskraNearby Capacitor/Console`.

**Symulator** rozchodzenia się zgłoszeń dla 10, 30 i 100 telefonów: `npm run sim` (realne czasy łączenia Nearby, 10% nieudanych prób; mediana czasu, po którym zgłoszenie ma każdy telefon: 10 telefonów 16 s, 30: 32 s, 100: 53 s; wyniki i wykres w `tools/sim/out/`).

</details>

## Rozwiązania techniczne

```mermaid
flowchart LR
  A["📱 Telefon A<br/>(świadek, bez internetu)"] <-- "Nearby Connections<br/>plotka: have / want / events" --> B["📱 Telefon B"]
  B <-- "Nearby" --> C["📱 Telefon C"]
  C -- "HTTP POST /api/sync (CBOR)<br/>torba →" --> N["💻 Węzeł sztabu<br/>Node 24 + SQLite"]
  N -- "← NODE_ACK, ASSIGN,<br/>podpisana migawka" --> C
  N -- "WebSocket" --> D["🖥️ Dashboard sztabu"]
```

- **Wszystko jest zdarzeniem, `id` = SHA-256 treści.** Niczego nie edytujemy, więc nie ma konfliktów zapisu, a to samo zgłoszenie z dziesięciu telefonów to jedno zdarzenie.
- **Podpis Ed25519 na każdym zdarzeniu.** Pośrednik niesie oryginalne bajty, więc podpis zostaje ważny po dowolnej liczbie przeskoków; podróbki węzeł odrzuca.
- **„Pomoc jedzie” tylko od zaufanego węzła.** Potwierdzenia i przydziały telefony przyjmują wyłącznie z kluczem węzła wbudowanym w aplikację.
- **Mały transfer:** binarny CBOR, telefony wymieniają tylko brakujące zdarzenia, najpierw SOS i ranni.

<details><summary><b>Szczegóły: architektura, synchronizacja, weryfikacja, priorytety, kanały</b></summary>

### Architektura

- **Telefon** trzyma *torbę*: własne i cudze zdarzenia, które niesie dalej. Przy każdym spotkaniu z innym telefonem rusza sesja plotki: `hello` → `have` (krótkie id, które mam) → `want` (których mi brakuje) → `events` (tylko brakujące). Nowe zdarzenie idzie od razu do połączonych sąsiadów.
- **Węzeł sztabu** (laptop w schronie albo serwer) przyjmuje torbę przez `POST /api/sync`, zapisuje w SQLite, odpowiada podpisanym potwierdzeniem `NODE_ACK`, przydziałami ekip `ASSIGN` i podpisaną *migawką* obrazu sytuacji. Migawka też płynie przez telefony, więc mapa aktualizuje się u ludzi, którzy nigdy nie byli przy węźle.
- **Dashboard** dostaje zmiany przez WebSocket w czasie rzeczywistym.

### Synchronizacja i konflikty danych

- **Wszystko jest zdarzeniem.** Zgłoszenia, SOS, zmiany zapasów, potwierdzenia, przydziały i zamknięcia to niezmienne rekordy. Niczego nie edytujemy, tylko dopisujemy, więc nie ma konfliktów zapisu.
- **`id` = SHA-256 treści.** To samo zgłoszenie otrzymane z dziesięciu telefonów to jedno zdarzenie. Duplikaty znikają same.
- **Stan liczą czyste funkcje** z `core/src/state/` (incydenty, wiarygodność, przydziały, prognoza zapasów), te same na telefonie i na dashboardzie. Wynik nie zależy od kolejności, w jakiej zdarzenia przyszły (test z losową kolejnością).
- **Pośrednik nie zmienia treści.** Telefony przechowują i wysyłają oryginalne bajty, więc podpis zostaje ważny po dowolnej liczbie przeskoków.
- **Po potwierdzeniu** telefony przestają nieść cudze dostarczone zgłoszenie, a 48-godzinny nagrobek blokuje jego powrót.

### Weryfikacja zgłoszeń i bezpieczeństwo

- Każde zdarzenie podpisane **Ed25519** kluczem urządzenia. Zmienione albo podrobione węzeł odrzuca i liczy w liczniku fałszywek.
- Dwa zgłoszenia tego samego typu w promieniu 50 m od różnych osób = incydent **zweryfikowany**. Inni mogą oznaczyć zgłoszenie jako „Już nieaktualne”.
- Limit zgłoszeń na godzinę od jednego autora chroni przed zalaniem sieci.
- „Pomoc jedzie” (`ASSIGN`) i potwierdzenia telefony przyjmują **tylko od zaufanego węzła**, którego klucz jest wbudowany w aplikację. Wszystko, co przychodzi z radia, z węzła czy z migawki, przechodzi przez jedną funkcję `ingest`.

### Priorytety i mały transfer

- Kolejka wysyłki (sesja plotki i sync z węzłem): SOS z rannymi, zgłoszenia z rannymi, pozostałe SOS, potem reszta.
- Format binarny CBOR, typ zdarzenia jako liczba. SOS i zgłoszenie mają ≤ 220 B (test rozmiaru), więc ten sam podpisany pakiet zmieści się w ramce LoRa, SMS-ie i ogłoszeniu Bluetooth. Migawka ≤ 24 KB.
- Synchronizacja z węzłem po odzyskaniu łącza bez kliknięcia (co 5 s).

### Kanały łączności

| Kanał | Zasięg | Stan |
|---|---|---|
| Telefony obok (Nearby Connections: BLE, Bluetooth, Wi-Fi) | ok. 70 m zmierzone w budynku hackathonu | ✅ działa |
| Wi-Fi schronu (węzeł) / internet | budynek / globalny | ✅ działa |
| Przycisk 📞 112 na każdym ekranie | — | ✅ działa |
| LoRa (moduły Meshtastic, 868 MHz) | 2–10 km | 📐 zaprojektowane |
| SMS | sieć operatora | 📐 zaprojektowane |
| Latarnia Bluetooth (BLE 5, Coded PHY) | do kilkuset m | 📐 zaprojektowane |

</details>

## Wdrożenie w gminie i co już istnieje

Trzy kroki, bez nowej infrastruktury: **(1)** aplikacja u mieszkańców, ok. 8 MB z mapą okolicy, do przekazania z telefonu na telefon (Quick Share) bez internetu; **(2)** sztab w schronie lub urzędzie: zwykły laptop z węzłem i mapą offline; **(3)** następny etap: praca w tle i bramki LoRa na remizach OSP.

| Rozwiązanie | Co ma | Czego brakuje |
|---|---|---|
| Bridgefy, Briar | sieć telefonów bez internetu | to tylko czat: bez sztabu, mapy i potwierdzeń |
| Meshtastic | zasięg kilometrów | wymaga dodatkowego radia |
| ATAK | mapa sytuacji dla służb | tylko dla przeszkolonych, nie zbiera zgłoszeń od mieszkańców |
| Ushahidi | mapa zgłoszeń dla sztabu | potrzebuje internetu lub SMS-a, weryfikacja ręczna |
| SOS satelitarne w iPhonie | SOS bez sieci komórkowej | tylko iPhone i tylko pod gołym niebem |

**ISKRA łączy to w jedno:** zwykły telefon, bez internetu, ze sztabem i odpowiedzią „Ekipa w drodze”.

<details><summary><b>Technologie</b></summary>

| Warstwa | Technologia |
|---|---|
| Telefon: ekrany | Capacitor 6 (Android 7.0+), React 19, Vite 7, Leaflet z `protomaps-leaflet`: mapa offline z kafelków OpenStreetMap wbudowanych w APK |
| Telefon: torba i plotka | TypeScript w WebView: torba w IndexedDB (Dexie), sesja plotki `hello` / `have` / `want` / `events`, oddawanie torby węzłowi przez HTTP w CBOR co 5 s |
| Telefon: radio i alarm (Kotlin) | Google Nearby Connections (`play-services-nearby`): BLE, Bluetooth i Wi-Fi bez parowania i bez klikania; wtyczka `Alarm`: latarka wzorem SOS i dźwięk po własnym SOS |
| Wspólny kod (`core/`) | TypeScript bez API przeglądarki i Node: deterministyczny CBOR (`cborg`), Ed25519 i SHA-256 (`@noble/ed25519` 3, `@noble/hashes`), `ingest`, priorytety, logika stanu |
| Węzeł (`server/`) | Node 24 (TypeScript bez kompilacji), `node:sqlite`, HTTP w CBOR, WebSocket (`ws`), mDNS (`bonjour-service`); podpisuje potwierdzenia, przydziały ekip i migawki |
| Sztab (`dashboard/`) | React 19, Vite 7, Leaflet z tą samą mapą offline; stan liczony tymi samymi funkcjami z `core/` |
| Rdzeń Kotlin (`app/android/mesh`) | CBOR, Ed25519 (BouncyCastle), `Ingest`, torba, `GossipSession`, `NodeLink`; JUnit na tych samych wektorach testowych co TypeScript |
| Testy i narzędzia | Vitest, JUnit, wspólne wektory `testvectors/`, symulator `tools/sim/`, wycinanie mapy offline `tools/map/` |

</details>

<details><summary><b>Struktura repozytorium</b></summary>

| Katalog | Zawartość |
|---|---|
| [core/](core/src/) | format zdarzeń, podpisy, `ingest`, priorytety; [core/src/state/](core/src/state/): incydenty, wiarygodność, przydziały, prognoza zapasów |
| [app/src/](app/src/) | ekrany telefonu; [app/src/mesh/](app/src/mesh/): plotka, torba, sync z węzłem |
| [app/android/](app/android/app/src/main/java/pl/jjboss/iskra/) | radio Nearby i alarm w Kotlinie; [app/android/mesh/](app/android/mesh/src/main/kotlin/pl/jjboss/iskra/mesh/): rdzeń pod pracę w tle |
| [server/](server/src/) | węzeł sztabu: HTTP, WebSocket, mDNS, podpisy |
| [dashboard/](dashboard/src/) | dashboard sztabu |
| [testvectors/](testvectors/) | wspólne wektory testowe TypeScript ↔ Kotlin |
| [seed/](seed/) | dane startowe: punkty, ekipy, zaufane węzły |
| [tools/](tools/) | symulator plotki, mapa offline, skrypty demo |
| `docs/` | dokumentacja projektowa: model danych, protokół, decyzje, makiety ekranów |

</details>

<details><summary><b>Słowniczek</b></summary>

| Pojęcie | Znaczenie |
|---|---|
| **Zdarzenie** | Podpisany, niezmienny rekord (SOS, zgłoszenie, zmiana zapasu…). `id` = SHA-256 jego treści. |
| **Torba** (`bag`) | Zdarzenia, które telefon niesie i rozsyła dalej: własne i cudze. |
| **Węzeł** | Serwer z pełnym dziennikiem: laptop w schronie albo serwer w internecie. Liczy obraz sytuacji i wystawia potwierdzenia. |
| **Migawka** | Obraz sytuacji policzony i podpisany przez węzeł. Też płynie przez sieć telefonów. |
| **Potwierdzenie** (`NODE_ACK`) | Podpisane przez zaufany węzeł zdarzenie „mam te zdarzenia”. Telefony przestają wtedy nieść dostarczone zgłoszenia. |
| **Plotka** (gossip) | Każdy, kto coś wie, mówi to każdemu, kogo spotka, kto tego jeszcze nie wie. |
| **Przeskok** (hop) | Jedno przekazanie telefon → telefon. |
| **Nearby Connections** | Biblioteka Google (Android) do łączenia telefonów w pobliżu przez BLE, Bluetooth i Wi-Fi, bez internetu i bez parowania. |

</details>
