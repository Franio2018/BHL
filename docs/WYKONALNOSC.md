# Audyt wykonalności planu ISKRA (DEMO)

> **Uwagi do audytu (przegląd, 5.12 ok. 16:10).** Audyt robił osobny agent z celowo restrykcyjnymi zasadami. Czytając, uwzględnij:
> 1. **Skala niedoboru jest zawyżona.** Mnożniki ×1,5 / ×2 nie uwzględniają, że kod generują agenci (CLAUDE.md). Wiarygodny jest wynik z surowego planu: ~46,5 h potrzeba (kod + integracja) przy ~36 h dostępnych, czyli brak ~25%, a nie 2,4×. Cięcia są potrzebne, ale wystarczą pozycje 1–8 z sekcji 6 i rezygnacja z podkładu mapy.
> 2. **B-3 (zaufanie Chrome na Androidzie do CA użytkownika) to prawdopodobnie fałszywy alarm.** Chrome na Androidzie akceptuje certyfikaty CA dodane przez użytkownika (na tym opiera się debugowanie przez mitmproxy/Charles). Test 5 min i tak zrobić. Jeśli Android nie przyjmie `rootCA.pem`, zmienić rozszerzenie na `.crt`.
> 3. **„`BarcodeDetector` na Chrome Android od 158” to najpewniej błędny odczyt caniuse.** Sprawdzić jedną linijką na S24: `await BarcodeDetector.getSupportedFormats()`.
> 4. **Bez zastrzeżeń:** B-1 (tryb samolotowy wyłącza hotspot), B-4 (zapora i profil sieci), port 8443, testy offline tylko po buildzie, API `@noble/ed25519` v3. Te punkty są już wpisane do CLAUDE.md, DECYZJE (B13, C7) i definicji „gotowe” w USER_STORIES.
> 5. **Do decyzji zespołu (niewpisane):** cięcia z sekcji 6, zastąpienie telefonów A/B przeglądarką na laptopie (B-2), QR w wariancie laptop → S24, minimalna „reakcja” (ASSIGN + status własnego SOS w migawce) zamiast US-12/US-14, przesunięcie punktu kontrolnego 22:00 na 00:00.
> 6. **Stan po PR #6 (5.12, wieczór):** B3 ✅ (6 kategorii), C1 ✅ (US-09 robi Os. 1; tabele w sekcjach 3 i 4 podają podział sprzed tej zmiany), C2 ❌ (zostaje `mkcert` jako baza, a flaga jako zapas; test B-3 nadal obowiązuje), B8 ✅, B16 i B17 ✅ przez B22. C7 poprawione w #12. Sprzeczność 5 z sekcji 8 (`.gitignore` a klucz „seed”) trafiła do DECYZJE B24.

Stan na **sobotę 5.12.2026, 15:44** (`date`). W repo nie ma ani jednej linii kodu: brakuje `core/`, `app/` i `server/`, a ostatnie 30 commitów zmienia tylko dokumenty. Obliczenia zaczynam od **16:00**.

## 1. Werdykt w 3 zdaniach
**Plan DEMO w obecnym kształcie jest niewykonalny.** Po mnożnikach i z integracją potrzeba ~85 h pracy, a 3 osoby mają do zamrożenia o 09:00 realnie ~36 h, czyli **2,4 raza za mało**. Nawet bez mnożników plan (41,5 h kodu + 5 h integracji) nie mieści się w 36 h. Plan da się zrealizować **tylko po cięciach podjętych teraz, a nie o 22:00**: trzeba zejść do ~40% zakresu. Do tego dochodzi bloker sprzętowy, którego plan nie zauważa: S24 jest jednocześnie hotspotem i jedynym telefonem demo, a scenariusz wymaga trybu samolotowego, który najpewniej wyłącza hotspot.

---

## 2. 🔴 Blokery

### B-1. Tryb samolotowy na S24 wyłącza hotspot, a hotspot wyłącza całe demo
- **Dowód:** brak testu na urządzeniu. Android przy włączaniu trybu samolotowego wyłącza tethering. Według DECYZJE B13 po ponownym włączeniu hotspotu Android losuje pulę adresów, wtedy certyfikat dla `10.197.44.29` przestaje pasować, a PWA (Service Worker i IndexedDB są przypisane do originu) przepada. **Definicja „gotowe” w USER_STORIES wymaga trybu samolotowego na telefonie.**
- **Test (5 min):** włącz tryb samolotowy na S24 i sprawdź, czy hotspot działa. Potem włącz z powrotem Wi-Fi i hotspot i sprawdź `ipconfig` na laptopie.
- **Plan B:** S24 nigdy nie wchodzi w tryb samolotowy. Brak internetu pokazujemy, wyłączając dane komórkowe. Stan „offline wobec węzła” uzyskujemy po stronie węzła: laptop rozłącza Wi-Fi albo zatrzymujemy serwer. Zapas na wypadek zmiany puli: od razu wygenerować `mkcert` z dodatkowym SAN `192.168.137.1` (stały adres hotspotu Windows) i sprawdzić, czy hotspot Windows włącza się bez internetu (niesprawdzone, zob. C7).

