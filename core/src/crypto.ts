// Ed25519 i SHA-256. @noble/ed25519 3.x: ed.hashes.sha512 = sha512 (nie ed.etc.sha512Sync z v2).
import * as ed from '@noble/ed25519';
import { sha256 as nobleSha256, sha512 } from '@noble/hashes/sha2.js';

ed.hashes.sha512 = sha512;

export type KeyPair = { secretKey: Uint8Array; publicKey: Uint8Array };

/** Nowa para kluczy (W-02.1). Trwałość klucza na telefonie zapewnia aplikacja. */
export function generateKeyPair(): KeyPair {
  const { secretKey, publicKey } = ed.keygen();
  return { secretKey, publicKey };
}

/** Klucz publiczny z 32-bajtowego klucza prywatnego (np. wczytanego z pamięci). */
export function publicKeyOf(secretKey: Uint8Array): Uint8Array {
  return ed.getPublicKey(secretKey);
}

export function keyPairFromSecret(secretKey: Uint8Array): KeyPair {
  return { secretKey, publicKey: publicKeyOf(secretKey) };
}

export function sha256(data: Uint8Array): Uint8Array {
  return nobleSha256(data);
}

export function sign(secretKey: Uint8Array, msg: Uint8Array): Uint8Array {
  return ed.sign(msg, secretKey);
}

export function verifySignature(sig: Uint8Array, msg: Uint8Array, publicKey: Uint8Array): boolean {
  try {
    return ed.verify(sig, msg, publicKey);
  } catch {
    return false;
  }
}
