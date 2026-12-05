# `@iskra/core`

Czysty TypeScript (bez API przeglądarki, Node i Capacitora). Import: `import { … } from '@iskra/core'`.

| Plik | Co |
|---|---|
| `codec.ts` | `createEvent`, `encodeBody`, `decodeWire`, `splitWire`, `idOf`, `shortId`, `eventToJson` |
| `crypto.ts` | `generateKeyPair`, `keyPairFromSecret`, `sign`, `verifySignature`, `sha256` (@noble/ed25519 3.x) |
| `events.ts` | kody typów, `Event`, `validateData` (schemat `d`, tylko liczby całkowite), `sosData`, `hazardData`, `toPos`, `bagTtl` |
| `verify.ts` | `verify(raw, now, {strict})` → `ok` albo powód; `REJECT_LABELS` |
| `prioritize.ts` | `prioritize`, `prioClass`, `narrowLinkOnly` |
| `ingest.ts` | `ingest(input, store, opts)`: jedna ścieżka przyjmowania (PROTOKOL_MESH.md, pkt 7) na dowolnym `IngestStore` |
| `memory-bag.ts` | `MemoryBag`: wzorcowa torba w pamięci (nagrobki, `NODE_ACK`, limity) |
| `signed-snapshot.ts` | `signSnapshot`, `decodeSnapshot`, `verifySnapshot`, `findAuthorKey` (migawka `resident` bez kluczy autorów SOS) |
| `trust.ts` | `trustedSet(seed/nodes.json)` |
| `vectors.ts` | konwencja JSON wektorów (`{"$bytes": hex}`) |
| `state/` | logika stanu (A3) |

Torba w Dexie (A2) implementuje `IngestStore` i woła `ingest()`; zachowanie ma być takie jak `MemoryBag` (test: `testvectors/ack.json`).

Wektory: `npm run vectors` (skrypt `tools/gen-vectors.ts`, klucze testowe w `testvectors/keys.json`). Każda zmiana formatu = nowy wektor (W-K9).