### B-2. Jeden telefon, a scenariusz zakłada 3 (A, B, C) plus hotspot
- **Dowód:** DECYZJE sekcja 0: „potwierdzony 1 (Galaxy S24)”. QR telefon→telefon (krok 3), dwa zgłoszenia z dwóch telefonów (krok 2) i dwie edycje offline (krok 5) wymagają co najmniej 2 urządzeń mobilnych.
- **Test (15 min):** zebrać od zespołu listę telefonów (model, Android lub iOS, wersja Chrome).
- **Plan B (rekomendowany):** rolę telefonu A/B pełni **Chrome na drugim laptopie** z tą samą PWA. Zgłoszenia i pozycje pochodzą z trybu demo (T-03), więc GPS nie jest potrzebny. Krok 3 to **laptop → S24**: laptop wyświetla animowany QR, a S24 skanuje go tylną kamerą. Wariant telefon → laptop (kamera laptopa czyta ekran telefonu) odradzam: QR wersji 15 ma 77×77 modułów, a kamerka 720p z autofokusem i odblaskiem ekranu to duże ryzyko. Poza tym `BarcodeDetector` nie działa w Chrome na Windows (zob. spike S-4), więc zostaje sam `jsQR`. Uczciwie na scenie: „drugi telefon symuluje przeglądarka”.

### B-3. Zaufanie Chrome na Androidzie do certyfikatu CA dodanego przez użytkownika: niepotwierdzone
- **Dowód:** żaden przeczytany dokument tego nie rozstrzyga. FAQ Chrome Root Store (chromium.googlesource.com, `chrome_root_store/faq.md`) mówi, że weryfikator Chrome działa na Androidzie od Chrome 115, ale lokalne decyzje zaufania opisuje tylko dla Windows i macOS. Dokumentacja Androida (developer.android.com, `security-config`) podaje, że od API 24 aplikacje domyślnie ufają tylko magazynowi systemowemu, ale nie mówi nic o Chrome. README mkcert nie wymienia Androida wśród obsługiwanych magazynów. **Nie oznaczam tego jako OK.**
- **Test (15 min, teraz):** skopiuj `rootCA.pem` (z `mkcert -CAROOT`, bez klucza!) na S24, zainstaluj go w Ustawieniach (Zabezpieczenia → Inne ustawienia → Zainstaluj z pamięci → Certyfikat CA; telefon wymaga blokady ekranu) i otwórz w Chrome `https://10.197.44.29:<port>` z serwerem testowym (S-3). Sprawdź kłódkę, `isSecureContext`, Service Worker i `wss://`.
- **Plan B:** flaga `chrome://flags/#unsafely-treat-insecure-origin-as-secure` z `http://10.197.44.29:<port>` (C2). Serwer musi wtedy umieć działać po HTTP, a strona używa `ws://` (ten sam origin, więc nie ma mixed content). Przełącznik HTTP/HTTPS trzeba dodać w serwerze od pierwszego dnia.

### B-4. Profil sieci w Windows i zapora: dokumenty każą zrobić coś, co może zepsuć działający stan
- **Dowód (`Get-NetConnectionProfile`, `Get-NetFirewallRule`):** sieć „Galaxy S24 BABF 2” ma profil **Public**. Jedyne reguły przychodzące dla `C:\program files\nodejs\node.exe` (TCP i UDP) mają **Profile = Public**. Po przełączeniu sieci na **Private** (zalecenie z B13 i CLAUDE.md) te reguły przestaną obowiązywać i Node może zostać zablokowany.
- **Test (10 min):** z S24 otwórz `https://10.197.44.29:<port>` przy profilu Public, potem przełącz na Private i sprawdź ponownie.
- **Plan B:** jawna reguła dla portu węzła z profilem `Any` (wymaga uprawnień administratora; robi to właściciel laptopa).
- Przy okazji: **port 8443 na 127.0.0.1 zajmuje Docker** (`com.docker.backend.exe`, PID 18788), więc `wss://localhost:8443` w moim teście trafił do Dockera i dostał błąd certyfikatu. Wybierzcie inny port, np. 5443.

