import { describe, expect, it } from 'vitest';
import { createEvent, decodeWire, fromHex, generateKeyPair, hazardData, shortIdHex, toHex, type KeyPair, type Pos } from '@iskra/core';
import { IskraNode } from '../../server/src/node.ts';
import { addItems, logRows, placesText, teamBoard, teamGroups, channelText, gatewayStatus, closeRefs, positionText, emptyLog, forecastText, generatorText, peopleText, pointList, simSeries, type SimResult, teams, urgentList, type NodeEventJson } from '../src/model.ts';

const T0 = 1_800_000_000_000;
const pos = (m: number, ts: number): Pos => ({ lat: 52_218_500 + Math.round(m / 0.11132), lon: 20_990_010, acc: 10, fixTs: ts });

async function setup() {
  let now = T0;
  const nodeKey = generateKeyPair();
  const seedKey = generateKeyPair();
  const team = createEvent({ secretKey: seedKey.secretKey, publicKey: seedKey.publicKey, type: 'TEAM', ts: T0 - 3_600_000, data: { name: 'OSP Ekipa 1' } });
  const node = await IskraNode.create({ dbPath: ':memory:', key: nodeKey, seed: [team.raw], clock: () => now, limits: false });
  const trusted = new Set([toHex(nodeKey.publicKey)]);
  const ev = (k: KeyPair, type: 'SOS' | 'HAZARD' | 'SURVEY', data: Record<string, unknown>) =>
    createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts: now, data });
  const view = () => urgentList(addItems(emptyLog(), node.eventsJson() as unknown as NodeEventJson[], true), trusted);
  return { node, team, ev, view, tick: (ms: number) => (now += ms) };
}

