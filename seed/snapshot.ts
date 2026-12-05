// npm run seed:snapshot: pierwsza migawka wbudowana w APK (W-01.5), podpisana kluczem węzła demo.
// Wymaga server/data/node.key, którego klucz publiczny jest w seed/nodes.json (laptop demo).
// gen = ts danych startowych, więc migawka z tym samym kluczem jest zawsze taka sama.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSeedEvents, seedPointStates } from './build.ts';
import { signSnapshot, toHex, trustedSet } from '../core/src/index.ts';
import { loadOrCreateNodeKey } from '../server/src/key.ts';

const dir = new URL('./', import.meta.url);
const seed = JSON.parse(readFileSync(new URL('seed.json', dir), 'utf8'));
const events = buildSeedEvents(seed, readFileSync(new URL('seed.key', dir), 'utf8'));
const key = loadOrCreateNodeKey(new URL('../server/data/', import.meta.url));
const trusted = trustedSet(JSON.parse(readFileSync(new URL('nodes.json', dir), 'utf8')));
if (!trusted.has(toHex(key.publicKey))) {
  console.error('Klucza z server/data/node.key nie ma w seed/nodes.json: telefony odrzuciłyby tę migawkę. Uruchom: npm run keygen -- --add');
  process.exit(1);
}
const raw = signSnapshot({ view: 'resident', points: seedPointStates(events), incidents: [] }, key, seed.ts);
writeFileSync(new URL('seed-snapshot.cbor', dir), raw);
console.log(`seed-snapshot.cbor: ${raw.length} B, ${seed.points.length} punktów, węzeł ${toHex(key.publicKey)}`);
