// npm run keygen [-- --add]: klucz węzła w server/data/node.key (poza repo).
// --add dopisuje klucz publiczny do seed/nodes.json (lista zaufanych węzłów wkompilowana w aplikację).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { loadOrCreateNodeKey } from './key.ts';
import { toHex } from '@iskra/core';

const dataDir = new URL('../data/', import.meta.url);
const nodesUrl = new URL('../../seed/nodes.json', import.meta.url);
const { publicKey, created } = loadOrCreateNodeKey(dataDir);
const pub = toHex(publicKey);
console.log(`${created ? 'nowy' : 'istniejący'} klucz węzła: ${pub}`);
if (process.argv.includes('--add')) {
  const nodes = existsSync(nodesUrl) ? JSON.parse(readFileSync(nodesUrl, 'utf8')) : { nodes: [] };
  if (!nodes.nodes.some((n: { publicKey: string }) => n.publicKey === pub)) {
    const nameArg = process.argv[process.argv.indexOf('--add') + 1];
    nodes.nodes.push({ name: nameArg && !nameArg.startsWith('--') ? nameArg : 'Węzeł demo (laptop)', publicKey: pub });
    writeFileSync(nodesUrl, JSON.stringify(nodes, null, 2) + '\n');
    console.log('dopisano do seed/nodes.json');
  } else console.log('już jest w seed/nodes.json');
}
