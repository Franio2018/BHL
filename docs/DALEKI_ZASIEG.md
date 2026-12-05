# Daleki zasięg: gdy w pobliżu nie ma nikogo

> Scenariusz „pustkowie” ([SCENARIUSZE.md](SCENARIUSZE.md), pkt 2). Wszystkie łącza z tego pliku oddają odebrane zdarzenia do tej samej ścieżki `Ingest` co mesh ([PROTOKOL_MESH.md](PROTOKOL_MESH.md), pkt 7).

## 0. Drabina kanałów i harmonogram

Telefon z **własnym niepotwierdzonym SOS** uruchamia kanały według harmonogramu. Kanały się nie wykluczają: działają równolegle, aż przyjdzie `NODE_ACK`.

| Czas od SOS | Co się włącza |
|---|---|
| 0–5 s | „Cofnij”; nic nie wychodzi |
| 5 s | mesh w trybie aktywnym; łącze z węzłem (jeśli jest sieć); LoRa (jeśli moduł jest sparowany): pierwsza wysyłka |
| 2 min bez potwierdzenia i bez sąsiadów | **latarnia BLE**; **SMS**, jeśli jest zasięg komórkowy |
| co 5 min | ponowna wysyłka przez LoRa |
| co 10 min | ponowny SMS, najwyżej 6 razy (potem tylko na żądanie użytkownika) |
| bateria < 30% | latarnia rzadziej, szukanie mesh co 30 s |
| bateria < 5% | ostatni SMS z pozycją, ostatnia wysyłka LoRa, potem tylko latarnia w najrzadszym trybie |
| przyszło `NODE_ACK` | wszystko wraca do czuwania; UI: „✓ Sztab otrzymał twoje SOS” |

Dla zwykłych zgłoszeń (`HAZARD` bez rannych) używamy tylko meshu, węzła i internetu. LoRa, SMS i latarnia są tylko dla klasy 0–1 (SOS, medyczne).

## 1. Węzeł: internet i Wi-Fi schronu (`NodeLink`)

**Skąd telefon zna węzeł:**
1. **Internet:** adres węzła w internecie zapisany w konfiguracji aplikacji (np. `https://iskra.<domena>`). Próba, gdy Android zgłasza sieć z internetem.
2. **Sieć lokalna:** mDNS, usługa `_iskra._tcp` (Android `NsdManager`, węzeł ogłasza się przez `bonjour-service`). Próba po każdym połączeniu z Wi-Fi.
3. **Zapas:** adres z kodu QR na plakacie w schronie (np. `http://10.0.0.2:5080`), zapisany w ustawieniach.

**Protokół** (CBOR przez HTTP, w sieci lokalnej bez TLS, w internecie przez HTTPS):
```
POST /api/sync
  żądanie:   { role, items: [raw…], snaps: [[node8, gen]…] }      // torba w kolejności priorytetu, ≤ 256 KB
  odpowiedź: { acks: [raw NODE_ACK…], reject: [[id8, powód]…], snap?: raw, out: [raw…] }
```
- `out`: zdarzenia, które **węzeł** chce rozesłać do sieci telefonów. Na start tylko `ASSIGN` z ostatnich 24 h (kilkanaście–kilkadziesiąt zdarzeń). Telefon przyjmuje je przez `Ingest` i niesie dalej, więc „Ekipa w drodze” dociera do poszkodowanego tą samą drogą co potwierdzenie.
- Telefon wysyła wszystko, co ma do rozsyłania (własne i cudze), **poza zdarzeniami zaufanych węzłów** (`NODE_ACK`, `ASSIGN`): te węzeł już ma. Węzeł przyjmuje, weryfikuje, zapisuje, odpowiada potwierdzeniami i migawką nowszą niż ta, którą telefon zna.
- Węzeł nie potwierdza zdarzeń zaufanych węzłów. Dla zdarzenia, które już potwierdził, zwraca **ten sam** `NODE_ACK` (tabela `acks: id8 → id NODE_ACK`), a nie nowy, więc potwierdzenia się nie mnożą (MODEL_DANYCH.md, pkt 4).
- Telefon przyjmuje `NODE_ACK` przez `Ingest`, więc torba czyści się tak samo, jak przy potwierdzeniu z meshu.
- Częstotliwość: od razu po pojawieniu się sieci; w sieci lokalnej węzła co **10 s** (żeby `ASSIGN` szybko trafiał do meshu); przez internet co 30 s, gdy torba ma niepotwierdzone zdarzenia, i co 5 min dla świeżej migawki i nowych `ASSIGN`.
- Ruch HTTP w sieci lokalnej wymaga `network_security_config` z `cleartextTrafficPermitted` dla sieci prywatnych. Internet tylko przez HTTPS.
- Telefon, który ma węzeł, ustawia bit2 we flagach `endpointInfo`, więc inne telefony wiedzą, że to dobry kurier.

## 2. Latarnia BLE (`BeaconLink`): AirTag dla SOS

