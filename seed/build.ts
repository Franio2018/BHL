// Budowanie zdarzeń startowych (czyste, bez Node): używa go skrypt i test.
import { encode } from 'cborg';
import { createEvent, fromHex, shortIdHex, toBase64, toPos, type Event } from '../core/src/index.ts';

export type SeedFile = {
  ts: number;
  points: { name: string; kind: string; lat: number; lon: number; acc: number; capacity: number; generator: boolean; stock: Record<string, number>; people: number }[];
  teams: { name: string }[];
};

export function buildSeedEvents(seed: SeedFile, seedKeyHex: string): Event[] {
  const secretKey = fromHex(seedKeyHex.trim());
  const out: Event[] = [];
  seed.points.forEach((p, i) => {
    out.push(createEvent({
      secretKey, type: 'POINT', ts: seed.ts + i,
      data: {
        name: p.name, kind: p.kind, pos: toPos(p.lat, p.lon, p.acc, seed.ts),
        capacity: p.capacity, generator: p.generator, stock: p.stock, people: p.people,
      },
    }));
  });
  seed.teams.forEach((t, i) => {
    out.push(createEvent({ secretKey, type: 'TEAM', ts: seed.ts + 1000 + i, data: { name: t.name } }));
  });
  return out;
}

export function seedCbor(events: Event[]): Uint8Array {
  return encode(events.map((e) => e.raw));
}

export function seedJson(events: Event[]) {
  return {
    description: 'Wygenerowane przez `npm run seed` z seed.json. Nie edytuj ręcznie.',
    author: events[0]?.author,
    events: events.map((e) => ({ type: e.type, id: e.id, id8: shortIdHex(e.id), name: e.data.name, raw: toBase64(e.raw) })),
  };
}
