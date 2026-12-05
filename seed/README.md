# Dane startowe

| Plik | Co | W repo |
|---|---|---|
| `seed.json` | punkty (`POINT`) i ekipy (`TEAM`) bez podpisów, ze stałym `ts` | tak |
| `seed.key` | klucz prywatny „seed” (hex, 32 B). **Świadomy wyjątek, tylko na demo** (MODEL_DANYCH.md, pkt 6). Nie zmieniaj rozszerzenia na `.pem`. | tak |
| `seed-events.cbor` | CBOR: tablica `Wire` (bstr) podpisanych zdarzeń | tak, generowany |
| `seed-events.json` | to samo w JSON (`raw` w base64) + nazwy i krótkie id ekip, dla UI i dashboardu | tak, generowany |
| `nodes.json` | klucze **publiczne** zaufanych węzłów (lista wkompilowana w aplikację, O-5 v1) | tak |

```
npm run seed                 # podpisz seed.json → seed-events.*
npm run keygen               # klucz węzła w server/data/node.key (poza repo), wypisuje klucz publiczny
npm run keygen -- --add      # … i dopisuje go do seed/nodes.json
```

Podpis Ed25519 jest deterministyczny, więc `npm run seed` wszędzie daje te same `id`. Test `seed/seed.test.ts` sprawdza, że pliki w repo są aktualne.

**Węzeł demo:** klucz prywatny leży tylko w `server/data/node.key` na laptopie demo. Po zmianie laptopa: `npm run keygen -- --add`, commit `nodes.json`, przebudowa aplikacji.