**Idea:** telefon poszkodowanego nadaje swoje SOS w ogłoszeniach Bluetooth Low Energy. Każdy telefon z ISKRĄ, który przechodzi obok, nawet z zablokowanym ekranem, odbiera je w tle, zapisuje do torby i niesie dalej. Nie trzeba się łączyć.

### Nadawanie
| Ustawienie | Wartość |
|---|---|
| API | `BluetoothLeAdvertiser.startAdvertisingSet` (Bluetooth 5, ogłoszenia rozszerzone) |
| Tryb | nie do połączenia, bez skanowania odpowiedzi |
| PHY | **Coded PHY** (tryb dalekiego zasięgu), jeśli `isLeCodedPhySupported()`; inaczej 1M |
| Dane | Service Data pod UUID ISKRY: `[wersja=1][Wire własnego SOS ≤ 220 B]` |
| UUID usługi | `7d2b6a3e-1c4f-4b8e-9a51-3f0c2d9e6b17` (stały, wpisany w kod) |
| Interwał | ~1 s (`INTERVAL_HIGH`), przy baterii < 30% rzadziej |
| Moc | `TX_POWER_HIGH` |

**Zapas bez Bluetooth 5** (`isLeExtendedAdvertisingSupported()` = false): zwykłe ogłoszenie 31 B z UUID ISKRY i 8 B krótkiego id SOS. Telefon, który je odbierze, przechodzi w tryb aktywny Nearby i pobiera SOS przez zwykłą sesję mesh.

### Odbiór w tle
- Każdy telefon z ISKRĄ rejestruje skan w tle: `BluetoothLeScanner.startScan(filters, settings, PendingIntent)` z filtrem na UUID ISKRY, `setLegacy(false)`, `setPhy(PHY_LE_ALL_SUPPORTED)`.
- System wybudza aplikację przez `PendingIntent` także wtedy, gdy jej proces nie działa. `BroadcastReceiver` oddaje bajty do `Ingest` z `via = beacon`.
- Odbiorca zapisuje też `PROXIMITY_FIX` (etap 6): „widziałem latarnię tego autora tu i teraz, ±300 m”. Sztab dostaje nową pozycję poszkodowanego, nawet jeśli jego GPS nie działa.

### Zasięg (orientacyjnie, do zmierzenia w spike'u S-6)
| PHY | Teren otwarty | Las, zabudowa |
|---|---|---|
| 1M | 50–150 m | 10–50 m |
| Coded (S8) | do kilkuset m | 50–200 m |

Obie strony muszą obsługiwać Coded PHY, żeby zyskać zasięg. Samochód przejeżdżający 60 km/h jest w zasięgu kilkadziesiąt sekund, a to wystarczy na kilkadziesiąt ogłoszeń.

## 3. LoRa przez Meshtastic (`LoraLink`)

**Co to jest:** tani moduł radiowy 868 MHz z otwartym firmware Meshtastic. Łączy się z telefonem przez Bluetooth, a z innymi modułami przez LoRa na kilometry. Moduły same tworzą sieć i przekazują pakiety dalej (do kilku przeskoków).

| | |
|---|---|
| Zasięg | 2–10 km w terenie otwartym z fabryczną anteną; kilkadziesiąt km z wysokiego punktu; w lesie i mieście mniej (1–3 km) |
| Przepustowość | bardzo mała: pojedyncze pakiety ≤ 233 B, kilka sekund na pakiet |
| Prawo | pasmo 868 MHz w UE bez licencji, z limitem czasu nadawania; firmware w regionie `EU_868` pilnuje mocy i limitu |
| Moduły | zob. [SPRZET_I_SRODOWISKO.md](SPRZET_I_SRODOWISKO.md), pkt 2 |

### Co wysyłamy
- Tylko klasa 0–1: `SOS`, `SURVEY.injured`, medyczne `HAZARD`, `NODE_ACK` (≤ 8 id), `ASSIGN`. Każde jako **jeden pakiet** z surowym `Wire` (≤ 220 B, pilnuje test jednostkowy).
- Port aplikacji Meshtastic: `PRIVATE_APP` (256).
- Kanał: osobny kanał „ISKRA” z kluczem wpisanym w aplikację i w bramkę węzła. 🔎 Sprawdzić (S-7), czy obce moduły Meshtastic przekazują pakiety z naszego kanału dalej; jeśli tak, istniejąca społeczność Meshtastic w Polsce staje się naszym przekaźnikiem.
- Limit: najwyżej 1 pakiet na 30 s z jednego telefonu; SOS powtarzane co 5 min do potwierdzenia.

