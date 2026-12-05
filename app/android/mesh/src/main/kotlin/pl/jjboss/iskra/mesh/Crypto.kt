// Ed25519 i SHA-256 (odpowiednik core/src/crypto.ts). Ed25519 z BouncyCastle (W-02.2), SHA-256 z JDK.
// Podpisujemy 32 bajty `id` = SHA-256(body) (MODEL_DANYCH.md, pkt 1).
package pl.jjboss.iskra.mesh

import java.security.MessageDigest
import java.security.SecureRandom
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer

class KeyPair(val secretKey: ByteArray, val publicKey: ByteArray) {
    val publicKeyHex: String get() = publicKey.toHex()
}

object Crypto {
    fun sha256(data: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(data)

    fun generateKeyPair(random: SecureRandom = SecureRandom()): KeyPair {
        val priv = Ed25519PrivateKeyParameters(random)
        return KeyPair(priv.encoded, priv.generatePublicKey().encoded)
    }

    /** Klucz publiczny z 32-bajtowego klucza prywatnego (seed Ed25519). */
    fun publicKeyOf(secretKey: ByteArray): ByteArray {
        require(secretKey.size == 32) { "klucz prywatny musi mieć 32 B" }
        return Ed25519PrivateKeyParameters(secretKey, 0).generatePublicKey().encoded
    }

    fun keyPairFromSecret(secretKey: ByteArray): KeyPair = KeyPair(secretKey.copyOf(), publicKeyOf(secretKey))

    fun sign(secretKey: ByteArray, msg: ByteArray): ByteArray {
        val s = Ed25519Signer()
        s.init(true, Ed25519PrivateKeyParameters(secretKey, 0))
        s.update(msg, 0, msg.size)
        return s.generateSignature()
    }

    fun verify(sig: ByteArray, msg: ByteArray, publicKey: ByteArray): Boolean {
        if (sig.size != 64 || publicKey.size != 32) return false
        return try {
            val v = Ed25519Signer()
            v.init(false, Ed25519PublicKeyParameters(publicKey, 0))
            v.update(msg, 0, msg.size)
            v.verifySignature(sig)
        } catch (e: IllegalArgumentException) {
            false
        }
    }
}
