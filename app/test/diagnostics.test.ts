// Ekran diagnostyczny (W-25.2) i T-FORGE na atrapie.
import { describe, expect, it } from 'vitest';
import { createEvent, generateKeyPair, hazardData, toHex, toPos } from '@iskra/core';
import { FakeMesh, memoryKV } from '../src/api/fake-mesh.ts';
import { forgeries } from '../src/api/forge.ts';
import { diagnostics, linkError, type DiagSection } from '../src/diagnostics.ts';

const T0 = 1_800_000_000_000;
const row = (s: DiagSection[], title: string, label: string) => s.find((x) => x.title === title)!.rows.find((r) => r.label === label)!;

describe('ekran diagnostyczny (W-25.2)', () => {
  it('T-FORGE: „Odrzucone” rośnie o liczbę fałszywek, odebrane nie', async () => {
    const node = generateKeyPair();
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set([toHex(node.publicKey)]), clock: () => T0 });
    const a = generateKeyPair();
    const ok = createEvent({ secretKey: a.secretKey, publicKey: a.publicKey, type: 'HAZARD', ts: T0, data: hazardData({ category: 'flood', pos: toPos(52.2, 21, 10, T0) }) });
    await m.receive(ok.raw, 'mesh', 1);

    const before = diagnostics({ status: await m.status(), bag: await m.bag(), snapshots: 0, now: T0 });
    expect(row(before, 'Liczniki', 'Odrzucone')).toEqual({ label: 'Odrzucone', value: '0' });
    expect(row(before, 'Liczniki', 'Odebrane').value).toBe('1');

    const fakes = forgeries(T0);
    const results = [];
    for (const raw of fakes) results.push(await m.receive(raw, 'mesh', 1));
    expect(results).toEqual(['rejected', 'rejected', 'rejected']);

    const after = diagnostics({ status: await m.status(), bag: await m.bag(), snapshots: 0, now: T0 });
    expect(row(after, 'Liczniki', 'Odrzucone')).toEqual({ label: 'Odrzucone', value: String(fakes.length), warn: true });
    expect(row(after, 'Liczniki', 'Odebrane').value).toBe('1');
    expect(row(after, 'Torba', 'Zdarzenia').value).toBe('1 (moje 0)'); // fałszywki nie weszły do torby
  });

  it('stan łączy, sztab, torba według typu, GPS i zgody', async () => {
    let now = T0;
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set(), clock: () => now });
    m.setPeers(2);
    await m.publish({ type: 'SOS', data: { noLocation: true } });
    await m.publish({ type: 'HAZARD', data: hazardData({ category: 'fire', pos: toPos(52.2, 21, 10, now) }) });
    now += 10_000;
    const d = diagnostics({
      status: { ...(await m.status()), node: { reachable: false, lastAckAt: now - 14 * 60_000 } },
      bag: await m.bag(),
      snapshots: 1,
      permissions: { nearby: 'granted', location: 'denied', sms: 'denied' },
      publicKey: 'ab'.repeat(32),
      now,
    });
    expect(row(d, 'Sieć', 'Telefony obok').value).toBe('2');
    expect(row(d, 'Sieć', 'Sztab').value).toMatch(/^ostatnio \d\d:\d\d \(14 min temu\)$/);
    expect(row(d, 'Łącza', '📡 Telefony obok').value).toBe('działa');
    expect(row(d, 'Łącza', '📻 LoRa').value).toBe('brak');
    expect(row(d, 'Torba', 'Według typu').value).toBe('HAZARD 1 · SOS 1');
    expect(row(d, 'Torba', 'Migawki węzłów').value).toBe('1');
    expect(row(d, 'Telefon', 'GPS')).toMatchObject({ value: 'brak pozycji', warn: true });
    expect(row(d, 'Telefon', 'Lokalizacja')).toMatchObject({ value: '✕ brak', warn: true });
    expect(row(d, 'Telefon', 'SMS').warn).toBeUndefined(); // SMS opcjonalny
    expect(row(d, 'Telefon', 'Mój klucz').value).toBe('abababab…abab');
  });

  it('błąd węzła po polsku zamiast tekstu przeglądarki', () => {
    expect(linkError('Failed to fetch')).toBe('brak połączenia z węzłem');
    expect(linkError('NetworkError when attempting to fetch resource.')).toBe('brak połączenia z węzłem');
    expect(linkError('Load failed')).toBe('brak połączenia z węzłem');
    expect(linkError('brak odpowiedzi węzła')).toBe('brak odpowiedzi węzła');
    expect(linkError(undefined)).toBeUndefined();
  });
});
