// Generuje testvectors/*.json z kluczy testowych (testvectors/keys.json).
// Uruchom: npm run vectors   (Node 24+, bez kompilacji)
// Wektory są deterministyczne: CBOR (RFC 8949 4.2.1) i Ed25519 dają za każdym razem te same bajty.
import { readFileSync, writeFileSync } from 'node:fs';
import { encode } from 'cborg';
import {
  createEvent, encodeWire, splitWire, sha256, idOf, sign, fromHex, toHex, publicKeyOf, shortId, shortIdHex, toPos,
  dataToVectorJson, prioritize, signSnapshot, keyPairFromSecret, ingest, MemoryBag, HAZARD_CATEGORIES,
  type Event, type EventType,
} from '../core/src/index.ts';

const root = new URL('../testvectors/', import.meta.url);
const keys = JSON.parse(readFileSync(new URL('keys.json', root), 'utf8')).keys as Record<string, string>;
const sk = (name: string) => fromHex(keys[name]!);
const pk = (name: string) => toHex(publicKeyOf(sk(name)));

const T0 = 1765004440000; // 6.12.2025, ok. 07:00 UTC; stały czas wektorów
const MAX_U64_TS = 9_007_199_254_740_991; // największe ts (najgorszy przypadek rozmiaru)
const fullPos = { lat: -89_999_999, lon: -179_999_999, acc: 65_535, fixTs: MAX_U64_TS };
const demoPos = toPos(52.2185, 20.99001, 20, T0 - 14 * 60_000);

function ev(key: string, type: EventType, ts: number, data: Record<string, unknown>): Event {
  return createEvent({ secretKey: sk(key), type, ts, data });
}
const ref = (e: Event) => fromHex(e.id);
const id8 = (e: Event) => shortId(e.id);
const hexOf = (e: Event) => toHex(e.raw);

function write(name: string, obj: unknown) {
  writeFileSync(new URL(name, root), JSON.stringify(obj, null, 2) + '\n');
  console.log(`zapisano testvectors/${name}`);
}