### B-5. Ścieżka krytyczna przechodzi przez jedną osobę (Os. 1) i kończy się po 04:00
Szczegóły w sekcji 5. Bez przeniesienia części pracy Os. 1 na inne osoby pierwszy pełny przepływ pojawi się około 03:00–04:30.

### B-6. Pozycja GPS w scenariuszu: bez trybu demo deduplikacja nie zadziała
- **Dowód:** US-03 czeka na fix najwyżej 3 s. W budynku bez A-GPS (tryb samolotowy) zimny fix trwa zwykle od kilkudziesięciu sekund do kilku minut albo się nie udaje (założenie 4 w USE_CASES mówi to samo). Zgłoszenie bez `pos` jest „miejscem nieznanym” i **nie jest łączone** (MODEL_DANYCH pkt 3, C9). Krok 2 demo (połączenie dwóch zalań w jeden incydent) wtedy nie zadziała.
- **Plan B:** stałe pozycje z T-03 to obowiązkowy przełącznik demo, a nie opcja. Geolokalizacji w trybie samolotowym na S24 nie sprawdziłem (zob. sekcja 8).

---

## 3. Tabela historyjek

Mnożniki: ×1,5 dla każdego elementu, bo w repo nie ma kodu. ×2 dla technologii, których zespół najpewniej używa pierwszy raz: certyfikat CA na Androidzie, animowany QR i kamera, kafelki offline, `vite-plugin-pwa`. **Założenie, bo plan nie podaje doświadczenia zespołu.**

| ID | Os. | Plan h | Realnie h | Werdykt | Największe ryzyko | Dowód / źródło |
|---|---|---|---|---|---|---|
| Szkielet B20 (poza budżetem) | 1 | 0 (0,5 w B20) | 0,75–1 | ⚠️ | Vite 8 + `vite-plugin-pwa` 2.0 + workspaces + TS: pierwsza konfiguracja | `npm view`: vite 8.4.1, vite-plugin-pwa 2.0.0 (peer: `vite ^8.0.0`), vitest 5.1.2 |
| T-01 | 1 | 2 | 3 | ⚠️ | 2 h na events + verify + MemoryStore + **DexieStore + SqliteStore** to za mało. Dokumenty podają **nieaktualne API** `ed.etc.sha512Sync` (C7), a w v3 jest `ed.hashes.sha512` | spike S-2; README `@noble/ed25519` 3.2.0 („etc: hashes are now set in `hashes` object”) |
| T-02 | 1 | 2 | 4 | ❌ bez testu B-3 | CA na Androidzie, zapora, profil sieci, port | S-3 (strona serwera OK), B-3 i B-4 niesprawdzone na telefonie |
| T-03 | 3 | 1 | 1,5 | ✅ | Migawka liczona przy buildzie wymaga gotowej `snapshot()` z core | MODEL_DANYCH pkt 5 |
| US-01 SOS | 2 | 1,5 | 2,25 | ✅ | Wibracja i pierścień postępu to drobiazgi | — |
| US-02 Cofnij | 2 | 0,5 | 0,75 | ✅ | Opóźnienie 5 s przed sync wymaga współpracy z klientem sync (Os. 1) | B4 |
| US-03 bez fixu | 2 | 1 | 1,5 | ⚠️ | `watchPosition` + `LOCATION_UPDATE` niesprawdzalne w budynku, zob. B-6 | — |
| US-04 Zgłaszam + ranni | 2 | 2 | 3 | ✅ | B3 (kategorie) nadal bez decyzji | DECYZJE B3: pole „Decyzja” puste |
| US-05 mapa offline | 2 | 3 | 6 | ❌ w tej postaci | Źródło kafelków nierozstrzygnięte (B12 puste, dzielnica niewybrana). PMTiles i `protomaps-leaflet` to nowa technologia, a regulamin OSM zabrania masowego pobierania | DECYZJE B12, UC-12 |
| US-06 filtr | 2 | 1 | 1,5 | ✅ (do cięcia) | — | — |
| US-07 sync | 1 | 3 | 4,5 | ⚠️ | Klient sync żyje w `app/` (cudzy katalog), cykl 10 s + `online` + ack/reject | MODEL_DANYCH pkt 7 |
| US-08 rozsyłanie | 1 | 2 | 3 | ✅ technicznie | `ws` + `node:sqlite` działają (S-1, S-3). W budżecie brakuje `snapshot()`/`points()`/`merge()` | S-1, S-3 |
| US-09 nadawanie QR | 2 | 2 | 4 | ⚠️ | Wake Lock wymaga HTTPS, więc nie zadziała z planem B-3 bez flagi | MDN Screen Wake Lock: „only in secure contexts”; Chrome 84 |
| US-10 odbiór QR | 2 | 3 | 6 | ❌ telefon→telefon / ⚠️ laptop→S24 | 1 telefon (B-2). Według caniuse `BarcodeDetector` na Chrome Android jest „Supported” dopiero od 158, a dokumentacja Chrome mówi „Google Play Services are required on Android”. `jsQR` w Workerze to dodatkowa praca | developer.chrome.com/docs/capabilities/shape-detection; caniuse mdn-api_barcodedetector |
| US-11 zły podpis | 1 | 0,5 | 0,75 | ✅ | — | S-2: `verify tampered false` |
| US-12 priorytety | 1 | 1,5 | 2,25 | ✅ | — | — |
| US-13 PN-Counter | 1 | 1,5 | 2,25 | ✅ | Na scenie potrzebne 2 urządzenia, zob. B-2 | — |
| US-14 LWW | 1 | 0,5 | 0,75 | ✅ (do cięcia) | — | — |
| US-15 deduplikacja | 3 | 2 | 3 | ⚠️ | C9 i B15 nierozstrzygnięte; kolejność `(ts, id)` i ponowne klastrowanie wymagają testów | DECYZJE C9 |
| US-16 wiarygodność | 3 | 1,5 | 2,25 | ✅ | Bez UC-07 (MVP) liczy tylko zgłoszenia | — |
| US-17 operator | 3 | 1,5 | 2,25 | ✅ | Wymaga Dexie i sync od Os. 1 | — |
| US-18 prognoza | 3 | 1,5 | 2,25 | ✅ | B11 bez decyzji (leki, agregat) | — |
| US-19 mapa sztabu | 3 | 3,5 | 5,25 | ⚠️ | Leaflet + okręgi + na żywo + ten sam problem kafelków co US-05 | — |
| US-20 szczegóły | 3 | 1 | 1,5 | ✅ (do cięcia) | — | — |
| UC-01 PWA offline | 3 | 1,5 | 3 | ⚠️ | Offline działa pewnie dopiero po `vite build`. Dev SW to tylko „service worker logic” (`devOptions.enabled` domyślnie `false`), więc każdy test offline na S24 wymaga builda | vite-pwa-org.netlify.app/guide/development.html |
| UC-25 pasek stanu | 1 | 1 | 1,5 | ✅ (uprościć) | — | — |
| Poza planem: `snapshot`/`points`/`merge`/`sosList`/`radius` | 1/3 | 0 | 2,25 | ⚠️ | B22 szacuje to na 0,5 h, ale tego nie ma w budżecie | MODEL_DANYCH pkt 6 |
| Poza planem: powłoka app, ekran ustawień i ról (B19), tryb demo pozycji | 2 | 0 | 1,5–2 | ⚠️ | Nie ma w żadnej historyjce | DECYZJE B19, A13 |
| Poza planem: `DEMO_SETUP.md` | 1 | 0 | 0,5 | — | — | DECYZJE B12 |

