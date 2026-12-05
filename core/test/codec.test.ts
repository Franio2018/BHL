import { describe, expect, it } from 'vitest';
import codec from '../../testvectors/codec.json' with { type: 'json' };
import {
  createEvent, decodeWire, splitWire, idOf, toHex, fromHex, sha256, verify, verifySignature, generateKeyPair,
  publicKeyOf, dataFromVectorJson, MAX_WIRE_LORA, encodeBody, sosData, hazardData, toPos, validateData,
  findNonInteger, type EventType,
} from '../src/index.ts';
import keys from '../../testvectors/keys.json' with { type: 'json' };

const sk = (k: string) => fromHex((keys.keys as Record<string, string>)[k]!);

describe('codec.json: format na łączu (W-06.4, N-01)', () => {
  for (const c of codec.cases) {
    it(c.name, () => {
      const e = createEvent({ secretKey: sk(c.key), type: c.type as EventType, ts: c.ts, data: dataFromVectorJson(c.data) });
      expect(toHex(e.raw)).toBe(c.wire);
      expect(e.id).toBe(c.id);
      expect(e.sig).toBe(c.sig);
      expect(e.author).toBe(c.author);
      expect(e.t).toBe(c.t);
      // id = SHA-256 bajtów body dokładnie takich, jakie przyszły
      const { body } = splitWire(fromHex(c.wire));
      expect(toHex(body)).toBe(c.body);
      expect(toHex(sha256(body))).toBe(c.id);
      expect(toHex(idOf(body))).toBe(c.id);
      // podpis Ed25519 nad id
      expect(verifySignature(fromHex(c.sig), fromHex(c.id), fromHex(c.author))).toBe(true);
      // dekodowanie bez ponownego kodowania: raw to te same bajty
      const d = decodeWire(fromHex(c.wire));
      expect(toHex(d.raw)).toBe(c.wire);
      expect(d.type).toBe(c.type);
      if (c.lora) expect(c.wireLen).toBeLessThanOrEqual(MAX_WIRE_LORA);
    });
  }

  it('typ zdarzenia na łączu jest liczbą (W-K4)', () => {
    for (const c of codec.cases) expect(typeof c.t).toBe('number');
  });

  it('każda kategoria HAZARD z pełną pozycją ma Wire ≤ 220 B (W-06.4)', () => {
    const hz = codec.cases.filter((c) => c.type === 'HAZARD');
    expect(hz).toHaveLength(6);
    for (const c of hz) expect(c.wireLen).toBeLessThanOrEqual(220);
  });
});

describe('format zdarzenia', () => {
  it('klucz z generateKeyPair podpisuje i weryfikuje (W-02.1)', () => {
    const kp = generateKeyPair();
    expect(kp.secretKey).toHaveLength(32);
    expect(toHex(publicKeyOf(kp.secretKey))).toBe(toHex(kp.publicKey));
    const e = createEvent({ secretKey: kp.secretKey, type: 'SOS', ts: Date.now(), data: sosData() });
    expect(e.author).toBe(toHex(kp.publicKey));
    expect(verify(e.raw, Date.now()).ok).toBe(true);
  });

  it('SOS bez fixu GPS ma noLocation (W-05.4)', () => {
    expect(sosData({ battery: 40 })).toEqual({ noLocation: true, battery: 40 });
    const pos = toPos(52.2185, 20.99001, 19.2, 1765003600000);
    expect(pos).toEqual({ lat: 52218500, lon: 20990010, acc: 20, fixTs: 1765003600000 });
    expect(sosData({ pos })).toEqual({ pos });
    expect(hazardData({ category: 'fire' })).toEqual({ category: 'fire', noLocation: true });
  });

  it('SOS z pełną pozycją, baterią i ch: Wire ≤ 220 B (W-05.5)', () => {
    const e = createEvent({
      secretKey: sk('residentA'), type: 'SOS', ts: Number.MAX_SAFE_INTEGER,
      data: sosData({ pos: { lat: -89_999_999, lon: -179_999_999, acc: 99_999, fixTs: Number.MAX_SAFE_INTEGER }, battery: 100, ch: 'beacon' }),
    });
    expect(e.raw.length).toBeLessThanOrEqual(220);
  });

  it('liczba niecałkowita w treści jest odrzucana przy tworzeniu (W-K4)', () => {
    expect(findNonInteger({ pos: { lat: 52.1 } })).toBe('d.pos.lat');
    expect(() => encodeBody({ type: 'SOS', author: new Uint8Array(32), ts: 1, data: { battery: 0.5 } })).toThrow(/niecałkowita/);
    expect(validateData('SOS', { battery: 1.5 })).toMatch(/niecałkowita/);
  });

  it('schemat d: poprawne i błędne dane', () => {
    expect(validateData('HAZARD', { category: 'fire', noLocation: true })).toBeNull();
    expect(validateData('HAZARD', { category: 'fire', pos: { lat: 1, lon: 1, acc: 1, fixTs: 1 }, noLocation: true })).toMatch(/naraz/);
    expect(validateData('HAZARD', {})).toMatch(/category/);
    expect(validateData('ASSIGN', { ref: new Uint8Array(32), team: new Uint8Array(8), also: [new Uint8Array(8), new Uint8Array(8), new Uint8Array(8)] })).toMatch(/also/);
    expect(validateData('NODE_ACK', { ids: [] })).toMatch(/ids/);
    expect(validateData('UNKNOWN_23', { x: 1 })).toBeNull();
  });

  it('nieznany typ dekoduje się jako UNKNOWN_<kod>', () => {
    const e = createEvent({ secretKey: sk('residentA'), type: 'UNKNOWN_23', ts: 1, data: { x: 1 } });
    expect(decodeWire(e.raw).type).toBe('UNKNOWN_23');
    expect(decodeWire(e.raw).t).toBe(23);
  });
});