// ── codec.json ──────────────────────────────────────────────────────────────
const sosRef = new Uint8Array(32).fill(0xab);
const id8s = (n: number) => Array.from({ length: n }, (_, i) => new Uint8Array(8).fill(i + 1));
type CodecCase = { name: string; key: string; type: EventType; ts: number; data: Record<string, unknown>; lora?: boolean };
const codecCases: CodecCase[] = [
  { name: 'SOS demo (pozycja sprzed 14 min, bateria 8%)', key: 'residentA', type: 'SOS', ts: T0, data: { pos: demoPos, battery: 8 } },
  { name: 'SOS najgorszy przypadek', key: 'residentA', type: 'SOS', ts: MAX_U64_TS, data: { pos: fullPos, battery: 100, ch: 'beacon' }, lora: true },
  { name: 'SOS bez lokalizacji', key: 'residentA', type: 'SOS', ts: T0, data: { noLocation: true, battery: 54, ch: 'mesh' }, lora: true },
  ...HAZARD_CATEGORIES.map((category) => ({
    name: `HAZARD ${category} najgorszy przypadek`, key: 'residentB', type: 'HAZARD' as const, ts: MAX_U64_TS,
    data: { category, pos: fullPos, battery: 100 }, lora: true,
  })),
  { name: 'SURVEY najgorszy przypadek', key: 'residentA', type: 'SURVEY', ts: MAX_U64_TS, data: { ref: sosRef, injured: true, people: 10_000, what: 'worse' }, lora: true },
  { name: 'LOCATION_UPDATE najgorszy przypadek', key: 'residentA', type: 'LOCATION_UPDATE', ts: MAX_U64_TS, data: { ref: sosRef, pos: fullPos }, lora: true },
  { name: 'CLOSE najgorszy przypadek', key: 'residentA', type: 'CLOSE', ts: MAX_U64_TS, data: { ref: sosRef, reason: 'resolved' }, lora: true },
  { name: 'NODE_ACK z 8 id (LoRa)', key: 'node', type: 'NODE_ACK', ts: MAX_U64_TS, data: { ids: id8s(8) }, lora: true },
  { name: 'NODE_ACK z 16 id', key: 'node', type: 'NODE_ACK', ts: MAX_U64_TS, data: { ids: id8s(16) } },
  { name: 'ASSIGN z 2 id w also', key: 'node', type: 'ASSIGN', ts: MAX_U64_TS, data: { ref: sosRef, team: id8s(1)[0], also: id8s(2) }, lora: true },
  { name: 'STOCK_DELTA −10 l wody', key: 'residentB', type: 'STOCK_DELTA', ts: T0, data: { ref: sosRef, resource: 'water', delta: -10 } },
  { name: 'POINT_STATUS full', key: 'residentB', type: 'POINT_STATUS', ts: T0, data: { ref: sosRef, status: 'full' } },
  { name: 'TEAM', key: 'node', type: 'TEAM', ts: T0, data: { name: 'OSP Ekipa 1' } },
  { name: 'DENY', key: 'residentB', type: 'DENY', ts: MAX_U64_TS, data: { ref: sosRef } },
  { name: 'Nieznany typ 23', key: 'residentA', type: 'UNKNOWN_23', ts: T0, data: { x: 1 } },
];
write('codec.json', {
  description:
    'Treść → body (CBOR, RFC 8949 4.2.1) → id = SHA-256(body) → sig = Ed25519(id) → Wire = [body, sig]. ' +
    'bstr w `data` zapisane jako {"$bytes": hex}. `lora: true` = Wire musi mieć ≤ 220 B. Klucze: keys.json.',
  cases: codecCases.map((c) => {
    const e = ev(c.key, c.type, c.ts, c.data);
    const { body } = splitWire(e.raw);
    return {
      name: c.name, key: c.key, author: e.author, type: c.type, t: e.t, ts: c.ts,
      data: dataToVectorJson(c.data),
      body: toHex(body), id: e.id, id8: shortIdHex(e.id), sig: e.sig, wire: hexOf(e), wireLen: e.raw.length,
      ...(c.lora ? { lora: true } : {}),
    };
  }),
});