---

## 4. Budżet per osoba

**Dostępne:** od 16:00 do 09:00 to 17 h. Przy 70% na kod: **~11,9 h na osobę, ~36 h łącznie.** Prezentacja od 09:00 do 11:45 jest poza tym oknem, ale szkic do 20:00 (z planu) zabiera każdemu jeszcze ~0,5–1 h. Uwaga: plan liczył 17 h efektywnej pracy na osobę od 13:00, a do 15:44 nie powstał żaden kod, więc ~2,7 h na osobę już przepadło.

| | Os. 1 | Os. 2 | Os. 3 | Razem |
|---|---|---|---|---|
| Kod według planu (h) | 14 | 14 | 13,5 | 41,5 |
| Kod po mnożnikach (tabela wyżej) | 22,75 + szkielet 1 + połowa funkcji stanu 1,1 + DEMO_SETUP 0,5 ≈ **25,4** | 25 + powłoka 2 ≈ **27** | 21 + połowa funkcji stanu 1,1 ≈ **22,1** | **74,5** |
| Integracja (min. 15% z 74,5 = 11,2 h, po równo) | 3,7 | 3,7 | 3,7 | 11,2 |
| **Potrzebne** | **29,1** | **30,7** | **25,8** | **85,6** |
| **Dostępne** | 11,9 | 11,9 | 11,9 | 35,7 |
| **Brakuje** | −17,2 (2,4×) | **−18,8 (2,6×)** | −13,9 (2,2×) | **−49,9** |

- **Najbardziej przeciążona jest Os. 2** (QR, mapa offline i cały UI telefonu). **Os. 1 jest krytyczna**, bo leży na ścieżce wszystkich (sekcja 5).
- Integracja w planie to 5 h, czyli ~10% budżetu kodu przed mnożnikami. To poniżej wymaganych 15% i nie uwzględnia jednego telefonu, przez który testy wszystkich trzech osób czekają w kolejce do S24.
- Nawet bez mnożników: 41,5 + 5 (integracja) = 46,5 h > 35,7 h. **Plan nie mieści się nawet we własnych szacunkach.**

