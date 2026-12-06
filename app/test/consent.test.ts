// Kreator zgód (W-01.4).
import { describe, expect, it } from 'vitest';
import { FakeMesh, memoryKV } from '../src/api/fake-mesh.ts';
import { CONSENT_STEPS, isSamsung, missingRequired, pendingSteps } from '../src/consent.ts';

/** Przejście kreatora tak jak ekran: każdy krok raz, „Pomiń”/„Dalej bez tej zgody” po odmowie. */
async function runWizard(m: FakeMesh) {
  const queue = pendingSteps(await m.permissions(), new Set());
  for (const s of queue) await m.requestPermissions({ kinds: [s.kind] });
  return { queue, state: await m.permissions() };
}

describe('kreator zgód (W-01.4)', () => {
  it('każda zgoda z PROTOKOL_MESH.md, pkt 10, ma krok ze zdaniem „po co”; SMS opcjonalny', () => {
    expect(CONSENT_STEPS.map((s) => s.kind)).toEqual(['nearby', 'location', 'notifications', 'battery', 'sms']);
    for (const s of CONSENT_STEPS) expect(s.why.length).toBeGreaterThan(10);
    expect(CONSENT_STEPS.filter((s) => s.optional).map((s) => s.kind)).toEqual(['sms']);
    for (const s of CONSENT_STEPS.filter((x) => !x.optional)) expect(s.ifDenied).toBeTruthy();
  });

  it('odmowa SMS nie blokuje: kreator przechodzi do końca, bateria wyłączona z optymalizacji', async () => {
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set() });
    m.denyKinds.add('sms');
    const { queue, state } = await runWizard(m);
    expect(queue).toHaveLength(5);
    expect(state).toMatchObject({ nearby: 'granted', location: 'granted', notifications: 'granted', battery: 'granted', sms: 'denied' });
    expect(missingRequired(state)).toEqual([]);
  });

  it('odmowa wymaganej zgody: kreator idzie dalej, a brak zostaje na liście', async () => {
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set() });
    m.denyKinds.add('location');
    const { state } = await runWizard(m);
    expect(missingRequired(state).map((s) => s.kind)).toEqual(['location']);
  });

  it('zgody już dane pomijamy (ponowne przejście po aktualizacji z DEMO)', async () => {
    const m = new FakeMesh({ kv: memoryKV(), trustedNodes: new Set() });
    await m.requestPermissions(); // DEMO: tylko nearby i location
    expect(pendingSteps(await m.permissions(), new Set()).map((s) => s.kind)).toEqual(['notifications', 'battery', 'sms']);
  });

  it('zgody nieznane wtyczce (stan undefined) pomijamy zamiast pokazywać odmowę (audyt UI, W2)', () => {
    // Tak wygląda stan z wtyczki Nearby na telefonie: tylko nearby i location.
    const phone = { nearby: 'prompt', location: 'prompt' } as const;
    expect(pendingSteps(phone, new Set()).map((s) => s.kind)).toEqual(['nearby', 'location']);
    expect(missingRequired({ nearby: 'granted', location: 'granted' })).toEqual([]);
    expect(missingRequired({ nearby: 'granted', location: 'denied' }).map((s) => s.kind)).toEqual(['location']);
  });

  it('instrukcja dla Samsunga tylko na Samsungu', () => {
    expect(isSamsung('Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36')).toBe(true);
    expect(isSamsung('Mozilla/5.0 (Linux; Android 7.0; SAMSUNG SM-A320FL)')).toBe(true);
    expect(isSamsung('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36')).toBe(false);
  });
});
