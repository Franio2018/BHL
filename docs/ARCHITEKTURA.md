# Architektura

> Jak ISKRA 2.0 jest zbudowana, z jakich technologii i dlaczego. Kontrakt danych: [MODEL_DANYCH.md](MODEL_DANYCH.md). Protokół między telefonami: [PROTOKOL_MESH.md](PROTOKOL_MESH.md).

## 1. Najważniejsza decyzja: natywny Android z usługą w tle

| Wymaganie | PWA (stary plan) | Natywny Android |
|---|---|---|
| Telefon sam znajduje inne telefony w pobliżu | ❌ Web Bluetooth tylko łączy się z wybranym urządzeniem, po kliknięciu | ✅ Nearby Connections, BLE scan |
| Telefon nadaje (ogłasza się) | ❌ brak API | ✅ BLE advertising, Nearby |
| Działa w kieszeni przy zgaszonym ekranie | ❌ strona usypia | ✅ foreground service |
| Wi-Fi Direct / Wi-Fi Aware | ❌ | ✅ (Nearby korzysta sam) |
| LoRa przez moduł Bluetooth | ⚠️ Web Bluetooth, tylko na pierwszym planie | ✅ |
| SMS bez otwierania aplikacji SMS | ❌ tylko link `sms:` | ✅ `SmsManager` |
| HTTPS do węzła bez certyfikatów | ❌ wymaga `mkcert` lub flagi Chrome | ✅ zwykłe HTTP w sieci lokalnej (konfiguracja bezpieczeństwa sieci) |

**Wniosek:** rdzeń telefonu (tożsamość, torba, protokół, łącza radiowe) jest **natywny, w Kotlinie**, w usłudze działającej w tle. Ekrany zostają webowe (React), bo to szybsze w pisaniu (także z pomocą AI), daje Leaflet i ten sam kod `core/` co dashboard i serwer.

Łączy je **Capacitor**: natywna aplikacja Androida z WebView, w której działa nasz React, plus wtyczka w Kotlinie wystawiona do JavaScriptu.

**Rozważone i odrzucone:**
- **Cała aplikacja w Kotlinie (Jetpack Compose).** Najczystsze technicznie, ale logika stanu (deduplikacja, wiarygodność, prognoza) byłaby napisana dwa razy: w Kotlinie dla telefonu i w TypeScripcie dla serwera i dashboardu. Dobre na wersję produkcyjną, nie na start.
- **React Native.** JavaScript w tle na Androidzie (Headless JS) jest kruchy, a biblioteki do Nearby i BLE advertising są społecznościowe i słabo utrzymane. Natywny kod i tak trzeba by pisać.
- **Flutter.** Trzeci język dla zespołu, który zna TypeScript.

**Zasada podziału:** wszystko, co musi działać przy zgaszonym ekranie, jest w Kotlinie. Wszystko, co tylko wyświetla, jest w TypeScripcie. Kotlin nie liczy incydentów ani prognoz, tylko przechowuje, weryfikuje i przekazuje zdarzenia.

## 2. Komponenty

```
┌──────────────────────────── TELEFON (Android) ─────────────────────────────┐
│                                                                            │
│  WebView (Capacitor)                    MeshService (Kotlin, w tle)        │
│  ┌────────────────────────┐            ┌──────────────────────────────┐   │
│  │ React UI               │  wtyczka   │ Identity  (klucz Ed25519)    │   │
│  │  SOS / Zgłaszam / Mapa │◄──Mesh────►│ Codec     (CBOR na łączu)    │   │
│  │  operator / ekipa      │            │ Ingest    (weryfikacja)      │   │
│  │ core/ (TS): merge,     │            │ Bag       (SQLite: torba)    │   │
│  │  incidents, forecast…  │            │ Scheduler (tryby pracy)      │   │
│  └────────────────────────┘            │ Łącza:                       │   │
│                                         │  NearbyLink  telefon↔telefon │   │
│                                         │  NodeLink    HTTP do węzła   │   │
│                                         │  BeaconLink  latarnia BLE    │   │
│                                         │  LoraLink    Meshtastic BLE  │   │
│                                         │  SmsLink     SMS do bramki   │   │
│                                         └──────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────────┘
        ▲  Nearby (BLE/BT/Wi-Fi)        ▲ HTTP (LAN lub internet)   ▲ LoRa / SMS
        ▼                               ▼                           ▼
   inne telefony           ┌──────────── WĘZEŁ (Node 24) ──────────────────┐
                           │ /api/sync (CBOR)  /ws (dashboard)  mDNS       │
                           │ dziennik SQLite (node:sqlite)                 │
                           │ core/ (TS): snapshot, incidents, forecast     │
                           │ klucz węzła: NODE_ACK, podpis migawki         │
                           │ bramka LoRa (USB, opcja)  bramka SMS (opcja)  │
                           │ serwuje: dashboard, stronę z APK              │
                           └───────────────────────────────────────────────┘
                                         ▲
                                         ▼
                              Dashboard sztabu (przeglądarka)
```

