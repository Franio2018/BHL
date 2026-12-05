// Dane startowe wbudowane w aplikację (seed/seed-events.json z `npm run seed`): punkty i ekipy.
// Sprawdzamy podpis każdego zdarzenia; nie trafiają do torby (W-31.1).
import { decodeWire, fromBase64, verify, type Event } from '@iskra/core';
import seedFile from '../../../seed/seed-events.json';

export const seedEvents: Event[] = (seedFile as { events: { raw: string }[] }).events
  .map((e) => fromBase64(e.raw))
  .filter((raw) => verify(raw, Date.now(), { strict: true }).ok)
  .map((raw) => decodeWire(raw));
