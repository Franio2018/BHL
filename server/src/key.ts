import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fromHex, generateKeyPair, keyPairFromSecret, toHex, type KeyPair } from '@iskra/core';

/** Klucz węzła: `<dataDir>/node.key` (hex 32 B). Tworzy nowy, jeśli brak. Nigdy w repo. */
export function loadOrCreateNodeKey(dataDir: URL | string): KeyPair & { created: boolean } {
  const dir = typeof dataDir === 'string' ? dataDir : fileURLToPath(dataDir);
  const file = `${dir.replace(/[\\/]$/, '')}/node.key`;
  if (existsSync(file)) return { ...keyPairFromSecret(fromHex(readFileSync(file, 'utf8').trim())), created: false };
  mkdirSync(dir, { recursive: true });
  const kp = generateKeyPair();
  writeFileSync(file, toHex(kp.secretKey) + '\n', { mode: 0o600 });
  return { ...kp, created: true };
}
