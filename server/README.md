# Węzeł ISKRY (`server/`)

Node 24+, bez kompilacji (TypeScript uruchamiany bezpośrednio przez Node). Dziennik w SQLite (`node:sqlite`).

```
npm run dev -w server        # port 5080, dane w server/data/ (poza repo)
npm run keygen -- --add      # klucz węzła + wpis w seed/nodes.json (raz na laptop demo)
```

Zmienne: `ISKRA_PORT` (5080), `ISKRA_DATA` (`server/data`), `ISKRA_NO_LIMITS=1` wyłącza limity autora (60 zdarzeń / 5 SOS na godzinę) na czas prób demo.

Przy starcie węzeł wypisuje swój klucz publiczny i adresy `http://<IP>:5080/api/sync`. Jeśli klucza nie ma w `seed/nodes.json`, ostrzega: telefony odrzuciłyby jego `NODE_ACK` i `ASSIGN`.

## Kontrakt A1 ↔ A2: `POST /api/sync`

Zwykłe HTTP, CORS `*` (WebView Capacitora). Treść i odpowiedź w CBOR (`Content-Type: application/cbor`).

```
prośba     { "events": [ [raw: bstr, hops: uint, via?: tstr], … ] }    // albo same bstr
odpowiedź  { "node": bstr32,            // klucz publiczny węzła
             "now": uint,               // zegar węzła (ms)
             "acks": [bstr, …],         // NODE_ACK (Wire) dla zdarzeń z tej prośby: nowe albo istniejące
             "out":  [bstr, …],         // ASSIGN (Wire) z ostatnich 24 h
             "rejected": [[index, reason], …] }
```

- `hops`: liczba przeskoków telefon → telefon, z jaką zdarzenie przyszło (własne: 0). `via` opcjonalne; domyślnie `mesh` gdy `hops > 0`, inaczej `node`.
- **Nie wysyłaj zdarzeń zaufanych węzłów** (`NODE_ACK`, `ASSIGN`) do węzła (MODEL_DANYCH.md, pkt 4). Gdy jednak przyjdą, węzeł je zapisze i nie potwierdzi.
- Ponowne oddanie potwierdzonego zdarzenia zwraca **ten sam** `raw` `NODE_ACK` (`testvectors/ack.json`).
- `acks` i `out` przyjmuj przez `ingest()` z `@iskra/core` z listą z `seed/nodes.json`.
- Powody odrzucenia: `too_large`, `malformed`, `unknown_version`, `bad_signature`, `future_ts`, `untrusted_node`, `rate_limit`, `bad_schema` (etykiety: `REJECT_LABELS`). Odrzucone trafiają do tabeli `rejects`.
- Migawki w odpowiedzi jeszcze nie ma: `snapshot()` liczy A3 w `core/src/state/`. Gdy powstanie, dojdzie pole `snap` (podpisana migawka).

## Kontrakt A1 ↔ A3: WebSocket `/ws` (JSON)

Serwer → dashboard:

| Wiadomość | Kiedy |
|---|---|
| `{t:'hello', node, view:'staff', now}` | po połączeniu |
| `{t:'events', full:true, items:[…]}` | po połączeniu: cały dziennik (z `POINT`, `TEAM`, `NODE_ACK`, `ASSIGN`) |
| `{t:'events', full:false, items:[…]}` | nowe zdarzenia w dzienniku (≤ 2 s od zapisu) |
| `{t:'stats', node, now, events, rejected, rejectsByReason}` | po połączeniu i po każdej zmianie |
| `{t:'reject', at, reason, detail?}` | odrzucona fałszywka |
| `{t:'ok', req, id}` / `{t:'error', req?, message}` | odpowiedź na polecenie |

Element `items`: `{id, type, t, author, ts, data, sig, raw, via, hops, receivedAt}`; bstr w `data` jako hex, `raw` w base64 (`decodeWire(fromBase64(raw))` daje pełny `Event` do funkcji z `core/src/state/`).

Dashboard → serwer: `{t:'assign', req?, ref, team, also?}`. `ref` = id zgłoszenia (hex 64 albo krótkie hex 16), `team` = id zdarzenia `TEAM` (hex 64 albo 16), `also` = najwyżej 2 krótkie id innych zgłoszeń z incydentu. Węzeł podpisuje `ASSIGN` swoim kluczem, zapisuje go i oddaje w `out` każdej kolejnej odpowiedzi `/api/sync`.

## Pomocnicze (JSON)

`GET /api/status`, `GET /api/events`, `GET /api/rejects` (ostatnie 100, z etykietą po polsku), `GET /api/teams`, `POST /api/assign {ref, team, also?}`. Jeśli istnieje `dashboard/dist/`, węzeł serwuje go pod `/`.
