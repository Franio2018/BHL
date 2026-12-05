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
| `Identity.kt` | klucz telefonu: tworzony raz, prywatny zaszyfrowany AES-GCM (`AesGcmKeyWrapper`) | `app/src/mesh/identity.ts` (DEMO) | W-02.2 |

## Zasady

- **Nigdy nie kodujemy ponownie cudzego zdarzenia.** `Event.raw` to bajty, które przyszły; dalej wysyłamy tylko je.
- Koder (`Cbor.encode`) jest dla własnych zdarzeń i ramek. Odrzuca liczby niecałkowite (W-K4).
- Telefon nie sprawdza schematu `d` (`strict` w TS ma tylko węzeł).
- **Klucz AES z Android Keystore** poda `:app`: `AesGcmKeyWrapper { keystoreKey() }`, gdzie klucz powstaje przez `KeyGenParameterSpec` z `PURPOSE_ENCRYPT or PURPOSE_DECRYPT`, `BLOCK_MODE_GCM`, `ENCRYPTION_PADDING_NONE`. Zaszyfrowany klucz trzymamy w katalogu aplikacji (wykluczonym z kopii zapasowej). Gdy blobu nie da się odszyfrować (kopia na innym telefonie), `Identity.loadOrCreate` tworzy nową tożsamość.
