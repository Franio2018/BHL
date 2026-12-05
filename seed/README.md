# Dane startowe

| Plik | Co | W repo |
|---|---|---|
| `seed.json` | punkty (`POINT`) i ekipy (`TEAM`) bez podpisów, ze stałym `ts` | tak |
| `seed.key` | klucz prywatny „seed” (hex, 32 B). **Świadomy wyjątek, tylko na demo** (MODEL_DANYCH.md, pkt 6). Nie zmieniaj rozszerzenia na `.pem`. | tak |
| `seed-events.cbor` | CBOR: tablica `Wire` (bstr) podpisanych zdarzeń | tak, generowany |
| `seed-events.json` | to samo w JSON (`raw` w base64) + nazwy i krótkie id ekip, dla UI i dashboardu | tak, generowany |
| `seed-snapshot.cbor` | pierwsza migawka do APK (W-01.5): punkty z `seed.json`, podpis klucza węzła demo, `gen` = `ts` danych startowych. Do APK (`assets/iskra/`, razem z `nodes.json`) kopiuje ją zadanie `copyIskraSeed` w `app/android/app/build.gradle`; JUnit `NodeLinkTest` sprawdza ją w Kotlinie | tak, generowany na laptopie demo |
| `nodes.json` | klucze **publiczne** zaufanych węzłów (lista wkompilowana w aplikację, O-5 v1) | tak |

```
npm run seed                 # podpisz seed.json → seed-events.*
npm run seed:snapshot        # migawka do APK (wymaga server/data/node.key z nodes.json)
npm run keygen               # klucz węzła w server/data/node.key (poza repo), wypisuje klucz publiczny
npm run keygen -- --add      # … i dopisuje go do seed/nodes.json
```

Podpis Ed25519 jest deterministyczny, więc `npm run seed` wszędzie daje te same `id`. Test `seed/seed.test.ts` sprawdza, że pliki w repo są aktualne.

**Węzeł demo:** klucz prywatny leży tylko w `server/data/node.key` na laptopie demo. Po zmianie laptopa: `npm run keygen -- --add`, `npm run seed:snapshot`, commit `nodes.json` i `seed-snapshot.cbor`, przebudowa aplikacji. Test w `seed.test.ts` wykryje migawkę podpisaną kluczem spoza listy.

Treść migawki startowej to na razie `seedPointStates()` (punkty bez prognozy). Gdy A3 doda `snapshot()` w `core/src/state/`, skrypt ma liczyć treść tą funkcją.
