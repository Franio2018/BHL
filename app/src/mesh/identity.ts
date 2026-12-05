// Tożsamość telefonu (W-02.1): klucz Ed25519 powstaje przy pierwszym uruchomieniu, bez rejestracji,
// i jest trwały (IndexedDB w danych aplikacji; odinstalowanie go usuwa). Od MVP: Android Keystore (W-02.2).
import { generateKeyPair, keyPairFromSecret, toHex, type KeyPair } from '@iskra/core';
import type { IskraDb } from './bag.ts';

const KEY = 'identity.secretKey';

export type Identity = KeyPair & { publicKeyHex: string };

export async function loadOrCreateIdentity(db: IskraDb): Promise<Identity> {
  const kp = await db.transaction('rw', db.meta, async () => {
    const row = await db.meta.get(KEY);
    if (row && row.value instanceof Uint8Array && row.value.length === 32) return keyPairFromSecret(row.value);
    const fresh = generateKeyPair();
    await db.meta.put({ key: KEY, value: fresh.secretKey });
    return fresh;
  });
  return { ...kp, publicKeyHex: toHex(kp.publicKey) };
}