// ── verify.json ─────────────────────────────────────────────────────────────
const good = ev('residentA', 'SOS', T0, { pos: demoPos, battery: 8 });
const flip = (raw: Uint8Array, at: number) => { const c = raw.slice(); c[at]! ^= 0x01; return c; };
/** Podpisuje dowolną mapę treści (do przypadków, których encodeBody nie wyprodukuje). */
const signedRaw = (key: string, bodyMap: Record<string, unknown>) => {
  const body = encode(bodyMap);
  return encodeWire(body, sign(sk(key), idOf(body)));
};
const a = fromHex(pk('residentA'));
const bigData = { blob: new Uint8Array(1100) };
/** Zdarzenie typu 23 z `Wire` o dokładnie `size` bajtach (granica 1024 B). */
const exactSize = (size: number) => {
  for (let n = size - 200; n < size; n++) {
    const raw = ev('residentA', 'UNKNOWN_23', T0, { blob: new Uint8Array(n) }).raw;
    if (raw.length === size) return raw;
  }
  throw new Error(`nie da się trafić ${size} B`);
};
const verifyCases = [
  { name: 'Wire dokładnie 1024 B', wire: exactSize(1024), now: T0, expect: 'ok' },
  { name: 'Wire 1025 B', wire: exactSize(1025), now: T0, expect: 'too_large' },
  { name: 'ts dokładnie 5 min w przyszłości', wire: ev('residentA', 'SOS', T0 + 300_000, { noLocation: true }).raw, now: T0, expect: 'ok' },
  { name: 'ts 5 min i 1 ms w przyszłości', wire: ev('residentA', 'SOS', T0 + 300_001, { noLocation: true }).raw, now: T0, expect: 'future_ts' },
  { name: 'poprawne SOS', wire: good.raw, now: T0, expect: 'ok' },
  { name: 'zmieniony ostatni bajt podpisu', wire: flip(good.raw, good.raw.length - 1), now: T0, expect: 'bad_signature' },
  { name: 'zmieniony ostatni bajt treści (ts)', wire: flip(good.raw, good.raw.length - 67), now: T0, expect: 'bad_signature' },
  { name: 'ts 10 min w przyszłości', wire: ev('residentA', 'SOS', T0 + 600_000, { noLocation: true }).raw, now: T0, expect: 'future_ts' },
  { name: 'ts 4 min w przyszłości', wire: ev('residentA', 'SOS', T0 + 240_000, { noLocation: true }).raw, now: T0, expect: 'ok' },
  { name: 'Wire ponad 1024 B', wire: signedRaw('residentA', { v: 1, t: 23, a, ts: T0, d: bigData }), now: T0, expect: 'too_large' },
  { name: 'ucięte Wire', wire: good.raw.slice(0, 40), now: T0, expect: 'malformed' },
  { name: 'brak pola d', wire: signedRaw('residentA', { v: 1, t: 2, a, ts: T0 }), now: T0, expect: 'malformed' },
  { name: 'nieznana wersja v=2', wire: signedRaw('residentA', { v: 2, t: 2, a, ts: T0, d: {} }), now: T0, expect: 'unknown_version' },
  { name: 'liczba niecałkowita w d (węzeł)', wire: signedRaw('residentA', { v: 1, t: 2, a, ts: T0, d: { battery: 8.5 } }), now: T0, strict: true, expect: 'bad_schema' },
  { name: 'liczba niecałkowita w d (telefon)', wire: signedRaw('residentA', { v: 1, t: 2, a, ts: T0, d: { battery: 8.5 } }), now: T0, expect: 'ok' },
  { name: 'HAZARD z nieznaną kategorią (węzeł)', wire: ev('residentB', 'HAZARD', T0, { category: 'zombie', noLocation: true }).raw, now: T0, strict: true, expect: 'bad_schema' },
  { name: 'nieznany typ 23 (węzeł)', wire: ev('residentA', 'UNKNOWN_23', T0, { x: 1 }).raw, now: T0, strict: true, expect: 'ok' },
];
write('verify.json', {
  description: 'Wire (hex) + zegar odbiorcy `now` → "ok" albo powód odrzucenia. `strict: true` = schemat `d` (tylko węzeł).',
  cases: verifyCases.map((c) => ({ ...c, wire: toHex(c.wire) })),
});

// ── prioritize.json ─────────────────────────────────────────────────────────
const fire = ev('residentA', 'HAZARD', T0 - 50_000, { category: 'fire', pos: demoPos });
const flood = ev('residentB', 'HAZARD', T0 - 40_000, { category: 'flood', pos: demoPos });
const injured = ev('residentB', 'SURVEY', T0 - 39_000, { ref: ref(flood), injured: true });
const calm = ev('residentA', 'SURVEY', T0 - 30_000, { ref: ref(fire), people: 2 });
const sosOld = ev('residentA', 'SOS', T0 - 20_000, { noLocation: true });
const sosNew = ev('residentB', 'SOS', T0 - 5_000, { pos: demoPos });
const ack = ev('node', 'NODE_ACK', T0 - 10_000, { ids: [id8(fire)] });
const assign = ev('node', 'ASSIGN', T0 - 1_000, { ref: ref(sosOld), team: new Uint8Array(8).fill(7) });
const close = ev('residentA', 'CLOSE', T0 - 2_000, { ref: ref(fire), reason: 'mistake' });
const stock = ev('residentB', 'STOCK_DELTA', T0 - 3_000, { ref: new Uint8Array(32).fill(1), resource: 'water', delta: -5 });
const locSos = ev('residentB', 'LOCATION_UPDATE', T0 - 1_500, { ref: ref(sosNew), pos: demoPos });
const locFire = ev('residentA', 'LOCATION_UPDATE', T0 - 1_400, { ref: ref(fire), pos: demoPos });
const confirm = ev('residentB', 'CONFIRM', T0 - 60_000, { ref: ref(fire) });
const unknown = ev('residentA', 'UNKNOWN_23', T0 - 70_000, { x: 1 });
const prioInput = [unknown, stock, locFire, close, calm, confirm, assign, fire, sosNew, flood, locSos, ack, injured, sosOld];
const prioOut = prioritize(prioInput);
write('prioritize.json', {
  description:
    'Lista zdarzeń (Wire hex, kolejność napływu) → oczekiwana kolejność wysyłki (id). ' +
    'Klasy: 0 SOS, SURVEY.injured, NODE_ACK, ASSIGN; 1 HAZARD z rannymi, CLOSE; 2 STOCK_DELTA, POINT_STATUS, SURVEY; ' +
    '3 HAZARD, LOCATION_UPDATE (dziedziczy klasę ref); 4 reszta. W klasie: ts, potem id.',
  events: prioInput.map((e) => ({ type: e.type, wire: hexOf(e) })),
  expected: prioOut.map((e) => ({ type: e.type, id: e.id })),
});

