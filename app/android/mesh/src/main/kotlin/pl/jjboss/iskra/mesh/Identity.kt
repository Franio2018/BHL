// Tożsamość telefonu (W-02.2): klucz Ed25519 tworzony przy pierwszym uruchomieniu `MeshService`.
// Klucz prywatny nigdy nie leży jawnym tekstem: zapisujemy go zaszyfrowanego AES-GCM. Na telefonie
// klucz AES żyje w Android Keystore (nie da się go wyciągnąć, znika z odinstalowaniem aplikacji);
// warstwa Androida podaje go przez [AesGcmKeyWrapper]. Logika i testy są tu, bez Androida (W-K10).
package pl.jjboss.iskra.mesh

import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Szyfruje i odszyfrowuje klucz prywatny. */
interface KeyWrapper {
    fun wrap(plain: ByteArray): ByteArray
    fun unwrap(blob: ByteArray): ByteArray
}

/** Miejsce na zaszyfrowany klucz (plik w katalogu aplikacji, wiersz w Room). */
interface BlobStore {
    fun read(): ByteArray?
    fun write(blob: ByteArray)
}

/**
 * AES-GCM, blob = [wersja 1][długość IV][IV][szyfrogram+tag]. IV generuje sam `Cipher`
 * (Android Keystore nie pozwala podać własnego IV przy szyfrowaniu).
 */
class AesGcmKeyWrapper(private val key: () -> SecretKey) : KeyWrapper {
    override fun wrap(plain: ByteArray): ByteArray {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, key())
        val iv = c.iv
        val ct = c.doFinal(plain)
        return byteArrayOf(1, iv.size.toByte()) + iv + ct
    }

    override fun unwrap(blob: ByteArray): ByteArray {
        require(blob.size > 2 && blob[0] == 1.toByte()) { "nieznany format zaszyfrowanego klucza" }
        val ivLen = blob[1].toInt() and 0xff
        require(blob.size > 2 + ivLen) { "ucięty zaszyfrowany klucz" }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, blob, 2, ivLen))
        return c.doFinal(blob, 2 + ivLen, blob.size - 2 - ivLen)
    }
}

class Identity private constructor(private val key: KeyPair, val created: Boolean) {
    /** Klucz publiczny (hex 64): `Mesh.identity()`. */
    val publicKeyHex: String get() = key.publicKeyHex
    val publicKey: ByteArray get() = key.publicKey.copyOf()

    fun sign(msg: ByteArray): ByteArray = Crypto.sign(key.secretKey, msg)

    /** Nowe własne zdarzenie, podpisane tym kluczem. */
    fun createEvent(type: String, ts: Long, data: Map<String, Any?>): Event = Codec.createEvent(key, type, ts, data)

    companion object {
        /**
         * Wczytuje klucz albo tworzy nowy. Gdy zaszyfrowanego klucza nie da się odczytać (np. kopia danych
         * przywrócona na innym telefonie, gdzie nie ma klucza z Keystore), powstaje nowa tożsamość: dwa
         * telefony nie mogą mieć tego samego klucza (wspólne limity i podpisy).
         */
        fun loadOrCreate(store: BlobStore, wrapper: KeyWrapper, random: SecureRandom = SecureRandom()): Identity {
            store.read()?.let { blob ->
                val secret = try {
                    wrapper.unwrap(blob)
                } catch (e: Exception) {
                    null
                }
                if (secret != null && secret.size == 32) return Identity(Crypto.keyPairFromSecret(secret), created = false)
            }
            val kp = Crypto.generateKeyPair(random)
            store.write(wrapper.wrap(kp.secretKey))
            return Identity(kp, created = true)
        }
    }
}