### Telefon: `MeshService` (Kotlin)
- **Foreground service** z trwałym powiadomieniem („ISKRA: niosę 3 zgłoszenia · 2 telefony w pobliżu”). Startuje po instalacji i po restarcie telefonu (`BOOT_COMPLETED`).
- **Identity:** para kluczy Ed25519 (BouncyCastle). Klucz prywatny zaszyfrowany kluczem AES z Android Keystore.
- **Codec:** koduje i dekoduje zdarzenia w CBOR ([MODEL_DANYCH.md](MODEL_DANYCH.md), pkt 1). Nigdy nie koduje ponownie cudzej treści: hash i podpis liczone są z bajtów otrzymanych.
- **Ingest:** jedna ścieżka przyjmowania zdarzenia ze wszystkich łączy (weryfikacja, limity, deduplikacja po `id`).
- **Bag:** baza SQLite (Room) z torbą, listą „już dostarczonych” (nagrobki) i migawkami.
- **Scheduler:** przełącza tryby pracy (aktywny, czuwanie, oszczędny, latarnia) według stanu torby i baterii ([PROTOKOL_MESH.md](PROTOKOL_MESH.md), pkt 5).
- **Łącza:** każde ma ten sam interfejs `Link` (start, stop, wyślij zdarzenia, zgłoś odebrane do Ingest).

### Telefon: UI (TypeScript w WebView)
- React + Vite, ciemny motyw, duże przyciski ([INTERFEJS.md](INTERFEJS.md)).
- Nie ma własnej bazy zdarzeń: pyta wtyczkę `Mesh` o torbę i migawki, a obraz sytuacji liczy funkcją `merge()` z `core/`.
- Ustawienia UI (rola, filtry mapy) w `@capacitor/preferences`.

### Węzeł (Node 24, TypeScript)
- `POST /api/sync`: telefon wysyła swoją torbę (CBOR), węzeł odpowiada potwierdzeniem i świeżą migawką.
- `POST /api/ingest`: pojedyncze zdarzenia od bramek (LoRa, SMS) z polem `via`.
- `GET /ws`: WebSocket dla dashboardu, migawka `staff` na żywo.
- **mDNS** (`_iskra._tcp`), żeby telefon sam znalazł węzeł w sieci lokalnej. Zapas: adres z kodu QR na plakacie w schronie.
- Dziennik w SQLite przez `node:sqlite` (działa w Node 24.20 bez flag; sprawdzone w audycie wykonalności wersji 1, tag `v1-pwa`).
- Klucz węzła (Ed25519) podpisuje `NODE_ACK` i migawki. **Leży poza repo.**
- Opcjonalnie: bramka LoRa (moduł Meshtastic na USB) i bramka SMS ([DALEKI_ZASIEG.md](DALEKI_ZASIEG.md)).
- Ten sam program działa jako **węzeł lokalny** (laptop w schronie, HTTP w sieci lokalnej) i **węzeł w internecie** (VPS za HTTPS). Synchronizacja węzeł ↔ węzeł: etap 6.

### Dashboard sztabu (TypeScript)
- Vite + React + Leaflet, serwowany przez węzeł. Otwierany w przeglądarce na laptopie (`http://localhost:<port>`) albo na innym komputerze w sieci schronu.
- Bez własnej bazy: migawka `staff` z WebSocketu. Akcje sztabu (przydział ekipy) wysyła do węzła, który podpisuje je swoim kluczem.

## 3. Stos

| Warstwa | Technologia | Uwagi |
|---|---|---|
| Wspólny kod | TypeScript, `cborg` (CBOR), `@noble/ed25519` v3 + `@noble/hashes` | v3: `ed.hashes.sha512 = sha512` (nie `ed.etc.sha512Sync`) |
| UI telefonu | Capacitor (najnowsza stabilna), Vite, React, Leaflet | Android tylko. Min. Android 7.0 (API 24, P22), zalecany ≥ 10. Latarnia BLE wymaga ≥ 8 (API 26) |
| Natywny rdzeń telefonu | Kotlin, Google Play Services Nearby (`play-services-nearby`), Room (SQLite), BouncyCastle (Ed25519), biblioteka CBOR (np. `com.upokecenter:cbor` albo `kotlinx-serialization-cbor`), Android BLE API | Wymaga Usług Google Play na telefonie |
| Węzeł | Node 24 (`.nvmrc`), `node:sqlite`, `ws`, `bonjour-service` (mDNS) | bez kompilacji natywnej |
| Dashboard | Vite, React, Leaflet | |
| Testy | Vitest (TS), JUnit (Kotlin), wspólne wektory testowe w `testvectors/` | zob. [PLAN.md](PLAN.md), „Testy” |
| LoRa | Moduły z firmware Meshtastic (868 MHz, region `EU_868`) | opcja, [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md) |

Konkretne wersje bibliotek ustala pierwsza osoba stawiająca szkielet i zapisuje w `package.json` / `build.gradle`.

## 4. Struktura repo