describe('panel „pilne” (W-37.2, W-37.3)', () => {
  it('incydent, który przyszedł przez B: medyczny, 2 zgłoszenia, zweryfikowany, mesh 1 przeskok', async () => {
    const s = await setup();
    const [A, B] = [generateKeyPair(), generateKeyPair()];
    const ha = s.ev(A, 'HAZARD', hazardData({ category: 'accident', pos: pos(0, T0) }));
    s.tick(60_000);
    const hb = s.ev(B, 'HAZARD', hazardData({ category: 'accident', pos: pos(50, T0 + 60_000) }));
    const inj = s.ev(A, 'SURVEY', { ref: fromHex(ha.id), injured: true });
    // B oddaje węzłowi swoje i niesione od A (1 przeskok)
    await s.node.sync([{ raw: hb.raw }, { raw: ha.raw, hops: 1 }, { raw: inj.raw, hops: 1 }]);
    const [it] = s.view();
    expect(it!.details).toEqual(['🩹 medyczny', '2 zgłoszenia', 'zweryfikowany (2 niezależne zgłoszenia)', 'przyszło przez mesh, 1 przeskok']);
    expect(it!.cls).toBe(1);
    expect(it!.also).toEqual([shortIdHex(hb.id)]); // ASSIGN dotrze też do autora B (W-15.2)
  });

  it('SOS na górze; z przydziałem schodzi pod pozycje bez przydziału w tej samej klasie', async () => {
    const s = await setup();
    const [A, B, C] = [generateKeyPair(), generateKeyPair(), generateKeyPair()];
    const fire = s.ev(C, 'HAZARD', hazardData({ category: 'fire', pos: pos(900, T0) }));
    s.tick(1000);
    const sos1 = s.ev(A, 'SOS', { noLocation: true });
    s.tick(1000);
    const sos2 = s.ev(B, 'SOS', { pos: pos(10, T0) });
    await s.node.sync([{ raw: fire.raw }, { raw: sos1.raw }, { raw: sos2.raw }]);
    expect(s.view().map((x) => x.id)).toEqual([sos1.id, sos2.id, fire.id]);

    await s.node.assign({ ref: sos1.id, team: s.team.id });
    const v = s.view();
    expect(v.map((x) => x.id)).toEqual([sos2.id, sos1.id, fire.id]);
    expect(v[1]!.assigned!.teamName).toBe('OSP Ekipa 1'); // „🚑 OSP Ekipa 1 · gg:mm” (W-38.3)
  });

  it('SOS z ankietą: co się stało, ranni, ile osób (W-49.1)', async () => {
    const s = await setup();
    const A = generateKeyPair();
    const sos = s.ev(A, 'SOS', { noLocation: true });
    const sv = [{ what: 'trapped' }, { people: 3 }, { injured: true }].map((a) => s.ev(A, 'SURVEY', { ref: fromHex(sos.id), ...a }));
    await s.node.sync([sos, ...sv].map((e) => ({ raw: e.raw })));
    const [it] = s.view();
    expect(it!.details.slice(0, 4)).toEqual(['🧱 uwięzieni', '🩹 ranni', 'osób: 3–5', 'brak pozycji']);
    expect([1, 2, 3, 6].map(peopleText)).toEqual(['osób: 1', 'osób: 2', 'osób: 3–5', 'osób: 6 lub więcej']);
  });

  it('SOS: bateria, wiek fixu i promień jak okrąg na mapie; po 15 min „ostatnio widziany” (W-37.4)', async () => {
    const s = await setup();
    const A = generateKeyPair();
    const sos = s.ev(A, 'SOS', { pos: pos(0, T0 - 3 * 60_000), battery: 41 });
    await s.node.sync([{ raw: sos.raw }]);
    const log = addItems(emptyLog(), s.node.eventsJson() as unknown as NodeEventJson[], true);
    const trusted = new Set([s.node.publicKey]);
    // acc 10 m + 180 s × 1,4 m/s = 262 m
    expect(urgentList(log, trusted, T0)[0]!.details).toContain('pozycja 3 min temu, ±262 m');
    expect(urgentList(log, trusted, T0)[0]!.details).toContain('bateria 41%');
    expect(positionText(pos(0, T0), T0 + 40 * 60_000)).toBe('📍 ostatnio widziany 40 min temu, ±3,4 km');
  });

  it('„Zamknij”: CLOSE od węzła do każdego zgłoszenia, incydent i SOS znikają z pilnych (W-37.6)', async () => {
    const s = await setup();
    const [A, B, C] = [generateKeyPair(), generateKeyPair(), generateKeyPair()];
    const ha = s.ev(A, 'HAZARD', hazardData({ category: 'fire', pos: pos(0, T0) }));
    s.tick(60_000);
    const hb = s.ev(B, 'HAZARD', hazardData({ category: 'fire', pos: pos(40, T0 + 60_000) }));
    const sos = s.ev(C, 'SOS', { noLocation: true });
    await s.node.sync([ha, hb, sos].map((e) => ({ raw: e.raw })));
    const [first, second] = s.view();
    expect(first!.kind).toBe('sos');
    const inc = second!;
    expect(closeRefs(inc)).toEqual([ha.id, shortIdHex(hb.id)]);
    expect(closeRefs(first!)).toEqual([sos.id]);

    for (const ref of closeRefs(inc)) await s.node.close({ ref });
    expect(s.view().map((x) => x.id)).toEqual([sos.id]);
    await s.node.close({ ref: sos.id });
    expect(s.view()).toEqual([]);

    // CLOSE podpisane kluczem węzła, resolved, po jednym na zgłoszenie
    const closes = s.node.store.all().map((e) => decodeWire(e.raw)).filter((e) => e.type === 'CLOSE');
    expect(closes).toHaveLength(3);
    expect(closes.every((e) => e.author === s.node.publicKey && e.data.reason === 'resolved')).toBe(true);
    expect(closes.map((e) => toHex(e.data.ref as Uint8Array)).sort()).toEqual([ha.id, hb.id, sos.id].sort());
  });

  it('lista ekip z danych startowych (W-38.1)', async () => {
    const s = await setup();
    expect(teams(addItems(emptyLog(), s.node.eventsJson() as unknown as NodeEventJson[], true))).toEqual([{ id8: shortIdHex(s.team.id), name: 'OSP Ekipa 1' }]);
  });
});

describe('teksty kanału', () => {
  it.each([
    [['node'], 0, 'bezpośrednio z telefonu'],
    [['mesh', 'node'], 3, 'przyszło przez mesh, 3 przeskoki'],
    [['lora'], 0, 'przyszło przez LoRa'],
  ])('%j %i → %s', (via, hops, text) => expect(channelText(via, hops)).toBe(text));
});

