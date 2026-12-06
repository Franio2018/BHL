// Tożsamość telefonu (N-02, W-02.2): klucz Ed25519 (BouncyCastle, :mesh Identity) zaszyfrowany kluczem AES
// z Android Keystore. Zaszyfrowany blob leży w `noBackupFilesDir` (bez kopii zapasowej: kopia na innym
// telefonie i tak by się nie odszyfrowała). Odinstalowanie usuwa i blob, i klucz z Keystore.
package pl.jjboss.iskra.store

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import pl.jjboss.iskra.mesh.AesGcmKeyWrapper
import pl.jjboss.iskra.mesh.BlobStore
import pl.jjboss.iskra.mesh.Identity

object KeystoreIdentity {
    private const val ALIAS = "iskra-identity-v1"
    private const val FILE = "identity.bin"

    fun loadOrCreate(context: Context): Identity =
        Identity.loadOrCreate(FileBlobStore(File(context.noBackupFilesDir, FILE)), AesGcmKeyWrapper { keystoreKey() })

    /** Klucz AES-256-GCM w Android Keystore: tworzony raz, nie opuszcza Keystore. */
    private fun keystoreKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }
}

/** Plik zapisywany atomowo (najpierw `.tmp`, potem zamiana nazwy). */
class FileBlobStore(private val file: File) : BlobStore {
    override fun read(): ByteArray? = if (file.exists()) file.readBytes() else null

    override fun write(blob: ByteArray) {
        file.parentFile?.mkdirs()
        val tmp = File(file.parentFile, file.name + ".tmp")
        tmp.writeBytes(blob)
        if (!tmp.renameTo(file)) {
            file.delete()
            check(tmp.renameTo(file)) { "nie mogę zapisać ${file.name}" }
        }
    }
}
