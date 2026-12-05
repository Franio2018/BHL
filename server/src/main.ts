// Węzeł ISKRY: node server/src/main.ts  (npm run dev -w server)
// ISKRA_PORT (5080), ISKRA_DATA (server/data), ISKRA_NO_LIMITS=1 wyłącza limity autora (próby demo),
// ISKRA_MDNS=0 wyłącza ogłaszanie mDNS, ISKRA_MDNS_IFACE=<IP> wybiera kartę sieciową.
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { decode } from 'cborg';
import { decodeWire, toHex, trustedSet, type NodesFile } from '@iskra/core';
import { loadOrCreateNodeKey } from './key.ts';
import { IskraNode, stateSnapshotContent } from './node.ts';
import { createNodeServer } from './http.ts';
import { advertise, type Advertisement } from './mdns.ts';

const root = new URL('../../', import.meta.url);
const port = Number(process.env.ISKRA_PORT ?? 5080);
const dataDir = process.env.ISKRA_DATA ?? fileURLToPath(new URL('server/data/', root));

const key = loadOrCreateNodeKey(dataDir);
const nodes: NodesFile = JSON.parse(readFileSync(new URL('seed/nodes.json', root), 'utf8'));
const trusted = trustedSet(nodes);
const seedFile = new URL('seed/seed-events.cbor', root);
const seed = existsSync(seedFile) ? (decode(new Uint8Array(readFileSync(seedFile))) as Uint8Array[]) : [];

const node = await IskraNode.create({
  dbPath: `${dataDir.replace(/[\\/]$/, '')}/iskra.sqlite`,
  key,
  trustedNodes: trusted,
  seed,
  limits: process.env.ISKRA_NO_LIMITS === '1' ? false : undefined,
  // migawka z punktami i incydentami; bez tego telefon po migawce chowa potwierdzone zdarzenia z mapy
  snapshotContent: stateSnapshotContent({
    trustedNodes: [...trusted, toHex(key.publicKey)],
    seedAuthors: seed.map((raw) => decodeWire(raw).author),
  }),
});

const dashboard = fileURLToPath(new URL('dashboard/dist/', root));
const server = createNodeServer(node, { staticDir: existsSync(dashboard) ? dashboard : undefined });
let mdns: Advertisement | undefined;
server.listen(port, '0.0.0.0', () => {
  if (process.env.ISKRA_MDNS !== '0') {
    mdns = advertise({ port, publicKey: node.publicKey, iface: process.env.ISKRA_MDNS_IFACE, onError: (e) => console.warn(`mDNS: ${e.message}`) });
    console.log(`mDNS: _iskra._tcp na porcie ${port}${process.env.ISKRA_MDNS_IFACE ? ` (karta ${process.env.ISKRA_MDNS_IFACE})` : ''}`);
  }
  console.log(`ISKRA węzeł: ${node.publicKey}${key.created ? ' (nowy klucz)' : ''}`);
  if (!trusted.has(node.publicKey))
    console.warn('UWAGA: klucza węzła nie ma w seed/nodes.json; telefony odrzucą jego NODE_ACK i ASSIGN. Uruchom: npm run keygen -- --add');
  console.log(`dziennik: ${node.store.count()} zdarzeń, dane startowe: ${seed.length}`);
  for (const list of Object.values(networkInterfaces()))
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) console.log(`  http://${a.address}:${port}/api/sync`);
});

const stop = async () => {
  await mdns?.stop();
  server.close();
  node.shutdown();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