### Telefon ↔ moduł: dwie drogi (wybór w spike'u S-7)
| Droga | Jak | Plusy | Minusy |
|---|---|---|---|
| **A. Przez aplikację Meshtastic** | Użytkownik ma zainstalowaną aplikację Meshtastic sparowaną z modułem. ISKRA łączy się z jej usługą (interfejs AIDL `IMeshService`, z którego korzysta wtyczka ATAK) i wysyła pakiety danych. | mało kodu, parowanie i konfiguracja po stronie Meshtastic | dwie aplikacje; zależność od wersji interfejsu |
| **B. Własny klient BLE** | ISKRA sama łączy się z modułem przez BLE (usługa Meshtastic, charakterystyki `toRadio` / `fromRadio` / `fromNum`) i mówi protobufami `ToRadio` / `FromRadio` z repozytorium `meshtastic/protobufs`. | jedna aplikacja | więcej kodu: parowanie, protobufy, kolejka |

Zalecenie: **A na start**, B, jeśli A okaże się niestabilne.

### Bramka LoRa przy węźle
- Moduł Meshtastic podłączony do laptopa przez USB.
- Skrypt bramki (`tools/lora-gateway/`) czyta pakiety z portu `PRIVATE_APP` i wysyła je do węzła (`POST /api/ingest`, `via = lora`). Najprostsza implementacja: biblioteka Python `meshtastic` (subskrypcja odebranych pakietów); alternatywa: biblioteka JS Meshtastic z transportem szeregowym.
- W drugą stronę bramka nadaje przez LoRa `NODE_ACK` (poszkodowany widzi „✓”) i `ASSIGN` dla SOS, które przyszły przez LoRa (poszkodowany widzi „Ekipa w drodze”).

### Wizja wdrożenia (slajd)
Bramki LoRa z panelem słonecznym na remizach OSP, wieżach ciśnień i masztach. Moduły w samochodach ratowników i wolontariuszy. Każdy taki moduł obejmuje kilka kilometrów pustkowia.

## 4. SMS (`SmsLink`) i satelita

### Nadawanie
- Gdy jest choć śladowy zasięg komórkowy (`ServiceState` = w sieci), telefon wysyła SOS SMS-em na numer **bramki SMS** sztabu (w konfiguracji aplikacji).
- Treść: `ISK1 ` + base64url(`Wire`). Dla SOS ~250 znaków, czyli 2 SMS-y (`sendMultipartTextMessage`). Do tego na końcu czytelny tekst dla człowieka: `SOS 52.21850,20.99001 bat 8%`.
- Uprawnienie `SEND_SMS`. Sklep Google Play ogranicza je dla aplikacji, które nie są domyślną aplikacją SMS. ISKRĘ na demo i w pilotażu rozpowszechniamy jako APK, więc to nas nie blokuje; przy publikacji w Play trzeba wniosku o wyjątek dla aplikacji ratunkowej albo wysyłki przez systemową aplikację SMS (link `sms:` z gotową treścią, jedno dotknięcie).

### Bramka SMS
- **Telefon z Androidem i kartą SIM**, z ISKRĄ w roli „bramka SMS” (uprawnienie `RECEIVE_SMS`). Odbiera wiadomości `ISK1`, składa części, oddaje do `Ingest` z `via = sms`. To zwykły telefon ISKRY, więc dalej sam wysyła je do węzła przez `NodeLink`.
- Odpowiedź: SMS „ISKRA: sztab otrzymał twoje SOS 14:02” + `ISK1` z `NODE_ACK`, więc telefon poszkodowanego też dostaje potwierdzenie.
- Po „Wyślij pomoc”: SMS „ISKRA: ekipa w drodze (OSP Ekipa 1), 14:07” + `ISK1` z `ASSIGN`, dla SOS, które przyszły SMS-em.
- Alternatywa w sztabie: modem GSM na USB przy laptopie (komendy AT). Nie na start.

### Satelita: co jest możliwe naprawdę
| Opcja | Czy ISKRA może jej użyć | Jak to przedstawiamy |
|---|---|---|
| Systemowe SOS satelitarne w telefonach (Pixel, część Galaxy, iPhone) | ❌ funkcja systemu, bez API dla innych aplikacji | ISKRA podpowiada: „Twój telefon może mieć SOS satelitarne: Ustawienia → …” |
| Satelita bezpośrednio do telefonu przez operatora (usługi typu Starlink direct-to-cell) | ✅ pośrednio: przenosi zwykłe SMS-y, więc nasz `SmsLink` działa bez zmian | „Tam, gdzie operator ma satelitę, SOS z ISKRY przejdzie SMS-em przez satelitę.” Dostępności w Polsce nie obiecujemy. |
| Modem satelitarny Iridium SBD (np. RockBLOCK, wiadomości do ~340 B) | ✅ technicznie: `Wire` SOS się mieści | plan rozwoju: modem w pojazdach służb i w bramkach na pustkowiu |
| Komunikatory satelitarne (Garmin inReach i podobne) | ❌ zamknięte | nie |

## 5. 112
- Na ekranie SOS zawsze jest przycisk **📞 112**. Połączenie alarmowe przechodzi przez sieć dowolnego operatora, także bez własnego zasięgu i bez karty SIM.
- Obok: **pozycja do podyktowania** dyspozytorowi, dużymi cyframi (`52.21850 N, 20.99001 E`, dokładność, wiek fixu).