// ── ack.json ────────────────────────────────────────────────────────────────
const trusted = [pk('node')];
const own = ev('residentA', 'HAZARD', T0 - 100_000, { category: 'accident', pos: demoPos });
const foreignSos = ev('residentB', 'SOS', T0 - 90_000, { pos: demoPos, battery: 30 });
const other = ev('residentB', 'HAZARD', T0 - 80_000, { category: 'gas', pos: demoPos });
const bagStart = [
  { wire: own, via: 'self' as const, hops: 0 },
  { wire: foreignSos, via: 'mesh' as const, hops: 1 },
  { wire: other, via: 'mesh' as const, hops: 2 },
];
const ackTrusted = ev('node', 'NODE_ACK', T0, { ids: [id8(own), id8(foreignSos)] });
const ackRogue = ev('rogue', 'NODE_ACK', T0, { ids: [id8(own), id8(foreignSos)] });
const assignTrusted = ev('node', 'ASSIGN', T0, { ref: ref(own), team: new Uint8Array(8).fill(9), also: [id8(foreignSos)] });
const assignRogue = ev('rogue', 'ASSIGN', T0, { ref: ref(own), team: new Uint8Array(8).fill(9) });

async function phoneCase(name: string, steps: { wire: Event; via?: 'mesh' | 'node'; hops?: number }[]) {
  const bag = new MemoryBag();
  const opts = { trustedNodes: new Set(trusted), self: pk('residentA') };
  for (const b of bagStart) await ingest({ raw: b.wire.raw, via: b.via, hops: b.hops, now: T0 - 1000 }, bag, opts);
  const results: string[] = [];
  for (const s of steps) {
    const r = await ingest({ raw: s.wire.raw, via: s.via ?? 'mesh', hops: s.hops ?? 1, now: T0 }, bag, opts);
    results.push(r.status === 'rejected' ? `rejected:${r.reason}` : r.status);
  }
  return {
    name,
    steps: steps.map((s) => ({ wire: hexOf(s.wire), via: s.via ?? 'mesh', hops: s.hops ?? 1 })),
    expect: {
      results,
      bag: [...bag.entries.values()].map((e) => ({ id: e.id, own: e.own, delivered: e.deliveredAt !== undefined })).sort((x, y) => (x.id < y.id ? -1 : 1)),
      tombstones: [...bag.tombstones.keys()].sort(),
      // W-17.4: co telefon oddałby węzłowi (bez NODE_ACK i ASSIGN), w kolejności wysyłki
      forNode: bag.forNode().map((e) => e.id),
    },
  };
}