---

## 5. Ścieżka krytyczna

Zależności: wszyscy czekają na typ `Event`, `createEvent` i `verifyEvent` (Os. 1). Telefon czeka na serwer `wss://` i klienta sync. Dashboard czeka na `snapshot()` i rozsyłanie przez WS. Wszystko na S24 czeka na B-3 (zaufanie do certyfikatu).

**Wariant według planu (Os. 1 robi wszystko sama, po mnożnikach):**
| Od–do | Os. 1 |
|---|---|
| 16:00–17:00 | szkielet workspaces + Vite + PWA + Vitest |
| 17:00–20:00 | T-01 (events, sign/verify, MemoryStore, Dexie, SQLite) |
| 20:00–24:00 | T-02 (HTTPS, wss, test na S24, zapora) — jeśli B-3 nie przejdzie, kolejne +1 h |
| 00:00–03:00 | US-08 serwer + `snapshot()` |
| 03:00–04:30 | US-07 klient sync na telefonie |
| ~04:30–05:30 | pierwszy pełny przepływ zgłoszenie → węzeł → dashboard na S24 |

➡ **Pierwszy pełny przepływ około 04:30–05:30. 🔴 Czerwona flaga (po 04:00).**

**Wariant po przesunięciu (rekomendacja):** T-02 robimy **teraz** jako 15-minutowy test (B-3, B-4) w równoległej pracy Franka. `DexieStore` i klient sync bierze Os. 2, a `snapshot()`/`points()` bierze Os. 3. Os. 1 ma wtedy tylko szkielet → `core/events` → serwer.
| Godz. | Os. 1 | Os. 2 | Os. 3 |
|---|---|---|---|
| 16:00–17:00 | szkielet; **16:15 test CA na S24** | ekrany na atrapach | `seed.json`, typy z MODEL_DANYCH |
| 17:00–19:00 | `core/events` + verify + testy (PR → OK od Os. 3) | SOS, Zgłaszam, Cofnij | `incidents`, `forecast`, `points` w core + testy |
| 19:00–22:00 | serwer: SqliteStore, push/ack, rozsyłanie migawki | DexieStore (skrzynka), createEvent w UI | `snapshot()`, dashboard: mapa + markery |
| 22:00–23:30 | integracja na S24 | klient sync (10 s, `online`) | dashboard na żywo przez WS |
| **~23:30–00:30** | **pierwszy pełny przepływ** | | |

➡ Najwcześniej realnie **23:30–00:30**. Punkt kontrolny 22:00 („zdarzenie z telefonu dociera do laptopa + QR przesyła paczkę”) jest nieosiągalny w obu wariantach. QR do 22:00 można realnie wykreślić.

**Punkty kontrolne:**
| Punkt | Osiągalny? | Komentarz |
|---|---|---|
| 16:00 | ❌ | O 15:44 nie ma szkieletu ani testu na telefonie. Przesunąć na 17:00 i ograniczyć do: szkielet + B-3 + B-4 + B-1. |
| 20:00 szkic prezentacji | ⚠️ | Kosztuje ~1,5–3 h zespołu w szczycie kodowania. Zredukować do 30 min jednej osoby (narracja + kryteria). |
| 22:00 | ❌ | Przesunąć na 00:00. QR wyjąć z tego punktu. |
| 04:00 cały scenariusz | ❌ w obecnym zakresie, ⚠️ po cięciach | Bez cięć brakuje ~50 h. |
| **Ostatni moment na cięcie zakresu** | **teraz (do 16:30)** | Decyzja z listy cięć w USE_CASES („o 22:00, gdy jesteśmy w tyle”) jest spóźniona o ~6 h: już teraz wiadomo, że jesteśmy w tyle 2,4×. Drugi i ostatni moment: **00:30**. Jeśli wtedy pełny przepływ nie działa, QR odpada w całości i zostaje wideo zapasowe. |

---

## 6. Lista cięć (od „tnij najpierw” do „tnij na końcu”)

Godziny to oszczędność po mnożnikach.

