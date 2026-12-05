# `:mesh`: czysta logika `MeshService` (A2, iteracja MVP)

Zwykły moduł Kotlin/JVM, bez API Androida. Tu jest wszystko, co da się sprawdzić testem JUnit bez telefonu i bez Nearby (W-K10): format na łączu, podpisy, tożsamość, a w kolejnych PR-ach `Ingest`, `Bag` i `GossipSession`. Warstwa Androida (`MeshService`, Room, `NearbyLink`, Keystore) jest w `:app` i tylko podaje tej logice bajty, zegar i miejsce na dane.

```
cd app/android
./gradlew :mesh:test          # nie wymaga Android SDK
```

Testy czytają wspólne wektory z `testvectors/` (te same co Vitest w `core/`, W-30.3) i dane startowe z `seed/`.

Sync z prawdziwym węzłem (test pomijany bez zmiennej):
```
npm run dev -w server                                          # w korzeniu repo
ISKRA_NODE_URL=http://127.0.0.1:5080 ./gradlew :mesh:test --tests '*prawdziwy węzeł*'
```

Warstwa Androida dla `NodeLink` jest w `:app`, w pakiecie `pl.jjboss.iskra.node`: `NodeDiscovery` (NsdManager, `_iskra._tcp`) i `SeedAssets` (`assets/iskra/` kopiowane z `seed/` zadaniem `copyIskraSeed`). Podpięcie do usługi: `MeshRuntime` w `:app` (`pl.jjboss.iskra.service`) robi `SeedSnapshot.install` przy starcie, a `NodeLink.prepare` / `handle` woła na wątku rdzenia, samo HTTP na osobnym wątku.

| Plik | Co | Odpowiednik w TS | Wymagania |
|---|---|---|---|
| `Cbor.kt` | dekoder (dowolne cudze bajty, limit zagnieżdżenia 64, bez tagów) i deterministyczny koder (RFC 8949 pkt 4.2.1) | `cborg` | W-30.3 |
| `Codec.kt`, `Events.kt` | Wire, `id` = SHA-256(body), `decodeWire`, `createEvent`, kody typów | `core/src/codec.ts`, `events.ts` | W-30.3, W-K4 |
| `Crypto.kt` | Ed25519 (BouncyCastle), SHA-256 | `core/src/crypto.ts` | W-02.2 |
| `Verify.kt` | rozmiar ≤ 1024 B, wersja, podpis, `ts` ≤ now + 5 min; powody odrzucenia o tych samych nazwach | `core/src/verify.ts` | W-30.2 |
| `Prioritize.kt` | kolejność wysyłki: klasy 0–4, w klasie `ts`, potem `id` | `core/src/prioritize.ts` | W-21.1 |
| `Ingest.kt` | jedna ścieżka przyjmowania: nagrobek → duplikat → podpis → zaufanie **przed** limitami → limity autora (60/h, 5 SOS/h) → zapis; `NODE_ACK` od zaufanego czyści torbę | `core/src/ingest.ts` | W-55.3, W-29.1, W-30.2, W-30.4 |
| `Bag.kt` | interfejs torby: `forMesh` (bez hops ≥ 32), `forNode` (bez zdarzeń węzła), okno „Cofnij”, `expire`, „niosę N”, „przekazano N telefonom” | `app/src/mesh/bag.ts` (DEMO) | W-20.3, W-24.1, W-06.7, W-J1.8, W-05.2 |
| `MemoryBag.kt` | torba w pamięci: limity 500 zdarzeń / 1 MB (SOS i własne zostają), TTL cudzych, własne 7 dni po potwierdzeniu, nagrobki 48 h z limitem 20 000 | `core/src/memory-bag.ts` | W-20.2, W-20.3, W-24.1 |
| `PersistentBag.kt` | trwała torba: reguły z `MemoryBag`, każda zmiana w jednej transakcji `BagStore` przed powrotem z metody (W-05.3); po restarcie ten sam stan. Na telefonie `RoomBagStore` (`:app`, `pl.jjboss.iskra.store`) | `app/src/mesh/bag.ts` (Dexie, DEMO) | N-03, W-20.3, W-24.1 |
| `Frames.kt` | ramki `hello` / `have` / `want` / `events` / `snap` / `bye`; każde pole od sąsiada sprawdzane | `app/src/mesh/frames.ts` | PROTOKOL_MESH.md, pkt 3 |
| `GossipSession.kt` | sesja z jednym sąsiadem + plotka gorliwa; `raw` bez ponownego kodowania; sąsiad „ma” zdarzenie dopiero po udanej wysyłce; `want` też pomija hops ≥ 32 i wstrzymane | `app/src/mesh/gossip.ts` | W-J1.2, W-J1.8, W-06.7, W-15.3, W-J1.6 |
| `NodeLink.kt` | sync z węzłem: adresy mDNS → ustawienia/QR → internet (obcy klucz z mDNS pominięty), `POST /api/sync` ≤ 256 KB, `NODE_ACK` i `out` przez `Ingest`, migawka, rytm 10 s / 30 s / 5 min, `hasNode` (bit2 `endpointInfo`); `UrlConnectionNodeHttp`; `SeedSnapshot.install` | `app/src/mesh/sync.ts` (DEMO) | W-17.1, W-17.4, W-17.5, W-01.5 |
| `Scheduler.kt` | tryby aktywny / czuwanie / oszczędny / latarnia i stan radia (ogłaszanie, szukanie 10 s / 60 s); własne niepotwierdzone SOS trzyma tryb aktywny do `NODE_ACK` | — | N-09, W-46.1 |
| `EndpointInfo.kt` | 10 B w ogłoszeniu Nearby: wersja, flagi, skrót torby, sesja zmieniana co godzinę | — | W-J1.9 |
| `LinkPolicy.kt` | kiedy łączyć: równe skróty → nie, inicjuje mniejsza sesja (druga po 3 s), limit 4, ochłonięcie 60 s, 15 s ciszy → rozłączenie, „duchy” | `PeerTable.kt` (DEMO) | N-08, W-J1.7 |
| `SignedSnapshot.kt` | weryfikacja migawki: zaufany węzeł, podpis, `gen` ≤ now + 5 min, tylko nowsza | `core/src/signed-snapshot.ts` | W-J1.6 |
| `MeshCore.kt` | rdzeń usługi bez API Androida: `publish` (podpis, okno „Cofnij” 5 s dla SOS i HAZARD), `cancel`, sesje z sąsiadami (`connected` / `frame` / `disconnected`, plotka gorliwa po zmianie torby), sync z węzłem, `ASSIGN` dla mnie → powiadomienie | `app/src/mesh/mesh.ts` (DEMO) | N-08, W-J2.2, W-05.2, W-15.4 |
| `LocationPolicy.kt` | `Fix` (mikrostopnie, m, ms) i kiedy dosłać `LOCATION_UPDATE`: fix lepszy o połowę albo o ≥ 50 m promienia na mapie, raz na minutę, najwyżej 10 na zgłoszenie, nie w oknie „Cofnij”; `wanted` = czy włączać GPS | `core/src/state` (`radius`) | W-05.8 |
| `Identity.kt` | klucz telefonu: tworzony raz, prywatny zaszyfrowany AES-GCM (`AesGcmKeyWrapper`) | `app/src/mesh/identity.ts` (DEMO) | W-02.2 |

