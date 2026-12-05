// Fałszywki do T-FORGE (PLAN.md, pkt 5; W-25.2, W-30.4): zmieniony bajt w cudzym zdarzeniu,
// NODE_ACK i ASSIGN podpisane obcym kluczem. Każda ma być odrzucona i policzona w „Odrzucone”.
import { createEvent, fromHex, generateKeyPair, hazardData, toPos } from '@iskra/core';

export function forgeries(now: number): Uint8Array[] {
  const k = generateKeyPair();
  const sign = (type: 'HAZARD' | 'NODE_ACK' | 'ASSIGN', data: Record<string, unknown>) =>
    createEvent({ secretKey: k.secretKey, publicKey: k.publicKey, type, ts: now, data });

  const real = sign('HAZARD', hazardData({ category: 'fire', pos: toPos(52.2185, 20.99, 10, now) }));
  const tampered = real.raw.slice();
  tampered[Math.floor(tampered.length / 2)]! ^= 0x01; // podpis już się nie zgadza

  const fakeAck = sign('NODE_ACK', { ids: [fromHex(real.id.slice(0, 16))] });
  const fakeAssign = sign('ASSIGN', { ref: fromHex(real.id), team: fromHex(real.id) });
  return [tampered, fakeAck.raw, fakeAssign.raw];
}