| # | Cięcie | Oddaje h | Os. | Traci kryterium |
|---|---|---|---|---|
| 1 | **US-06** filtr typów | 1,5 | 2 | Design (drobnie) |
| 2 | **US-20** szczegóły incydentu → jedno zdanie w popupie markera („2 niezależne zgłoszenia”) | 1,0 | 3 | Pomysłowość (wyjaśnienie wiarygodności, drobnie) |
| 3 | **US-14** LWW statusu punktu | 0,75 | 1 | Kompletność (konflikty; PN-Counter zostaje) |
| 4 | **Kafelki offline** → Leaflet bez podkładu (ciemne tło + siatka/skala) albo jeden obraz `L.imageOverlay` dzielnicy z atrybucją | ~5 (US-05 + US-19) | 2, 3 | Design (mapa mniej ładna), praktyczność (drobnie) |
| 5 | **US-03** → tylko pozycje z trybu demo i `noLocation`, bez `watchPosition` i `LOCATION_UPDATE`; okrąg niepewności zostaje na dashboardzie (dane z T-03) | 1,0 | 2 | Pomysłowość (drobnie) |
| 6 | **US-11** przełącznik „uszkodź” → pokazujemy test jednostkowy i log odrzucenia | 0,75 | 1 | Kompletność (drobnie) |
| 7 | **UC-25** → sam tekst „N czeka · sync X min temu” | 0,75 | 1 | Związek z tematyką (drobnie) |
| 8 | **US-12** budżet bajtów → tylko sortowanie + jeden test | 1,0 | 1 | Związek z tematyką (priorytetyzacja zostaje) |
| 9 | **US-10** bez `jsQR` w Workerze → sam `BarcodeDetector` na S24 (sprawdzić `getSupportedFormats()`) | 1,5 | 2 | Brak (ryzyko techniczne) |
| 10 | **US-09/10** → wariant laptop → S24, paczka ≤ 5 klatek, bez Wake Lock na laptopie | ~2 | 2 | Pomysłowość (QR telefon→telefon tylko w wideo) |
| 11 | **QR w całości (US-09, US-10)** | ~8 | 2 | **Pomysłowość 30% i związek z tematyką 20%:** znika „data mule” i przekaz bez żadnej sieci, czyli najmocniejszy wyróżnik. Ciąć tylko o 00:30, jeśli przepływ przez węzeł nie działa. |
| — | **Nie ciąć:** SOS + Zgłaszam + „Są ranni”, skrzynka Dexie, sync push/ack, deduplikacja i wiarygodność, prognoza, STOCK_DELTA i scalanie 85 l, offline PWA po buildzie, ciemny motyw | — | — | To jest rdzeń wszystkich kryteriów |

Cięcia 1–10 oddają ~15 h, więc nadal brakuje ~35 h. **Realny zakres, który się zmieści, to:** fundament, SOS/Zgłaszam/ranni, sync, deduplikacja i wiarygodność, prognoza, operator, dashboard bez podkładu, offline PWA i QR laptop→S24 jako opcja (ok. 33–36 h po mnożnikach). Wszystko inne to rezerwa.

**Pokrycie kryteriów (Zadanie-SW.pdf) po cięciach:**
| Kryterium | Co zostaje do pokazania | Luka |
|---|---|---|
| Pomysłowość 30% | deduplikacja + wiarygodność, licznik przetrwania, okrąg niepewności, QR (jeśli przetrwa) | Bez UC-07 nie ma „odsiewania fałszywego alarmu” na żywo, bo wynik ≤ 0 wymaga DENY. **Wpisuję wprost: przy obecnym zakresie DEMO etykieta „prawdopodobny fałszywy alarm” nigdy się nie pojawi.** |
| Związek z tematyką 20% | offline PWA, skrzynka + sync, priorytety | **Oszczędzanie energii:** tylko ciemny motyw (C6 bez decyzji). Wake Lock przy QR działa wręcz przeciwnie. |
| Praktyczne zastosowanie 20% | zgłoszenie → sztab | **Brak „reakcji”**: ASSIGN / „pomoc w drodze” jest w rezerwie MVP (krok 6), a HISTORIE_RANNY („Luki”, pkt 1) mówi, że migawka nie zawiera statusu SOS. **Kryterium „od zgłoszenia do reakcji” nie ma co pokazać.** Najtańsza łata: przycisk „Wyślij pomoc” na dashboardzie (ASSIGN) i pole `status` własnego SOS w migawce, ~3 h po mnożnikach. Wymaga zmiany kontraktu, więc decyduje zespół. |
| Design 20% | 3 duże przyciski, 2 dotknięcia, Cofnij | B3, B9, B18, B19 bez decyzji, co grozi przeróbkami UI w nocy |
| Kompletność 10% | scalanie 85 l, idempotentny sync | stabilność zależy od B-1…B-4 |

---

## 7. Wyniki spike'ów

