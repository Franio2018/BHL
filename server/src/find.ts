// npm run find-node: kto w tej sieci ogłasza się jako węzeł ISKRY (diagnostyka mDNS przed demo).
import { findNodes } from './mdns.ts';

const nodes = await findNodes(Number(process.env.ISKRA_FIND_MS ?? 4000), process.env.ISKRA_MDNS_IFACE);
if (!nodes.length) console.log('nie znaleziono węzła _iskra._tcp (zapora: UDP 5353, profil sieci; Docker/ZeroTier)');
for (const n of nodes) console.log(`${n.name}  ${n.addresses.join(', ')}:${n.port}  klucz ${n.node ?? '?'}`);
process.exit(0);