describe('dziennik z /ws', () => {
  it('ten sam id dwa razy jest raz; full zastępuje', async () => {
    const s = await setup();
    const items = s.node.eventsJson() as unknown as NodeEventJson[];
    const log = addItems(addItems(emptyLog(), items), items);
    expect(log.events).toHaveLength(items.length);
    expect(addItems(log, [], true).events).toHaveLength(0);
  });
});

describe('licznik przetrwania (W-33.1)', () => {
  it('punkty od najkrócej starczających, tekst licznika i agregatu', () => {
    const seed = generateKeyPair();
    const pt = (name: string, people: number, generator: boolean, stock: Record<string, number>) =>
      createEvent({ secretKey: seed.secretKey, publicKey: seed.publicKey, type: 'POINT', ts: T0, data: {
        name, kind: 'shelter', pos: pos(0, T0), capacity: 0, generator, people, stock: { water: 0, food: 0, fuel: 0, meds: 0, ...stock },
      } });
    const water = pt('Punkt wody', 0, false, { water: 100 });
    const shelter = pt('Schronienie', 64, false, { water: 600, food: 200 });
    const hospital = pt('Szpital polowy', 40, true, { water: 400, food: 80, fuel: 20 });
    const log = { events: [water, shelter, hospital], meta: new Map() };
    const list = pointList(log, new Set([toHex(seed.publicKey)]));
    expect(list.map((p) => p.name)).toEqual(['Szpital polowy', 'Schronienie', 'Punkt wody']);
    expect(forecastText(list[0]!)).toBe('⏳ 10 h · kończy się paliwo');
    expect(generatorText(list[0]!)).toBe('⚡ prąd z agregatu: 10 h');
    expect(forecastText(list[1]!)).toBe('⏳ 3 d 3 h · kończy się woda');
    expect(forecastText(list[2]!)).toBeUndefined();
  });
});
describe('wykres symulatora (W-37.8)', () => {
  it('serie z wyników A1: rosnąco po liczbie telefonów, krzywe przycięte, bez duplikatów, 100% na końcu', async () => {
    const { results } = (await import('../../tools/sim/out/wyniki.json')).default as { results: SimResult[] };
    const s = simSeries(results, 70);
    expect(s.map((x) => x.phones)).toEqual([...s.map((x) => x.phones)].sort((a, b) => a - b));
    for (const x of s) {
      expect(x.curve.at(-1)!.t).toBeLessThanOrEqual(70);
      expect(x.duplicatesInBags).toBe(false);
      expect(x.allReachedSec.median).toBeLessThanOrEqual(70); // wszyscy mają zgłoszenie w przyciętym oknie
      expect(x.curve.find((p) => p.t === x.allReachedSec.median)!.median).toBe(100);
    }
  });
});
describe('pasek kanałów (INTERFEJS.md, pkt 9)', () => {
  it('pokazuje tylko kanały, które coś przyniosły, z wiekiem ostatniego pakietu', () => {
    const log = emptyLog();
    log.meta.set('a', { via: 'lora', hops: 0, receivedAt: T0 - 5 * 60_000 });
    log.meta.set('b', { via: 'lora', hops: 0, receivedAt: T0 - 2 * 60_000 });
    log.meta.set('c', { via: 'node', hops: 0, receivedAt: T0 });
    log.meta.set('d', { via: 'mesh', hops: 2, receivedAt: T0 });
    expect(gatewayStatus(log, T0)).toEqual(['bramka LoRa: ostatni pakiet 2 min temu']);
    log.meta.set('e', { via: 'sms', hops: 0, receivedAt: T0 - 10_000 });
    expect(gatewayStatus(log, T0)).toEqual(['bramka LoRa: ostatni pakiet 2 min temu', 'bramka SMS: ostatni pakiet przed chwilą']);
  });
});