| # | Polecenie | Wynik | Wniosek |
|---|---|---|---|
| S-0 | `date`; `node -v`; `ls core app server` | sob 5.12 15:38 CEST; Node **v24.20.0**; katalogi nie istnieją | Zero kodu. W repo brak `.nvmrc`, choć CLAUDE.md go wymaga. |
| S-1 | `node sqlite.mjs` (`DatabaseSync`, `INSERT OR IGNORE`, transakcja) | `changes 1 0`, odczyt poprawny, **bez flag i bez ostrzeżeń** | ✅ `node:sqlite` działa w 24.20.0. Duplikat `id` jest odrzucany przez klucz główny. JSONL jako zapas zbędny. |
| S-2 | `npm i @noble/ed25519@3.2.0 @noble/hashes@2.4.0`; `node noble.mjs` | `ed.hashes.sha512 = sha512` → sign/verify **synchronicznie**, `verify tampered false`, podpis deterministyczny, 200 weryfikacji = 373 ms na laptopie | ✅ Działa. ⚠️ **DECYZJE C7 podaje API v2 (`ed.etc.sha512Sync`)**, które w v3 nie jest właściwe (README v3: „hashes are now set in `hashes` object”). Importy: `@noble/hashes/sha2.js`. `randomSecretKey` używa `crypto.getRandomValues`, które jest dostępne także poza secure context (z mojej wiedzy, niesprawdzone na S24). Weryfikacja na telefonie ~2 ms/zdarzenie: pomijalne przy 20 zdarzeniach. |
| S-3 | `node srv.mjs` (https + `ws` na jednym porcie, cert `certs/iskra.pem`); `node cli.mjs` z `ca: rootCA.pem`; Chrome na laptopie → `https://10.197.44.29:8443` | Node: `10.197.44.29 OK ack:hello`. Chrome (Windows, CA mkcert w magazynie Root): `SECURE / SW ACTIVE / WSS OK / BD NO`. `localhost:8443` → błąd certyfikatu, bo **port zajmuje Docker** | ✅ Strona serwera działa: HTTPS + WSS na jednym porcie, SW się rejestruje, w przeglądarce ufającej rootCA nie trzeba żadnej konfiguracji. Certyfikat ma SAN `localhost`, `10.197.44.29`, `127.0.0.1` i ważność do 2029. ❌ Na S24 niesprawdzone (B-3). |
| S-4 | to samo, `'BarcodeDetector' in window` na Chrome Windows | `BD NO` | Laptop nie odczyta QR przez `BarcodeDetector`, więc wariant telefon→laptop wymaga `jsQR`. |
| S-5 | `Get-NetConnectionProfile`, `Get-NetFirewallRule` | Wi-Fi S24 = **Public**; reguły Node tylko dla **Public** | Zob. B-4. |
| S-6 | `node qr.mjs`: 20 zdarzeń (4 urządzenia), CBOR + deflate, `qrcode` | JSON z hexami 8749 B → CBOR 4449 B → **deflate 1749 B = K 5 klatek**. Paczka 8 KB = 21 klatek. 400 B binarnie → **QR wersja 15 (77×77)**, w base64 → wersja 18 (89×89) | Przy 4 autorach deflate dobrze kompresuje klucze. Losowe podpisy (20 × 64 B) to ~1,3 KB, których się nie skompresuje. **Bibliotekę `qrcode` trzeba karmić w trybie bajtowym (`Uint8Array`)**, bo base64 podnosi wersję QR. |
| S-7 | symulacja pętli 5 fps, losowe straty | K=5: mediana 1,6 s / p95 3,0 s (20% strat), 3,0 / 6,8 s (50%). K=21 (8 KB): **9,6 / 16,4 s** (20%), 21 / 36,8 s (50%) | Matematyka mieści się w limicie 30 s. Paczka 8 KB przy słabym skanie (50%) **przekracza 30 s w p95**. Czy S24 nadąży dekodować QR v15 z ekranu przy 5 fps, sprawdza się tylko na urządzeniu (sekcja 8). |
| S-8 | `npm view` | vite 8.4.1, vite-plugin-pwa 2.0.0 (peer vite ^8), dexie 4.4.7, leaflet 1.9.4, ws 8.23.1, qrcode 1.5.4, jsqr 1.4.0, cbor-x 1.6.9, fflate 0.8.3, vitest 5.1.2, pmtiles 4.5.0 | Wersje są kompatybilne według peer deps. Dokumentacja vite-pwa opisuje v1.2.0, a v2.0.0 może się różnić. |
| S-9 | dokumentacja vite-plugin-pwa (development) | „The PWA will not be registered, only the service worker logic”; `devOptions.enabled` domyślnie `false` | **Offline na telefonie testujemy tylko po `vite build`, a `dist` serwuje `server/`.** Trzeba to wpisać do workflow zespołu: każdy test na S24 = build. |

