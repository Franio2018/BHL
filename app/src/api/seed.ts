// Dane startowe wbudowane w aplikację (seed/seed-events.json z `npm run seed`): punkty i ekipy.
// Sprawdzamy podpis każdego zdarzenia; nie trafiają do torby (W-31.1).
import { decodeWire, fromBase64, verify, type Event } from '@iskra/core';
import seedFile from '../../../seed/seed-events.json';

const file = seedFile as { author: string; events: { raw: string }[] };

/** Klucz „seed”: tylko od niego przyjmujemy `POINT` i `TEAM`. */
export const seedAuthors: ReadonlySet<string> = new Set([file.author.toLowerCase()]);

export const seedEvents: Event[] = file.events
  .map((e) => fromBase64(e.raw))
  .filter((raw) => verify(raw, Date.now(), { strict: true }).ok)
  .map((raw) => decodeWire(raw))
  .filter((e) => seedAuthors.has(e.author));
