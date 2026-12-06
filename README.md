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

## W 30 sekund

| | |
|---|---|
| **Problem** | Powódź, blackout, zawalony budynek: sieć komórkowa pada pierwsza. Zgłoszenie bez internetu nie dociera do nikogo. |
| **Rozwiązanie** | Natywna aplikacja na Androida, w której każdy telefon jest przekaźnikiem (Google Nearby Connections: BLE, Bluetooth, Wi-Fi). Do tego węzeł sztabu (laptop w schronie albo serwer) i dashboard koordynatora. |
| **Czym się różni** | Istniejące rozwiązania mają tylko kawałek: czat bez sztabu, radio wymagające dodatkowego sprzętu, mapę tylko dla służb albo SOS tylko na iPhonie. ISKRA łączy to w jedno. [Porównanie](#co-już-istnieje). |
| **Najmocniejsza strona** | **Jeden telefon, który dotrze do sztabu, oddaje zgłoszenia wszystkich.** [Jak to działa](#wystarczy-jeden-telefon-który-dotrze-do-sztabu). |
| **Co działa** | Cała pętla na prawdziwych telefonach bez internetu: zgłoszenie → telefon obok (ok. 6 s, zero kliknięć) → sztab → „Wyślij pomoc” → „Ekipa w drodze” z powrotem u zgłaszającego. [Szczegóły i sposób sprawdzenia](#stan-prototypu), [jak uruchomić](#jak-uruchomić). |
| **Prostota** | 2–3 dotknięcia do zgłoszenia, bez konta i logowania. Ta sama aplikacja na flagowcu **Galaxy S24** (Android 17) i 10-letnim budżetowcu **Galaxy A3 z 2016 r.** (Android 7.0, 1,5 GB RAM). Z mapą okolicy ma ok. 8 MB. |
| **Bezpieczeństwo** | Zgłoszenia podpisane Ed25519, `id` = SHA-256 treści: pośrednik może przekazać, ale nie zmienić; duplikaty znikają same. Potwierdzenia i przydziały ekip tylko od zaufanego węzła. |
| **Jakość** | 320 testów Vitest i 70 JUnit; ten sam format bajt w bajt w TypeScripcie i Kotlinie (wspólne wektory w `testvectors/`). |

## Co już istnieje

Każde rozwiązanie, które znaleźliśmy, ma tylko kawałek. Pełna analiza: [docs/RESEARCH.md](docs/RESEARCH.md).

| Rozwiązanie | Co ma | Czego brakuje |
|---|---|---|
| Bridgefy, Briar | sieć telefonów bez internetu | to tylko czat: bez sztabu, mapy i potwierdzeń |
| Meshtastic | zasięg kilometrów | wymaga dodatkowego radia |
| ATAK | mapa sytuacji dla służb | tylko dla przeszkolonych, nie zbiera zgłoszeń od mieszkańców |
| Ushahidi | mapa zgłoszeń dla sztabu | potrzebuje internetu lub SMS-a, weryfikacja ręczna |
| SOS satelitarne w iPhonie | SOS bez sieci komórkowej | tylko iPhone i tylko pod gołym niebem |

**ISKRA łączy to w jedno:** zwykły telefon, bez internetu, ze sztabem i odpowiedzią „Ekipa w drodze”.

## Historyjka 1: pokój pełen ludzi, zero internetu

1. **Ania widzi wypadek.** Jej telefon jest w trybie samolotowym. Naciska SOS (przytrzymanie 2 s) albo „Zgłaszam” → „Wypadek” → „Są ranni”. Zgłoszenie od razu trafia do *torby* telefonu; przez 5 s można je cofnąć.
2. **Telefon obok sam je bierze.** Telefony z ISKRĄ wymieniają listy znanych zdarzeń i dosyłają brakujące, najpierw SOS, potem medyczne. Odbiorca widzi „📡 z sieci telefonów, 1 przeskok”.
3. **Ktoś w łańcuchu dociera do sztabu.** Wystarczy, że jeden telefon jest w Wi-Fi węzła albo ma internet. Dashboard pokazuje incydent na mapie: SOS na górze, dwa zgłoszenia z jednego miejsca łączą się w jeden „zweryfikowany” incydent, widać, którędy przyszło.
4. **Odpowiedź wraca tą samą drogą.** Koordynator klika „Wyślij pomoc”. Podpisane potwierdzenie i przydział ekipy płyną z powrotem przez telefony, także do telefonu Ani, który nigdy nie był w sieci sztabu. Telefony przestają wtedy nieść dostarczone zgłoszenie.

<p align="center"><img src="docs/img/dash.jpg" width="820" alt="Dashboard sztabu: mapa offline z incydentami i punktami, panel Pilne z SOS na górze i przyciskami Wyślij pomoc"></p>
<p align="center"><sub>Dashboard sztabu: panel „Pilne”, mapa offline z OpenStreetMap, „Wyślij pomoc” jednym kliknięciem.</sub></p>

### Wystarczy jeden telefon, który dotrze do sztabu

- **Same się wymieniają.** Telefony obok przekazują sobie zgłoszenia, bez dotknięcia.
- **Każdy niesie wszystkich.** Zgłoszenia z różnych miejsc i odległości zbierają się w każdym telefonie (ekran „Łączność” pokazuje „niosę N zgłoszeń”).
- **Jeden wystarczy.** Sztab nie musi mieć łączności z każdym. Pierwszy telefon, który do niego dotrze, na przykład ratownika albo kogoś, kto idzie do schronu, oddaje zgłoszenia wszystkich naraz.

Rozchodzi się to szybko: symulator tego samego protokołu (`npm run sim`, realne czasy łączenia Nearby, 10% nieudanych prób) daje medianę czasu, po którym zgłoszenie ma *każdy* telefon w sali: **10 telefonów: 16 s, 30: 32 s, 100: 53 s**.

## Historyjka 2: pustkowie, nikogo w promieniu 5 km

Żadne radio w telefonie nie ma 5 km zasięgu, więc telefon rannego wspina się po **drabinie kanałów**: próbuje wszystkich naraz, od najtańszego, aż sztab potwierdzi odbiór.

> **To docelowy scenariusz.** Latarnia BLE, LoRa i praca w kieszeni przy zgaszonym ekranie są zaprojektowane, ale jeszcze nie działają; dziś ISKRA musi być na ekranie (zob. [ograniczenia](#stan-prototypu) i tabelę poniżej).

1. **Latarnia.** Telefon rannego nadaje SOS w ogłoszeniach Bluetooth, godzinami, przy małym zużyciu baterii.
2. **Przechodzień.** Po 20 minutach drogą przejeżdża auto. Telefon kierowcy z ISKRĄ, w kieszeni, sam łapie SOS i bierze je do torby.
3. **Zasięg.** 3 km dalej auto łapie sieć i telefon kierowcy oddaje SOS węzłowi w internecie.
4. **Sztab** wysyła ekipę, a potwierdzenie wraca. Równolegle, jeśli ranny ma moduł LoRa, SOS leci 2–10 km prosto do bramki przy sztabie.

| Kanał | Zasięg | Stan |
|---|---|---|
| Internet | globalny | ✅ działa |
| Wi-Fi schronu (węzeł) | budynek | ✅ działa |
| Telefony obok (Nearby Connections) | 10–100 m | ✅ działa |
| LoRa (moduły Meshtastic, 868 MHz) | 2–10 km | 📐 zaprojektowane |
| SMS (u części operatorów przez satelitę) | sieć operatora | 📐 zaprojektowane |
| Latarnia Bluetooth (BLE 5, Coded PHY) | do kilkuset m | 📐 zaprojektowane |
| Przycisk 📞 112 na każdym ekranie | — | ✅ działa |

SOS już dziś ma najwyżej 220 B (test rozmiaru w `core/test`), więc ten sam podpisany pakiet zmieści się w ramce LoRa, SMS-ie i ogłoszeniu Bluetooth. Projekt dalekiego zasięgu: [docs/DALEKI_ZASIEG.md](docs/DALEKI_ZASIEG.md).

## Prosta, żeby działała zawsze

Każda dodatkowa funkcja to coś, co może zawieść w kryzysie, więc świadomie zostawiliśmy minimum.
- **2–3 dotknięcia do zgłoszenia**: wielkie przyciski, wysoki kontrast, bez konta i logowania.
- **Ta sama aplikacja na każdym telefonie**: sprawdzona na Galaxy S24 (Android 17) i Galaxy A3 z 2016 r. (Android 7.0), zgłoszenia przechodzą między nimi w obie strony.
- **Rozdawana bez internetu**: ok. 8 MB razem z mapą okolicy, więc można ją przekazać z telefonu na telefon przez Quick Share.

## Dlaczego sztab może temu ufać

- **Nie do podrobienia.** Każde zgłoszenie jest podpisane cyfrowo (Ed25519). Obcy telefon może je przekazać, ale nie zmienić. Zmienione albo podrobione sztab odrzuca i pokazuje licznik fałszywek.
- **Jeden wypadek, jedna karta.** `id` zgłoszenia to skrót SHA-256 jego treści, więc ten sam wypadek otrzymany z dziesięciu telefonów to jedno zdarzenie. Dwóch niezależnych świadków w jednym miejscu to incydent „zweryfikowany”.
- **„Pomoc jedzie” tylko od sztabu.** Potwierdzenia i przydziały ekip telefony przyjmują tylko od zaufanego węzła sztabu, którego klucz jest wbudowany w aplikację.

## Wdrożenie w gminie

Trzy kroki, bez nowej infrastruktury:
1. **Aplikacja u mieszkańców**: instalacja ze sklepu albo z telefonu sąsiada, bez internetu.
2. **Sztab w schronie lub urzędzie**: zwykły laptop z węzłem i mapą okolicy offline; koordynator widzi zgłoszenia i wysyła ekipy.
3. **Bramki LoRa na remizach OSP** (następny etap): zasięg kilku kilometrów tam, gdzie nie ma ludzi ani sieci.

## Stan prototypu

Stan na 6.12.2026. Każdy punkt ze sposobem sprawdzenia: [docs/STAN_UC.md](docs/STAN_UC.md).

**Sprawdzone na prawdziwych telefonach** (Galaxy S24 i Galaxy A3 z Androidem 7.0 w trybie samolotowym, laptop jako węzeł):
- zgłoszenie zagrożenia bez internetu w 2–3 dotknięciach; SOS z 5 s na „Cofnij”;
- zgłoszenie samo, bez dotknięcia, przechodzi na telefon obok (ok. 6 s od zapisu, w tym 5 s na „Cofnij”), a stamtąd do węzła;
- sztab widzi incydent na dashboardzie (SOS na górze, liczba zgłoszeń, wiarygodność, kanał), wybiera ekipę i klika „Wyślij pomoc”;
- „✓ dotarło do sztabu” i „🚑 Ekipa w drodze” wracają przez sieć telefonów także do telefonu, który nigdy nie był w sieci węzła;
- pasek sieci („1 telefon obok · niosę 0 · sztab: przed chwilą”), punkty wody, prądu i schronień z zapasami i prognozą, podpisana migawka sytuacji przekazywana przez sieć telefonów;
- czuwanie po własnym SOS: latarka wzorem SOS i alarm na S24; harmonogram (pytanie po 3 min, alarm po 4 min) sprawdzony testami.

**Sprawdzone testami automatycznymi** (Vitest i JUnit): łączenie zgłoszeń z jednego miejsca w jeden zweryfikowany incydent, odsiewanie fałszywych alarmów („Już nieaktualne”), odrzucanie podrobionych podpisów i potwierdzeń od niezaufanych węzłów, plotka na 2–10 telefonach bez duplikatów, ten sam format bajt w bajt w TypeScripcie i Kotlinie.

**Ograniczenia prototypu (uczciwie):**
- Aplikacja musi być na ekranie. Praca w kieszeni przy zgaszonym ekranie wymaga usługi w Kotlinie (`MeshService`): jej rdzeń (torba, plotka, `Ingest`, `NodeLink`) jest napisany i przetestowany w `app/android/mesh`, ale jeszcze niepodpięty.
- Adres węzła jest ustawiany przy budowaniu APK. Węzeł ogłasza się przez mDNS, a szukanie po stronie telefonu (`NodeDiscovery`) jest napisane, ale niepodpięte.
- Kanały dalekiego zasięgu (LoRa, SMS, latarnia BLE) są na razie tylko w projekcie.

## Architektura

```mermaid
flowchart LR
  A["📱 Telefon A<br/>(świadek, bez internetu)"] <-- "Nearby Connections<br/>plotka: have / want / events" --> B["📱 Telefon B"]
  B <-- "Nearby" --> C["📱 Telefon C"]
  C -- "HTTP POST /api/sync (CBOR)<br/>torba →" --> N["💻 Węzeł<br/>Node 24 + SQLite"]
  N -- "← NODE_ACK, ASSIGN,<br/>podpisana migawka" --> C
  N -- "WebSocket" --> D["🖥️ Dashboard sztabu"]
```

- **Wszystko jest zdarzeniem.** Zgłoszenia, SOS, zmiany zapasów, potwierdzenia i przydziały to podpisane, niezmienne rekordy. Stan sytuacji liczą czyste funkcje w `core/src/state/`, te same w telefonie i na dashboardzie.
- **Pośrednik nie dotyka treści.** Telefony przechowują i wysyłają oryginalne bajty (`raw`), nigdy nie kodują cudzego zdarzenia ponownie, więc podpis zostaje ważny po dowolnej liczbie przeskoków.
- **Jedna ścieżka przyjmowania.** Wszystko, co przychodzi z radia, z węzła czy z migawki, przechodzi przez jeden `ingest` (weryfikacja podpisu, deduplikacja, zaufanie do węzła).

### Gdzie szukać kodu

| Co | Gdzie |
|---|---|
| Format zdarzeń, podpisy, `ingest`, priorytety | [core/src/](core/src/) (`events.ts`, `codec.ts`, `crypto.ts`, `ingest.ts`, `prioritize.ts`) |
| Obraz sytuacji: incydenty, wiarygodność, przydziały, prognoza zapasów | [core/src/state/](core/src/state/) |
| Plotka telefon ↔ telefon, torba, sync z węzłem (TS w WebView) | [app/src/mesh/](app/src/mesh/) (`gossip.ts`, `bag.ts`, `sync.ts`) |
| Radio Nearby i alarm (Kotlin) | [app/android/app/src/main/java/pl/jjboss/iskra/](app/android/app/src/main/java/pl/jjboss/iskra/) (`nearby/NearbyPlugin.kt`, `alarm/AlarmPlugin.kt`) |
| Rdzeń telefonu w Kotlinie (pod pracę w tle) | [app/android/mesh/](app/android/mesh/src/main/kotlin/pl/jjboss/iskra/mesh/) (`GossipSession.kt`, `Ingest.kt`, `NodeLink.kt`) |
| Ekrany telefonu | [app/src/screens/](app/src/screens/) |
| Węzeł: HTTP, WebSocket, mDNS, podpisy potwierdzeń | [server/src/](server/src/) |
| Dashboard sztabu | [dashboard/src/](dashboard/src/) |
| Wspólne wektory testowe TS ↔ Kotlin | [testvectors/](testvectors/) |
| Symulator plotki, wycinanie mapy offline | [tools/sim/](tools/sim/), [tools/map/](tools/map/) |

## Technologie

| Warstwa | Technologia |
|---|---|
| Telefon: ekrany | Capacitor 6 (Android 7.0+), React 19, Vite 7, Leaflet z `protomaps-leaflet`: mapa offline z kafelków OpenStreetMap wbudowanych w APK |
| Telefon: torba i plotka | TypeScript w WebView: torba w IndexedDB (Dexie), sesja plotki (`hello` / `have` / `want` / `events`), oddawanie torby węzłowi przez HTTP w CBOR co 5 s |
| Telefon: radio i alarm (Kotlin) | Google Nearby Connections (`play-services-nearby`): BLE, Bluetooth i Wi-Fi, bez parowania i bez klikania; wtyczka `Alarm`: latarka wzorem SOS i dźwięk alarmu |
| Wspólny kod (`core/`) | TypeScript bez API przeglądarki i Node: deterministyczny CBOR (`cborg`), Ed25519 i SHA-256 (`@noble/ed25519` 3, `@noble/hashes`), `ingest`, priorytety, logika stanu |
| Węzeł (`server/`) | Node 24 (TypeScript bez kompilacji), `node:sqlite`, HTTP `POST /api/sync` w CBOR, WebSocket (`ws`), mDNS (`bonjour-service`); podpisuje potwierdzenia, przydziały ekip i migawki |
| Sztab (`dashboard/`) | React 19, Vite 7, Leaflet z tą samą mapą offline; stan liczony tymi samymi funkcjami z `core/` |
| Rdzeń Kotlin (`app/android/mesh`, niepodpięty) | CBOR, Ed25519 (BouncyCastle), `Ingest`, torba, `GossipSession`, `NodeLink`; JUnit na tych samych wektorach co TS |
| Testy i narzędzia | Vitest, JUnit, wektory `testvectors/`, symulator `tools/sim/`, mapa offline `tools/map/` |

## Jak uruchomić

Potrzebne: Node 24+, a do APK JDK 17, Android SDK i telefon z Androidem 7.0+ i Usługami Google Play. Polecenia uruchamiaj w korzeniu repo (na Windowsie nie z WSL).

```bash
npm install
npm test                       # Vitest: core, węzeł, aplikacja, dashboard, dane startowe, symulator
npm run keygen -- --add        # raz na laptop: klucz węzła w server/data/node.key (poza repo) i jego klucz publiczny w seed/nodes.json
```

**Podgląd bez telefonu.** Aplikacja działa w przeglądarce z atrapą radia, ale na prawdziwych, podpisanych zdarzeniach z `core/`. Każde polecenie w osobnym terminalu:
```bash
npm run dev -w server          # węzeł, port 5080
npm run dev -w dashboard       # sztab: http://localhost:5174
npm run dev -w app             # telefon: http://localhost:5173
```

**Telefony.** Krok po kroku, z testem radia: [app/TEST_RADIA.md](app/TEST_RADIA.md). Polecenia poniżej są w składni Git Basha; w PowerShellu zamiast `VITE_NODE_URL=… npm run …` najpierw ustaw `$env:VITE_NODE_URL='http://<IP laptopa>:5080'`.
```bash
npm run seed:snapshot                                         # raz po keygen: migawka startowa do APK, podpisana kluczem węzła
VITE_NODE_URL=http://<IP laptopa>:5080 npm run build -w app   # bez zmiennej: http://192.168.137.1:5080 (laptop jako hotspot Windows)
cd app && npx cap sync android
cd android && ./gradlew test assembleDebug                    # testy JUnit i APK
adb install -r app/build/outputs/apk/debug/app-debug.apk      # na każdy telefon
```
Na laptopie: `npm run build -w dashboard`, potem `npm run dev -w server`. Węzeł poda dashboard pod `http://<IP laptopa>:5080/`.

- Klucz węzła musi być w `seed/nodes.json` przed zbudowaniem APK, inaczej telefony odrzucą jego potwierdzenia i przydziały.
- W sieci laptopa wystarczy jeden telefon. Pozostałe mogą być w trybie samolotowym z ręcznie włączonym Bluetoothem i Wi-Fi: ich zgłoszenia dojdą przez telefony obok.
- Telefon nie widzi węzła: w zaporze Windows reguła przychodząca TCP 5080 dla `node.exe`. Sprzęt i sieć demo: [docs/SPRZET_I_SRODOWISKO.md](docs/SPRZET_I_SRODOWISKO.md).

**Symulator** rozchodzenia się zgłoszeń dla 10, 30 i 100 telefonów: `npm run sim` (wyniki i wykres w `tools/sim/out/`).

## Dokumentacja

| Plik | Co ustala | Kto czyta najpierw |
|---|---|---|
| [docs/FUNKCJE.md](docs/FUNKCJE.md) | Pełna lista funkcji aplikacji z etapami | wszyscy |
| [docs/SCENARIUSZE.md](docs/SCENARIUSZE.md) | Dwa scenariusze, drabina kanałów, scenariusz demo, co mówimy jury | wszyscy |
| [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md) | Komponenty, stos, struktura repo, przepływy danych | wszyscy |
| [docs/MODEL_DANYCH.md](docs/MODEL_DANYCH.md) | **Kontrakt danych:** format na łączu, typy zdarzeń, przechowywanie, migawka, potwierdzenia | wszyscy, przed kodem |
| [docs/PROTOKOL_MESH.md](docs/PROTOKOL_MESH.md) | Protokół plotkowy telefon ↔ telefon przez Nearby Connections | Android, core |
| [docs/DALEKI_ZASIEG.md](docs/DALEKI_ZASIEG.md) | Pustkowie: latarnia BLE, LoRa (Meshtastic), SMS, satelita, internet | Android, węzeł |
| [docs/LOGIKA.md](docs/LOGIKA.md) | Stan liczony ze zdarzeń: priorytety, deduplikacja, wiarygodność, prognoza | core, dashboard |
| [docs/INTERFEJS.md](docs/INTERFEJS.md) | Ekrany telefonu i dashboardu, teksty, stany sieci | UI |
| [docs/SPRZET_I_SRODOWISKO.md](docs/SPRZET_I_SRODOWISKO.md) | **Czego potrzebujemy:** telefony, moduły LoRa, narzędzia, uprawnienia, konfiguracja | wszyscy, najpierw |
| [docs/PLAN.md](docs/PLAN.md) | Etapy, spike'i, historyjki z kryteriami akceptacji, podział pracy, testy, ryzyka | wszyscy |
| [docs/PRZYPADKI_UZYCIA.md](docs/PRZYPADKI_UZYCIA.md) | Zakres hackathonu: przypadki użycia UC-1…UC-13 z kryteriami | wszyscy |
| [docs/STAN_UC.md](docs/STAN_UC.md) | Co z przypadków użycia działa i jak to sprawdziliśmy | wszyscy, przed demo |
| [docs/DECYZJE.md](docs/DECYZJE.md) | Decyzje, co zastąpiły z projektu PWA, otwarte pytania | wszyscy |
| [CLAUDE.md](CLAUDE.md) | Zasady pracy dla ludzi i agentów AI, git | wszyscy, agenci |
| [docs/RESEARCH.md](docs/RESEARCH.md), [docs/JAKOSC_DANYCH.md](docs/JAKOSC_DANYCH.md) | Tło z projektu PWA: podobne rozwiązania, jakość danych od ludzi | do prezentacji |
| [docs/Zadanie-SW.pdf](docs/Zadanie-SW.pdf) | Treść zadania i kryteria oceny | wszyscy |

**Pierwszeństwo przy sprzeczności:** MODEL_DANYCH.md → PROTOKOL_MESH.md → DECYZJE.md → reszta.

> Wcześniejszy projekt (PWA, przekazywanie kodem QR) jest w tagu [`v1-pwa`](https://github.com/Franio2018/BHL/tree/v1-pwa); dlaczego ją zastąpiliśmy: [docs/DECYZJE.md](docs/DECYZJE.md), pkt 2.

<details><summary><b>Słowniczek</b></summary>

| Pojęcie | Znaczenie |
|---|---|
| **Zdarzenie** | Podpisany, niezmienny rekord (SOS, zgłoszenie, zmiana zapasu…). `id` = SHA-256 jego treści. |
| **Torba** (`bag`) | Zdarzenia, które telefon niesie i rozsyła dalej: własne i cudze. |
| **Węzeł** | Serwer z pełnym dziennikiem: laptop w schronie (sieć lokalna) albo serwer w internecie. Liczy obraz sytuacji i wystawia potwierdzenia. |
| **Migawka** | Obraz sytuacji policzony i podpisany przez węzeł. Też płynie przez sieć telefonów. |
| **Potwierdzenie** (`NODE_ACK`) | Podpisane przez zaufany węzeł zdarzenie „mam te zdarzenia”. Telefony usuwają wtedy dostarczone zdarzenia z torby. |
| **Plotka** (gossip) | Każdy, kto coś wie, mówi to każdemu, kogo spotka, kto tego jeszcze nie wie. |
| **Przeskok** (hop) | Jedno przekazanie telefon → telefon. |
| **Nearby Connections** | Biblioteka Google (Android) do łączenia telefonów w pobliżu przez BLE, Bluetooth i Wi-Fi, bez internetu i bez parowania. |
| **Latarnia** (beacon) | Tryb, w którym telefon poszkodowanego nadaje SOS w ogłoszeniach BLE, żeby przechwycił je przechodzień. |
| **LoRa / Meshtastic** | Radio dalekiego zasięgu (km) w paśmie 868 MHz. Meshtastic to otwarty firmware do tanich modułów LoRa, łączonych z telefonem przez Bluetooth. |

</details>
