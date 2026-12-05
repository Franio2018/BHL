# Sprzęt i środowisko: czego potrzebujemy

> Lista zakupów, instalacji i ustawień. Zrób to **przed** pisaniem kodu: bez kilku telefonów z Androidem nie da się sprawdzić niczego z meshu.

## 1. Telefony (blokujące)

| Potrzeba | Ile | Wymagania | Po co |
|---|---|---|---|
| Telefony demo | **min. 4**, lepiej 6 | Android ≥ 10, **Usługi Google Play**, Bluetooth 5 (dla latarni), w pełni naładowane | scenariusz pokoju (A, B, C, D), pomiar rozchodzenia |
| Telefon bramki SMS | 1 (może być jednym z powyższych w demo) | Android, karta SIM z SMS-ami | odbiór SOS SMS-em |
| Kable USB-C | po 1 na telefon | z transmisją danych | `adb`, `scrcpy`, ładowanie |

**Stan na 5.12 wieczorem:** zespół ma **2 telefony z Androidem (Galaxy S24, Galaxy A3) i 2 iPhone'y**. To minimum do demo na 2 Androidy ([SCENARIUSZE.md](SCENARIUSZE.md), pkt 3). Galaxy A3 (2016) ma **Androida 7.0 (API 24)**, dlatego aplikacja ISKRA ma `minSdk 24` (P22 w [DECYZJE.md](DECYZJE.md)); spike S-1 ma `minSdk 23`. Android 7 nie ma API rozszerzonych ogłoszeń BLE ani Coded PHY, więc A3 nie nada się do latarni. Emulator Androida nie zastąpi telefonu (nie ma Bluetootha ani Wi-Fi Direct). Jeśli A3 nie przejdzie spike'a S-1, obowiązuje plan awaryjny z [PLAN.md](PLAN.md), sekcja 0.5: ten sam kod 2.0 bez radia (węzeł serwuje React po HTTP dla iPhone'ów, symulator plotki), bez powrotu do wersji 1 (P20). Uzupełnijcie tabelę:

| Osoba | Model | System | Google Play | Bluetooth 5 / Coded PHY | Może być w demo |
|---|---|---|---|---|---|
| | Galaxy S24 | Android | tak | | tak |
| | iPhone | iOS | nie | nie dotyczy | tylko w planie awaryjnym (strona z węzła po HTTP) |
| | iPhone | iOS | nie | nie dotyczy | tylko w planie awaryjnym (strona z węzła po HTTP) |
| | Galaxy A3 (2016) | Android 7.0 (API 24) | ___ | nie | tak, jeśli przejdzie S-1 |

Skąd wziąć brakujące: telefony rodziny i znajomych na czas testów, używane telefony z Androidem 10+ (najtańsze modele z Bluetooth 5 wystarczą). **iPhone'y się nie nadają** (zob. [ARCHITEKTURA.md](ARCHITEKTURA.md), pkt 6).

Obsługę Bluetooth 5 i Coded PHY sprawdza ekran diagnostyczny aplikacji (spike S-6): `BluetoothAdapter.isLeExtendedAdvertisingSupported()`, `isLeCodedPhySupported()`, `getLeMaximumAdvertisingDataLength()`.

## 2. Moduły LoRa (opcjonalne, do sceny „pustkowie”)

| Moduł | Cechy | Uwagi |
|---|---|---|
| **Heltec WiFi LoRa 32 V3** | tani, ekran OLED, ESP32-S3 | dobry na start i jako bramka przy laptopie (USB) |
| **LilyGO T-Beam** | wbudowany GPS, gniazdo baterii 18650 | dobry „moduł poszkodowanego” |
| **RAK WisBlock (RAK4631)** | bardzo niski pobór prądu (nRF52) | najlepszy na baterię, droższy |

- **Kupujcie wersję 868 MHz** (Europa). Wersje 433 / 915 MHz nie nadają się.
- Ceny rzędu 100–250 zł za moduł w polskich sklepach z elektroniką. Potrzeba **co najmniej 2** (poszkodowany + bramka).
- **Nigdy nie włączaj modułu bez podłączonej anteny**, bo można uszkodzić nadajnik.
- Firmware: Meshtastic przez przeglądarkową flashownicę `flasher.meshtastic.org` (Chrome, kabel USB). Po wgraniu: region **`EU_868`**, kanał „ISKRA” z kluczem z konfiguracji projektu.
- Do każdego modułu: bateria (LiPo albo 18650) albo powerbank.

## 3. Laptop (węzeł, dashboard, budowanie)

| Narzędzie | Po co | Uwagi |
|---|---|---|
| **Android Studio** (najnowsze stabilne) | budowanie aplikacji, Android SDK, emulator, `adb` | zawiera JDK, nie instaluj osobnego |
| Android SDK Platform-Tools | `adb` z wiersza poleceń | dodaj do `PATH` |
| **Node 24** | `core/`, węzeł, dashboard, budowanie UI | u nas v24.20; zapisać w `.nvmrc` |
| **scrcpy** | ekran telefonu na projektorze przez USB | działa bez internetu |
| Python 3 + `pip install meshtastic` | bramka LoRa (`tools/lora-gateway/`) | tylko jeśli robimy LoRa |
| Chrome | flashowanie Meshtastic, dashboard | |
| git | | u nas przez WSL; Android Studio może korzystać z gita przez WSL albo z Git for Windows |

**Uwaga na Windows + WSL:** `npm install` i Gradle uruchamiamy po stronie **Windows** (tam jest Node i Android SDK). Nie mieszajmy `node_modules` instalowanych z WSL i z Windows w tym samym katalogu, bo binarne zależności się gryzą.

## 4. Konfiguracja telefonu (każdego)
1. Opcje programisty: Ustawienia → Informacje o telefonie → Informacje o oprogramowaniu → 7 × „Numer kompilacji”. Włącz **Debugowanie USB**.
2. Zainstaluj aplikację: `npx cap run android` (z `app/`) albo z Android Studio.
3. Przejdź ekran zgód (wszystkie „Zezwól”).
4. **Bateria:** Ustawienia → Aplikacje → ISKRA → Bateria → **Bez ograniczeń**. Na Samsungu dodatkowo: Pielęgnacja urządzenia → Bateria → Limity użycia w tle → **Aplikacje nigdy nieusypiane** → dodaj ISKRĘ.
5. Do testów offline: **tryb samolotowy, potem ręcznie włącz Bluetooth i Wi-Fi** (Android to pozwala). Lokalizacja włączona (spike S-1 sprawdzi, czy Nearby jej potrzebuje).
6. Ten sam czas na wszystkich telefonach (zegar z sieci przed włączeniem trybu samolotowego).

## 5. Sieć demo (węzeł lokalny)

Nowy model **nie potrzebuje HTTPS ani certyfikatów na telefonach**: aplikacja natywna łączy się z węzłem zwykłym HTTP w sieci lokalnej. Znikają problemy z `mkcert`, flagą Chrome i zmianą IP (stare B13, C2, A5).

- Sieć: mały router podróżny albo hotspot Windows albo hotspot z telefonu, który **nie jest** telefonem demo (tryb samolotowy wyłącza hotspot).
- Węzeł nasłuchuje na porcie **5080** (8443 zajmuje Docker na laptopie).
- Zapora Windows: reguła przychodząca dla Node na TCP 5080 i UDP 5353 (mDNS), profil **Any**. Profil sieci: prywatna.
- Na czas demo wyłączyć **Docker i ZeroTier** (dodatkowe karty sieciowe mylą mDNS).
- Zapas dla mDNS: adres węzła wpisany ręcznie albo z kodu QR na plakacie.

## 6. Klucze i tajemnice

| Co | Gdzie | W repo? |
|---|---|---|
| Klucz węzła (Ed25519) | `server/data/node.key` | ❌ nigdy |
| Klucze publiczne zaufanych węzłów | `seed/nodes.json` | ✅ |
| Klucz „seed” (podpis danych startowych) | `seed/seed.key` (nie `.pem`, bo `.gitignore`) | ✅ świadomy wyjątek, tylko demo |
| Klucz kanału Meshtastic „ISKRA” | konfiguracja aplikacji i bramki | ✅ na demo (to nie chroni niczego ważnego, treść i tak jest podpisana) |
| Keystore do podpisu APK (wydanie) | poza repo | ❌ nigdy; na demo wystarczy klucz debug |
| Numer bramki SMS | konfiguracja aplikacji | ⚠️ tylko numer demo, nie prywatny numer członka zespołu, jeśli repo jest publiczne |

## 7. Szkielet projektu (kolejność poleceń)

Robi jedna osoba, zanim reszta zacznie pisać kod. Polecenia orientacyjne: wersje i flagi sprawdzić w aktualnej dokumentacji.

```powershell
# korzeń: npm workspaces
npm init -y
# w package.json: "workspaces": ["core", "app", "dashboard", "server", "tools/sim"]

# UI telefonu
npm create vite@latest app -- --template react-ts
cd app
npm i @capacitor/core @capacitor/android @capacitor/preferences
npm i -D @capacitor/cli
npx cap init ISKRA pl.jjboss.iskra --web-dir dist
npm run build
npx cap add android
npx cap open android
```

Wtyczka `Mesh` to klasy Kotlina w `app/android/app/src/main/java/pl/jjboss/iskra/mesh/`, zarejestrowane w `MainActivity` (`registerPlugin(MeshPlugin::class.java)` przed `super.onCreate`). Zależności w `app/android/app/build.gradle`:
```
com.google.android.gms:play-services-nearby
org.bouncycastle:bcprov-jdk18on
androidx.room:room-runtime  (+ room-compiler przez KSP)
com.upokecenter:cbor        (albo kotlinx-serialization-cbor)
```

Pozostałe: `core/` (TypeScript + Vitest), `server/` (Node 24, `ws`, `bonjour-service`, `cborg`, `@noble/ed25519`, `@noble/hashes`), `dashboard/` (Vite + React + Leaflet).

Polecenia projektu (`npm test`, `npm run dev`, budowanie APK) dopisujemy do [CLAUDE.md](../CLAUDE.md) zaraz po postawieniu szkieletu.

## 8. Podsumowanie kosztów

| Pozycja | Koszt |
|---|---|
| Telefony | 0 zł, jeśli pożyczone; inaczej używane z Androidem 10+ |
| Moduły LoRa (2–3 szt.) + baterie | ~300–700 zł (opcjonalnie) |
| Karta SIM dla bramki SMS | koszt SMS-ów na demo pomijalny |
| Router podróżny | opcjonalnie; inaczej hotspot |
| Oprogramowanie | 0 zł (wszystko otwarte albo darmowe) |
