# Wektory testowe (TS ↔ Kotlin)

Wspólne przypadki dla Vitest (`core/test/`, `server/test/`) i JUnit (`app/android/app/src/test/`, A2). **Te same pliki, identyczne wyniki** (W-30.3). Generuje je `npm run vectors` (`tools/gen-vectors.ts`). Są deterministyczne: CBOR według RFC 8949 pkt 4.2.1 i Ed25519 dają za każdym razem te same bajty, a Vitest sprawdza, że pliki w repo są aktualne.

Każda zmiana formatu albo `Ingest` = zmiana generatora + `npm run vectors` + PR z „OK” drugiej osoby (W-K9).

## Konwencje

- Bajty jako hex (małe litery). W polach `data` / `content` bstr zapisujemy jako `{"$bytes": "<hex>"}`; reszta to zwykły JSON (liczby całkowite, tekst, `true`/`false`).
- `keys.json`: klucze prywatne Ed25519 (32 B, hex) **tylko do testów**. Klucz publiczny liczysz z prywatnego.
- Zegar odbiorcy jest w wektorze (`now`); nie używaj zegara systemowego.
- Powody odrzucenia (te same nazwy w Kotlinie): `too_large`, `malformed`, `unknown_version`, `bad_signature`, `future_ts`, `untrusted_node`, `rate_limit`, `bad_schema`; dla migawek dodatkowo `future_gen`, `stale`.

## Pliki i co JUnit ma sprawdzić

| Plik | Wejście | Oczekiwane |
|---|---|---|
| `codec.json` | `key`, `type`, `t`, `ts`, `data` | Kotlin koduje `body` bajt w bajt jak `body` (klucze mapy: krótsze najpierw, potem bajtowo; najkrótsze kodowanie liczb), `id` = SHA-256(body), `sig` = Ed25519(id), `wire`. Dekodowanie `wire` daje `type`, `author`, `ts`. `lora: true` → `wireLen` ≤ 220. |
| `verify.json` | `wire`, `now`, `strict` (domyślnie false) | `"ok"` albo powód. `strict` = schemat `d` (tylko węzeł; telefon może pominąć te przypadki). Granice: 1024 B ok, 1025 B `too_large`; `ts = now + 5 min` ok, +1 ms `future_ts`. |
| `prioritize.json` | `events[].wire` (kolejność napływu) | `expected[].id`: kolejność wysyłki. Wynik nie zależy od kolejności wejścia. |
| `ack.json` → `phone` | `bagStart` (przez Ingest, `now` z wpisu), potem `steps` (przez Ingest, `now` z pliku), `self`, `trustedNodes` | `expect.results` (`accepted`, `duplicate`, `tombstone`, `ignored`, `rejected:<powód>`), `expect.bag` (id, własne, dostarczone), `expect.tombstones` (krótkie id), `expect.forNode` (co oddać węzłowi: bez `NODE_ACK` i `ASSIGN`, W-17.4). |
| `ack.json` → `node` | kroki `/api/sync` | tylko węzeł (`server/test/node.test.ts`). |
| `deny.json` | zgłoszenia + `DENY` | `reports`, `score`, `label` incydentu; `expect: null` = przypadek otwarty. Dla `incidents()` (A3, TS); Kotlin nie liczy stanu. |
| `snapshot.json` | `raw`, `now`, `currentGen?`, `trustedNodes` | `"ok"` albo powód; `signed` = podpis treści `content` kluczem `node` przy `gen`. Telefon trzyma najnowszą migawkę każdego węzła. |

## Kolejność kroków Ingest (PROTOKOL_MESH.md, pkt 7)

rozmiar ≤ 1024 B → dekodowanie (`v`, `t`, `a`, `ts`, `d`) → nagrobek (`tombstone`, po cichu) → duplikat (`duplicate`, hops = min) → wersja → podpis → `ts` ≤ now + 5 min → (`strict`: schemat) → `NODE_ACK`/`ASSIGN` tylko od zaufanych (`untrusted_node`) → telefon: `POINT`/`TEAM` nie do torby (`ignored`) → limity autora (60/h, 5 SOS/h; bez limitu dla zaufanych i własnych) → zapis.

Wzorcowa implementacja: `core/src/ingest.ts` + `core/src/memory-bag.ts`.