```
core/                 czysty TypeScript, bez API przeglądarki i Node
  src/codec.ts        CBOR: encodeBody, decodeWire, idOf
  src/crypto.ts       Ed25519, SHA-256
  src/events.ts       typy zdarzeń i walidacja `data`
  src/state/          points, incidents, forecast, sosList, merge, snapshot, prioritize, radius
app/                  UI telefonu (Capacitor + Vite + React)
  src/
  android/            projekt Androida generowany przez Capacitor + nasz kod:
    app/src/main/java/pl/jjboss/iskra/
      MainActivity.kt
      mesh/           MeshService, MeshPlugin, Identity, Codec, Ingest, Bag, Scheduler
      mesh/link/      NearbyLink, NodeLink, BeaconLink, LoraLink, SmsLink
    app/src/test/     JUnit (protokół na atrapach łączy, wektory testowe)
dashboard/            UI sztabu (Vite + React)
server/               węzeł (Node 24)
  src/                sync, ws, store (SQLite), mdns, lora-gateway, sms-gateway
  data/               baza i klucz węzła (poza repo, .gitignore)
seed/                 seed.json (punkty, ekipy) + skrypt podpisujący
testvectors/          zdarzenia + oczekiwane id i wynik weryfikacji (TS i Kotlin czytają te same pliki)
tools/sim/            symulator plotki w Node (dziesiątki wirtualnych telefonów, wykres rozchodzenia)
docs/                 dokumentacja
```

npm workspaces: `core`, `app`, `dashboard`, `server`, `tools/sim`. Projekt Androida budujemy w Android Studio albo `./gradlew` w `app/android`.

## 5. Przepływy

### Nowe zgłoszenie
```
UI: Mesh.publish({type:'HAZARD', data})
 → MeshService: zbuduj treść (CBOR), podpisz, zapisz w torbie z holdUntil = teraz + 5 s
 → UI pokazuje „Cofnij (5)”; Mesh.cancel(id) usuwa zdarzenie, póki nie wyszło
 → po 5 s: Scheduler przechodzi w tryb aktywny, łącza zaczynają rozsyłać
```

### Odbiór od innego telefonu
```
NearbyLink odbiera ramkę EVENTS → Ingest: rozmiar, id = sha256(treść), podpis, ts, limity autora
 → nowe? zapisz w torbie (via='mesh', hops+1) → powiadom UI → rozgłoś połączonym sąsiadom
 → znane albo na liście nagrobków? odrzuć po cichu
```

### Dotarcie do węzła i potwierdzenie
```
NodeLink widzi węzeł (mDNS / zapisany adres / internet)
 → POST /api/sync {torba}
 → węzeł: weryfikuje, zapisuje, liczy migawkę, tworzy NODE_ACK {ids} podpisany swoim kluczem
 → odpowiedź: NODE_ACK + migawka (podpisana)
 → telefon: usuwa potwierdzone cudze zdarzenia z torby (nagrobek na 48 h), własne oznacza „dostarczone”
 → NODE_ACK trafia do torby i rozchodzi się plotką do telefonów, które nadal niosą te zdarzenia
```

### Reakcja: „Wyślij pomoc” → „Ekipa w drodze”
```
Dashboard: koordynator wybiera SOS albo incydent i ekipę → WebSocket { t: 'assign', ref, team }
 → węzeł: tworzy ASSIGN {ref, team, also} podpisany kluczem węzła, zapisuje w dzienniku, przelicza migawkę
 → dashboard: pozycja na liście „pilne” dostaje „🚑 OSP Ekipa 1 · 14:07”
 → najbliższy POST /api/sync dowolnego telefonu: ASSIGN w polu `out`
 → telefon przyjmuje przez Ingest (zaufany węzeł) i niesie je dalej plotką, jak NODE_ACK
 → telefon autora zgłoszenia (ref albo also): „🚑 Ekipa w drodze: OSP Ekipa 1 (14:07)”
 → SOS z LoRa / SMS: bramka odsyła ASSIGN tym samym kanałem
```

### Migawka przez mesh
Migawka jest podpisana przez węzeł, więc telefon może ją przekazać dalej jak zdarzenie. Telefon, który wraca ze schronu, przynosi do pokoju aktualny obraz sytuacji (zapasy, incydenty). Każdy telefon trzyma najnowszą migawkę od każdego węzła ([PROTOKOL_MESH.md](PROTOKOL_MESH.md), pkt 3).

## 6. Czego świadomie nie robimy
- **iOS.** Apple nie pozwala na stałe ogłaszanie BLE w tle ani na Nearby Connections w tej formie. Na slajdzie: „iOS w planach, przez węzły i SMS”.
- **Szyfrowania treści w wersji 1.** Zgłoszenia są podpisane, ale czytelne dla każdego przekaźnika (zob. otwarte pytanie O-3 w [DECYZJE.md](DECYZJE.md)).
- **Własnego stosu Wi-Fi Direct.** Nearby Connections sam decyduje, czy użyć BLE, Bluetooth czy Wi-Fi.
- **Dostępu do systemowego SOS satelitarnego.** Nie ma publicznego API ([DALEKI_ZASIEG.md](DALEKI_ZASIEG.md), pkt 4).