## Zasady

- **Nigdy nie kodujemy ponownie cudzego zdarzenia.** `Event.raw` to bajty, które przyszły; dalej wysyłamy tylko je.
- Koder (`Cbor.encode`) jest dla własnych zdarzeń i ramek. Odrzuca liczby niecałkowite (W-K4).
- Telefon nie sprawdza schematu `d` (`strict` w TS ma tylko węzeł).
- **Klucz AES z Android Keystore** poda `:app`: `AesGcmKeyWrapper { keystoreKey() }`, gdzie klucz powstaje przez `KeyGenParameterSpec` z `PURPOSE_ENCRYPT or PURPOSE_DECRYPT`, `BLOCK_MODE_GCM`, `ENCRYPTION_PADDING_NONE`. Zaszyfrowany klucz trzymamy w katalogu aplikacji (wykluczonym z kopii zapasowej). Gdy blobu nie da się odszyfrować (kopia na innym telefonie), `Identity.loadOrCreate` tworzy nową tożsamość.

## Kontrakt torby

`BagContractTest` (test) to zestaw reguł torby. Każda implementacja `Bag` dziedziczy go i podaje `newBag(...)`: `MemoryBagContractTest`, `PersistentBagContractTest` i `ReloadingBagContractTest` (każdy odczyt ze świeżo wczytanej torby). Room w `:app` tylko zapisuje różnice (`RoomBagStore`); że oddaje ten sam stan, sprawdza test na telefonie `StoreInstrumentedTest` (`./gradlew connectedDebugAndroidTest`). Klucz telefonu: `KeystoreIdentity` (AES-GCM z Android Keystore, blob w `noBackupFilesDir`).

## Usługa w `:app` (A2, MVP)

| Plik (`app/src/main/java/pl/jjboss/iskra/`) | Co |
|---|---|
| `service/MeshRuntime.kt` | jeden `MeshCore` na proces, wątek rdzenia `iskra-mesh`, pętla co 1 s (`Scheduler` → radio), pętla węzła, ustawienia (`role`, `nodeUrl`, włączona) |
| `service/NearbyLink.kt` | Nearby Connections: `endpointInfo` w ogłoszeniu, decyzje z `LinkPolicy`, bajty do `MeshCore.frame` |
| `service/FixSource.kt` | LocationManager (GPS, sieć) bez Usług Google; nasłuch tylko, gdy UI na wierzchu albo jest własne otwarte zgłoszenie. Fix → `MeshCore.onFix` |
| `service/MeshService.kt` | usługa pierwszoplanowa `connectedDevice`, stałe powiadomienie („Tryb · obok · niosę N”), bateria, `PARTIAL_WAKE_LOCK` tylko w trybie aktywnym i latarni, bateria do `battery` w SOS i HAZARD (W-50.1), typ `location` przy zgodzie na lokalizację, „🚑 Ekipa w drodze”; `BootReceiver` (start po restarcie i aktualizacji) |
| `plugin/MeshPlugin.kt`, `plugin/JsData.kt` | wtyczka Capacitora `Mesh` dla UI; bstr z JS jako `{"$bytes": hex}`, tylko liczby całkowite |

Strona TS: `app/src/mesh/kotlin-mesh-api.ts` (`KotlinMeshApi implements MeshApi`). Przełączenie UI z `TsMeshApi` na `KotlinMeshApi` w `app/src/api/index.ts` należy do A3.

Do sprawdzenia na telefonach (emulator nie ma Bluetooth): T-ROOM (zgłoszenie przeżywa restart), T-CHAIN (A → B → węzeł → `NODE_ACK` wraca do A), T-REACT (zgaszony ekran), start po restarcie telefonu, `./gradlew connectedDebugAndroidTest`.