write('ack.json', {
  description:
    'Potwierdzenia (MODEL_DANYCH.md, pkt 4). `phone`: torba startowa (self = residentA) + kolejne zdarzenia przez Ingest → ' +
    'wyniki, torba po przyjęciu i `forNode` (co telefon oddałby węzłowi: bez zdarzeń zaufanych węzłów, w kolejności prioritize). `node`: kroki /api/sync na węźle z kluczem `node` (sprawdza server/test).',
  trustedNodes: trusted,
  self: pk('residentA'),
  now: T0,
  bagStart: bagStart.map((b) => ({ wire: hexOf(b.wire), via: b.via, hops: b.hops, now: T0 - 1000 })),
  phone: [
    await phoneCase('NODE_ACK od zaufanego węzła: cudze → nagrobek, własne → dostarczone', [{ wire: ackTrusted, via: 'node', hops: 0 }]),
    await phoneCase('NODE_ACK od niezaufanego klucza: odrzucony, torba bez zmian', [{ wire: ackRogue }]),
    await phoneCase('po NODE_ACK to samo SOS od sąsiada: nagrobek, nie wraca do torby', [{ wire: ackTrusted, via: 'node', hops: 0 }, { wire: foreignSos, hops: 3 }]),
    await phoneCase('ASSIGN od zaufanego węzła przyjęty', [{ wire: assignTrusted }]),
    await phoneCase('ASSIGN od niezaufanego klucza odrzucony', [{ wire: assignRogue }]),
  ],
  node: {
    description:
      'Kroki POST /api/sync (events = Wire hex). expect.newAcks = ile nowych NODE_ACK powstało; ' +
      'expect.ackFor = krótkie id, które mają być potwierdzone w odpowiedzi; expect.sameAckAsStep = odpowiedź zawiera ten sam raw NODE_ACK co krok N.',
    events: { sos: hexOf(foreignSos), hazard: hexOf(other) },
    steps: [
      { send: ['sos'], expect: { newAcks: 1, ackFor: [shortIdHex(foreignSos.id)] } },
      { send: ['sos'], expect: { newAcks: 0, ackFor: [shortIdHex(foreignSos.id)], sameAckAsStep: 0 } },
      { send: ['ack:0'], expect: { newAcks: 0, ackFor: [] } },
      { send: ['sos', 'hazard'], expect: { newAcks: 1, ackFor: [shortIdHex(foreignSos.id), shortIdHex(other.id)], sameAckAsStep: 0 } },
    ],
  },
});

// ── deny.json (W-07.2, W-27.2) ──────────────────────────────────────────────
// Wiarygodność (LOGIKA.md, pkt 4): +1 za autora zgłoszenia, −1 za każde unikalne DENY.
// Wektor dla incidents() z core/src/state (A3). Pozycje świeże (fixTs = ts), ≤ 50 m od siebie.
const at = (dLatMicro: number, ts: number) => ({ lat: 52_218_500 + dLatMicro, lon: 20_990_010, acc: 10, fixTs: ts });
const hz = (key: string, ts: number, dLat = 0) => ev(key, 'HAZARD', ts, { category: 'accident', pos: at(dLat, ts) });
const deny = (key: string, target: Event, ts: number) => ev(key, 'DENY', ts, { ref: ref(target) });
type DenyCase = { name: string; events: Event[]; expect: { reports: number; score: number; label: string } | null; open?: string };
const d1 = hz('residentA', T0);
const d2 = hz('residentB', T0 + 60_000, 450); // ~50 m na północ
const denyCases: DenyCase[] = [
  { name: '1 zgłoszenie + 1 DENY od innego autora → fałszywy alarm', events: [d1, deny('residentB', d1, T0 + 120_000)], expect: { reports: 1, score: 0, label: 'false_alarm' } },
  { name: '2 zgłoszenia (2 autorów) bez DENY → zweryfikowane', events: [d1, d2], expect: { reports: 2, score: 2, label: 'verified' } },
  { name: '2 zgłoszenia + 1 DENY od trzeciego autora → niepewne', events: [d1, d2, deny('residentC', d2, T0 + 120_000)], expect: { reports: 2, score: 1, label: 'uncertain' } },
  { name: 'dwa DENY od tego samego autora liczą się raz', events: [d1, deny('residentB', d1, T0 + 120_000), deny('residentB', d1, T0 + 180_000)], expect: { reports: 1, score: 0, label: 'false_alarm' } },
  { name: 'DENY do drugiego zgłoszenia incydentu liczy się dla incydentu', events: [d1, d2, deny('residentC', d1, T0 + 120_000), deny('residentD', d2, T0 + 130_000)], expect: { reports: 2, score: 0, label: 'false_alarm' } },
  {
    name: 'DENY od autora zgłoszenia', events: [d1, deny('residentA', d1, T0 + 120_000)], expect: null,
    open: 'Otwarte (W-07.2): czy DENY od autora zgłoszenia się liczy. Do zamknięcia własnego zgłoszenia służy CLOSE. Test pomija przypadek, dopóki właściciel LOGIKA.md nie zdecyduje.',
  },
];
write('deny.json', {
  description:
    'Wiarygodność incydentu z DENY (LOGIKA.md, pkt 4): +1 za każdego unikalnego autora zgłoszenia, −1 za każde unikalne DENY ' +
    '(po autorze DENY, w obrębie incydentu). Etykieta: ≥ 2 verified, 0 < x < 2 uncertain, ≤ 0 false_alarm. ' +
    'Wszystkie zgłoszenia w przypadku tworzą jeden incydent (accident, ≤ 50 m, ≤ 30 min). expect: null = przypadek otwarty.',
  cases: denyCases.map((c) => ({
    name: c.name,
    events: c.events.map((e) => ({ type: e.type, author: e.author, wire: hexOf(e) })),
    expect: c.expect,
    ...(c.open ? { open: c.open } : {}),
  })),
});