---

## 8. Czego nie dało się sprawdzić (to są ryzyka, nie „OK”)

| Punkt | Dlaczego | Status |
|---|---|---|
| Zaufanie Chrome Android do certyfikatu CA dodanego przez użytkownika (B-3) | Nie mam dostępu do S24. Źródła tego nie rozstrzygają (FAQ Chrome Root Store opisuje lokalne zaufanie tylko dla Windows i macOS) | 🔴 ryzyko |
| Czy tryb samolotowy wyłącza hotspot na S24 i czy pula adresów się zmienia (B-1) | wymaga urządzenia | 🔴 ryzyko |
| `BarcodeDetector` na S24: wersja Chrome, `getSupportedFormats()` zawiera `qr_code`, wymaga Google Play Services | Dokumentacja Chrome: wymaga Play Services na Androidzie; caniuse: Android „Supported” od 158, wcześniejsze wersje nieopisane | 🟠 ryzyko; test na S24: `await BarcodeDetector.getSupportedFormats()` |
| Odczyt animowanego QR v15 przy 5 fps z ekranu laptopa przez S24 | wymaga urządzenia | 🟠 ryzyko |
| Geolokalizacja PWA na S24 w trybie samolotowym i czas pierwszego fixu | wymaga urządzenia; GPS działa w trybie samolotowym tylko przy włączonej lokalizacji, zimny fix bez A-GPS trwa od dziesiątek sekund do minut (wiedza ogólna, niezweryfikowana na S24) | 🟠 ryzyko, łagodzi tryb demo (B-6) |
| `navigator.storage.persist()` i Dexie na Chrome Android | MDN: persist() wymaga secure context, „Widely available… since December 2021”; tabela wersji na Androidzie się nie wczytała | 🟡 niskie ryzyko, ale **bez HTTPS (plan B flagi) zależy od tego, czy flaga daje secure context** |
| Wake Lock na S24 | MDN: tylko secure context; Chrome 84+ | 🟡 |
| Hotspot Windows bez internetu jako plan B (stały 192.168.137.1) | nie testowałem, bo przełączenie sieci rozłączyłoby laptop z S24 w trakcie pracy zespołu | 🟠 |
| Bateria S24 (hotspot + ekran + kamera + scrcpy przez kilka godzin) | brak pomiaru | 🟠 S24 trzymać **cały czas na kablu** (scrcpy po USB i tak go zasila); nie zostawiać hotspotu na baterii w nocy |
| Laptop prezentujący | Ten sam laptop to węzeł, dashboard i projektor. Na laptopie działa też Docker i ZeroTier (ZeroTier = druga karta sieciowa, profil Public) | 🟡 wyłączyć Docker i ZeroTier na demo; wideo zapasowe na innym laptopie / pendrive |

**Dodatkowe sprzeczności w dokumentach (do PR-a, nie rozstrzygam):**
1. C7 (`ed.etc.sha512Sync`) jest niezgodne z aktualnym `@noble/ed25519` 3.x.
2. CLAUDE.md wymaga `.nvmrc`, a pliku nie ma.
3. README każe pokazywać krok 2 na trzech telefonach, a potwierdzony jest jeden.
4. B3 (kategorie), B7–B11, B14–B19, B21, C1–C7 i C9 mają puste pole „Decyzja”, a według CLAUDE.md nie wolno ich implementować bez pytania. To blokuje Os. 2 (B3, B9, B18, B19) i Os. 3 (B11, B14, B15, C9) od pierwszej godziny.
5. `.gitignore` ignoruje `*.pem`, a wyjątkiem ma być klucz „seed”: nie może być w formacie `.pem`, inaczej nie trafi do repo. ✅ **B24:** klucz to `seed/seed.key` (hex).

## Najważniejsze 5 rzeczy na najbliższe 45 minut
1. **16:00–16:15:** testy B-1, B-3 i B-4 na S24 (tryb samolotowy, certyfikat CA, profil sieci). Wynik decyduje między HTTPS a flagą.
2. **16:15–16:30:** decyzja zespołu o cięciach z sekcji 6 (co najmniej pozycje 1–8) i o zastąpieniu telefonów A/B przeglądarką laptopa (B-2).
3. Os. 1: szkielet i `core/events.ts` **przed czymkolwiek innym**. `DexieStore` i klient sync oddaje Os. 2, a funkcje stanu Os. 3.
4. Rozstrzygnąć B3, B11, B14, B15, B19 w 10 minut, żeby Os. 2 i Os. 3 nie czekały.
5. Przesunąć punkt 22:00 na 00:00 (bez QR) i ustalić 00:30 jako ostatni moment decyzji „QR albo wideo”.