describe('ekipy i ich dyspozycyjność', () => {
  it('ekipa z przydziałem do otwartego zgłoszenia jest zajęta; zamknięcie ją zwalnia', async () => {
    const s = await setup();
    const A = generateKeyPair();
    const sos = s.ev(A, 'SOS', { pos: pos(0, T0) });
    await s.node.sync([{ raw: sos.raw }]);
    const team8 = shortIdHex(s.team.id);
    const list = [{ id8: team8, name: 'OSP Ekipa 1' }];
    expect(teamBoard(list, s.view())[0]!.tasks).toEqual([]);
    s.tick(60_000);
    await s.node.assign({ ref: sos.id, team: team8 });
    const [busy] = teamBoard(list, s.view());
    expect(busy!.tasks.map((t) => t.title)).toEqual(['🆘 SOS']);
    s.tick(60_000);
    await s.node.close({ ref: sos.id });
    expect(teamBoard(list, s.view())[0]!.tasks).toEqual([]);
  });

  it('wolne ekipy przed zajętymi', () => {
    const it = (id: string, team: string, at: number) => ({ id, title: 'x', assigned: { team, teamName: team, at } }) as never;
    const rows = teamBoard(
      [
        { id8: 'a', name: 'A' },
        { id8: 'b', name: 'B' },
      ],
      [it('1', 'a', T0)],
    );
    expect(rows.map((r) => r.name)).toEqual(['B', 'A']);
  });
});

describe('punkty: miejsca (zasoby ludzkie)', () => {
  it('wolne miejsca, brak miejsc i przepełnienie', () => {
    expect(placesText({ capacity: 120, people: 64 })).toBe('56 wolnych miejsc');
    expect(placesText({ capacity: 60, people: 58 })).toBe('2 wolne miejsca');
    expect(placesText({ capacity: 60, people: 60 })).toBe('brak wolnych miejsc');
    expect(placesText({ capacity: 60, people: 64 })).toBe('brak miejsc (4 ponad pojemność)');
    expect(placesText({ capacity: 0, people: 0 })).toBeUndefined();
  });
});

describe('podgląd dziennika', () => {
  it('najnowsze najpierw, z opisem, kanałem i zdarzeniami węzła', async () => {
    const s = await setup();
    const A = generateKeyPair();
    const h = s.ev(A, 'HAZARD', hazardData({ category: 'fire', pos: pos(0, T0) }));
    await s.node.sync([{ raw: h.raw, hops: 2 }]);
    s.tick(60_000);
    await s.node.assign({ ref: h.id, team: shortIdHex(s.team.id) });
    const log = addItems(emptyLog(), s.node.eventsJson() as unknown as NodeEventJson[], true);
    const rows = logRows(log, { node: toHex(s.node.key.publicKey) });
    const assign = rows.find((r) => r.type === 'ASSIGN')!;
    expect(assign.summary).toBe('OSP Ekipa 1');
    expect(assign.channel).toBe('utworzone przez węzeł');
    const haz = rows.find((r) => r.type === 'HAZARD')!;
    expect(haz.summary).toBe('Pożar');
    expect(haz.channel).toBe('przyszło przez mesh, 2 przeskoki');
    expect(rows.indexOf(assign)).toBeLessThan(rows.indexOf(haz));
    expect(logRows(log, {}, 1)).toHaveLength(1);
  });
});

describe('ekipy zwinięte w służby', () => {
  it('OSP i PSP pod „Straż pożarna” z podgrupami, medyczne bez podgrup, nieznane w „Inne”', () => {
    const row = (name: string, busy = false) => ({ id8: name, name, tasks: busy ? [{ id: 'x', title: 'x', at: T0 }] : [] });
    const groups = teamGroups([
      row('PSP JRG 2'),
      row('OSP Ekipa 1', true),
      row('OSP Ekipa 2'),
      row('Ratownictwo medyczne R1'),
      row('Harcerze'),
    ]);
    expect(groups.map((g) => [g.label, g.free, g.total])).toEqual([
      ['Straż pożarna', 2, 3],
      ['Ratownictwo medyczne', 1, 1],
      ['Inne', 1, 1],
    ]);
    const fire = groups[0]!;
    expect(fire.subgroups.map((s) => [s.label, s.rows.map((r) => r.name), s.free])).toEqual([
      ['OSP', ['OSP Ekipa 1', 'OSP Ekipa 2'], 1],
      ['PSP', ['PSP JRG 2'], 1],
    ]);
    expect(groups[1]!.subgroups).toHaveLength(1);
    expect(groups[1]!.subgroups[0]!.label).toBeUndefined();
  });
});