// ── snapshot.json (W-J1.6, koperta migawki) ────────────────────────────────
const nodeKp = keyPairFromSecret(sk('node'));
const rogueKp = keyPairFromSecret(sk('rogue'));
const snapContent = {
  view: 'resident' as const,
  points: [{ id: 'ab'.repeat(32), name: 'Punkt wody', kind: 'water', status: 'open', stock: { water: 85, food: 0, fuel: 0, meds: 0 } }],
  incidents: [{ id: d1.id, category: 'accident', reports: 2, label: 'verified', reportIds: [shortIdHex(d1.id), shortIdHex(d2.id)] }],
  acked: [id8(d1), id8(d2)],
};
const snapOk = signSnapshot(snapContent, nodeKp, T0);
const snapRogue = signSnapshot(snapContent, rogueKp, T0);
const snapFlip = snapOk.slice();
snapFlip[snapFlip.length - 67]! ^= 0x01; // ostatni bajt treści
write('snapshot.json', {
  description:
    'Podpisana migawka: [body, sig], sig = Ed25519(SHA-256(body)) kluczem węzła. Zaufane węzły: trustedNodes. ' +
    'Oczekiwany wynik weryfikacji przy zegarze `now` i najnowszej znanej migawce `currentGen` (opcjonalnie). Treść points/incidents jest przykładowa.',
  trustedNodes: [pk('node')],
  now: T0,
  content: dataToVectorJson(snapContent),
  gen: T0,
  signed: toHex(snapOk),
  id: toHex(sha256(splitWire(snapOk).body)),
  cases: [
    { name: 'poprawna migawka zaufanego węzła', raw: toHex(snapOk), expect: 'ok' },
    { name: 'migawka od klucza spoza listy', raw: toHex(snapRogue), expect: 'untrusted_node' },
    { name: 'zmieniony bajt treści', raw: toHex(snapFlip), expect: 'bad_signature' },
    { name: 'starsza albo ta sama co znana', raw: toHex(snapOk), currentGen: T0, expect: 'stale' },
    { name: 'nowsza od znanej', raw: toHex(snapOk), currentGen: T0 - 1, expect: 'ok' },
    { name: 'gen 10 min w przyszłości', raw: toHex(signSnapshot(snapContent, nodeKp, T0 + 600_000)), expect: 'future_gen' },
    { name: 'ucięta', raw: toHex(snapOk.slice(0, 30)), expect: 'malformed' },
  ],
});
