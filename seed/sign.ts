// npm run seed: podpisuje seed.json kluczem „seed” i zapisuje seed-events.cbor i seed-events.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSeedEvents, seedCbor, seedJson } from './build.ts';
import { verify } from '../core/src/index.ts';

const dir = new URL('./', import.meta.url);
const seed = JSON.parse(readFileSync(new URL('seed.json', dir), 'utf8'));
const key = readFileSync(new URL('seed.key', dir), 'utf8');
const events = buildSeedEvents(seed, key);
for (const e of events) {
  const r = verify(e.raw, Date.now(), { strict: true });
  if (!r.ok) throw new Error(`${e.type} ${e.data.name}: ${r.reason} ${r.detail ?? ''}`);
}
writeFileSync(new URL('seed-events.cbor', dir), seedCbor(events));
writeFileSync(new URL('seed-events.json', dir), JSON.stringify(seedJson(events), null, 2) + '\n');
console.log(`seed: ${events.length} zdarzeń (${seed.points.length} POINT, ${seed.teams.length} TEAM), autor ${events[0]?.author}`);
