# `:mesh`: czysta logika `MeshService` (A2, iteracja MVP)

Zwykły moduł Kotlin/JVM, bez API Androida. Tu jest wszystko, co da się sprawdzić testem JUnit bez telefonu i bez Nearby (W-K10): format na łączu, podpisy, tożsamość, a w kolejnych PR-ach `Ingest`, `Bag` i `GossipSession`. Warstwa Androida (`MeshService`, Room, `NearbyLink`, Keystore) jest w `:app` i tylko podaje tej logice bajty, zegar i miejsce na dane.

```
cd app/android
./gradlew :mesh:test          # nie wymaga Android SDK
```

Testy czytają wspólne wektory z `testvectors/` (te same co Vitest w `core/`, W-30.3).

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
| `Frames.kt` | ramki `hello` / `have` / `want` / `events` / `snap` / `bye`; każde pole od sąsiada sprawdzane | `app/src/mesh/frames.ts` | PROTOKOL_MESH.md, pkt 3 |
| `GossipSession.kt` | sesja z jednym sąsiadem + plotka gorliwa; `raw` bez ponownego kodowania; sąsiad „ma” zdarzenie dopiero po udanej wysyłce; `want` też pomija hops ≥ 32 i wstrzymane | `app/src/mesh/gossip.ts` | W-J1.2, W-J1.8, W-06.7, W-15.3, W-J1.6 |
| `SignedSnapshot.kt` | weryfikacja migawki: zaufany węzeł, podpis, `gen` ≤ now + 5 min, tylko nowsza | `core/src/signed-snapshot.ts` | W-J1.6 |
| `Identity.kt` | klucz telefonu: tworzony raz, prywatny zaszyfrowany AES-GCM (`AesGcmKeyWrapper`) | `app/src/mesh/identity.ts` (DEMO) | W-02.2 |

## Zasady

- **Nigdy nie kodujemy ponownie cudzego zdarzenia.** `Event.raw` to bajty, które przyszły; dalej wysyłamy tylko je.
- Koder (`Cbor.encode`) jest dla własnych zdarzeń i ramek. Odrzuca liczby niecałkowite (W-K4).
- Telefon nie sprawdza schematu `d` (`strict` w TS ma tylko węzeł).
- **Klucz AES z Android Keystore** poda `:app`: `AesGcmKeyWrapper { keystoreKey() }`, gdzie klucz powstaje przez `KeyGenParameterSpec` z `PURPOSE_ENCRYPT or PURPOSE_DECRYPT`, `BLOCK_MODE_GCM`, `ENCRYPTION_PADDING_NONE`. Zaszyfrowany klucz trzymamy w katalogu aplikacji (wykluczonym z kopii zapasowej). Gdy blobu nie da się odszyfrować (kopia na innym telefonie), `Identity.loadOrCreate` tworzy nową tożsamość.

## Kontrakt torby

`BagContractTest` (test) to zestaw reguł torby. Każda implementacja `Bag` dziedziczy go i podaje `newBag(...)`: dziś `MemoryBagContractTest`, w PR-ze z Room także torba w Room (test na JVM z Robolectric albo instrumentowany). Room nie może mieć innych reguł niż logika.
