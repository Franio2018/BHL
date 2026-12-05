# `app/src/mesh/`: torba, plotka i sync (A2, iteracje DEMO i DEMO-R)

Kontrakt A2 ↔ A3 („interfejs torby”, [ITERACJE.md](../../../docs/ITERACJE.md), pkt 1). UI nie dotyka Dexie ani wtyczki Nearby bezpośrednio, tylko obiektu `Mesh`. Od MVP te same metody da wtyczka `Mesh` w Kotlinie (PLAN.md, pkt 6), więc ekrany A3 się nie zmienią.

```ts
import { getMesh } from './mesh/index.ts';   // z app/src/
const mesh = await getMesh();                 // torba + klucz; radio jeszcze wyłączone

// ekran zgód (W-01.3)
const p = await mesh.checkPermissions();      // { granted, missing[] }
if (!p.granted) await mesh.requestPermissions();
await mesh.start();                           // Nearby: ogłaszaj + szukaj; sync z węzłem co 5 s; keepAwake

// zgłoszenie (W-05.3: promise kończy się PO zapisie w torbie → dopiero wtedy pokaż sukces)
const item = await mesh.publish('SOS', sosData({ pos }));          // okno „Cofnij” 5 s
const item2 = await mesh.publish('HAZARD', hazardData({ category: 'accident', pos }));
await mesh.publish('SURVEY', { ref: fromHex(item2.id), injured: true });
await mesh.undo(item.id);                     // true = usunięte, nic nie wyszło z telefonu

// stan
const list = await mesh.list();               // BagItem[] w kolejności priorytetu
const [snap] = await mesh.snapshots();        // najnowsza podpisana migawka (DEMO-R, W-J1.6): snap.points, snap.incidents, snap.gen
mesh.onChange(() => …);                       // nowe zdarzenie, potwierdzenie, cofnięcie, nowa migawka
mesh.onStatus((s) => …);                      // sąsiedzi, „niosę N”, kontakt ze sztabem
```

| Pole `BagItem` | Znaczenie dla UI |
|---|---|
| `own` | moje zgłoszenie (lista „Moje”) |
| `holdUntil` | do kiedy działa „Cofnij” (tylko własne) |
| `deliveredAt` | „✓ dotarło do sztabu” (węzeł potwierdził `NODE_ACK`) |
| `hops`, `via` | „📡 z sieci telefonów, N przeskok(i)” gdy `via === 'mesh'` |
| `type === 'ASSIGN'` i `ref` = id mojego zgłoszenia (albo w `data.also`) | „🚑 Ekipa w drodze” (`data.team` → nazwa z `TEAM`) |
| `trusted` | zdarzenie zaufanego węzła (`NODE_ACK`, `ASSIGN`) |
| `raw` | Wire w base64: `decodeWire(fromBase64(raw))` daje `Event` do `core/src/state/` |

`MeshStatus`: `neighbors[]` (połączone telefony), `found` (widziane), `advertising`, `discovering`, `carrying` / `carryingSos` („niosę N (k SOS)”), `node.lastOkAt` („sztab: X temu”), `node.lastError`, `permissions`.

## DEMO-R: co wraca przez mesh

- **W-15.3:** `NODE_ACK` i `ASSIGN` od zaufanego węzła są w torbie (`trusted: true`) i plotka niesie je jak każde zdarzenie, ale nigdy do węzła (`forNode`). Telefon, który nie był przy węźle, dostaje je od sąsiada: własne zgłoszenie dostaje `deliveredAt`, a `ASSIGN` z `ref` = moje zgłoszenie daje „🚑 Ekipa w drodze”. Fałszywe `NODE_ACK` od sąsiada (klucz spoza `seed/nodes.json`) Ingest odrzuca.
- **W-20.2:** po `NODE_ACK` cudze zdarzenie znika z torby („niosę N” spada) i dostaje nagrobek na 48 h. Nagrobek dostaje **każde** potwierdzone krótkie id, także zdarzenia, którego telefon jeszcze nie miał (potwierdzenie doszło przez mesh przed samym zgłoszeniem); bez nagrobka zostają własne i sam `NODE_ACK`.
- **W-J1.6:** migawka z odpowiedzi `/api/sync` (`snap`) trafia do tabeli `snapshots` (po jednej od węzła, tylko nowsza `gen`, podpis zaufanego węzła). `hello.snaps` = `[[node8, gen], …]`; po `have` sesja wysyła `snap` tylko sąsiadowi, który ma starszą albo żadną. Migawka jedzie jako `raw`, bez ponownego kodowania; jej `acked` czyści torbę jak `NODE_ACK`. Treść migawki (`points`, `incidents`) liczy A3.

## Pliki

| Plik | Co | Wymagania |
|---|---|---|
| `bag.ts` | `DexieBag`: torba w IndexedDB, `IngestStore` dla `ingest()` z `@iskra/core`, nagrobki, limity, `holdUntil`, `undo`, migawki | W-05.2, W-05.3, W-06.3, W-06.5, W-22.1, W-20.2, W-J1.6 |
| `identity.ts` | klucz Ed25519 przy pierwszym uruchomieniu, trwały w IndexedDB | W-02.1 (trwałość) |
| `frames.ts` | ramki `hello` / `have` / `want` / `events` / `snap` / `bye` w CBOR | PROTOKOL_MESH.md, pkt 3 |
| `gossip.ts` | `GossipSession`: sesja plotki + plotka gorliwa + ramka `snap`; zdarzenia i migawki jako `raw`, bez ponownego kodowania | W-J1.2, W-20.1, W-15.3, W-J1.6 |
| `sync.ts` | `NodeSync`: `POST /api/sync` (CBOR), `NODE_ACK` i `ASSIGN` z odpowiedzi przez Ingest, migawka `snap` do torby | W-17.1, W-J1.6 |
| `nearby.ts` | interfejs wtyczki `Nearby` (Kotlin) + atrapa w przeglądarce | W-J1.1 |
| `mesh.ts`, `index.ts` | `Mesh`: spina wszystko; `getMesh()` | |
| `MeshDevPanel.tsx` | ekran diagnostyczny do testu radia (W-K11), nie dla mieszkańca | |

## Adres węzła (DEMO: na sztywno)

Domyślnie `http://192.168.137.1:5080` (laptop jako hotspot Windows). Inaczej: zmienna `VITE_NODE_URL` przy budowaniu (`VITE_NODE_URL=http://192.168.1.10:5080 npm run build -w app`) albo pole „Adres węzła” na ekranie diagnostycznym (`mesh.setNodeUrl`, zapamiętane w `localStorage`). Zaufane węzły: `seed/nodes.json` (wbudowane przy budowaniu).

## Testy

`npm test` w korzeniu (Vitest, IndexedDB z `fake-indexeddb`): `app/test/` — torba na wektorze `testvectors/ack.json` (to samo zachowanie co `MemoryBag`), sesje plotki na 2, 3, 4 i 10 telefonach w pamięci, sync z prawdziwym węzłem A1 (`server/`) po HTTP, `Mesh` na atrapie wtyczki Nearby; `demo-r.test.ts`: potwierdzenie i przydział przez mesh (także łańcuch B → C → A), T-ACK z nagrobkami 48 h, migawka przez mesh (`acked`, `gen`, podróbka).
