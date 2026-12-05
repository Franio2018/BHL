# Aplikacja telefonu (`app/`)

React + Vite w WebView Capacitora. Ekrany i logika UI: Os. 3 (`app/src/`). Projekt Androida, wtyczki i warstwa mesh: Os. 2 (`app/android/`, `app/src/mesh/`).

```
npm run dev -w app      # podgląd w przeglądarce, http://localhost:5173
npm run build -w app    # app/dist → npx cap sync android (A2)
```

## Kontrakt UI ↔ mesh

[`src/api/mesh.ts`](src/api/mesh.ts): interfejs `MeshApi` o kształcie wtyczki `Mesh` z [PLAN.md, pkt 6](../docs/PLAN.md). UI nie ma własnej bazy zdarzeń: bierze wszystko z `bag()` i `snapshots()`, a zapisuje przez `publish()`.

- **DEMO:** implementację w TS (torba w Dexie + wtyczka `Nearby`) robi A2 i podmienia w [`src/api/index.ts`](src/api/index.ts).
- **Do tego czasu:** [`FakeMesh`](src/api/fake-mesh.ts), czyli prawdziwe zdarzenia z `core/` (podpis, `ingest`, `MemoryBag`) z torbą w `localStorage`, bez radia.
- **MVP:** adapter na wtyczkę `Mesh` (Kotlin).
