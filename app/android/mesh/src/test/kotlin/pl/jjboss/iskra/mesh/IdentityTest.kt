// W-02.2: klucz przetrwa restart, w zapisie nie ma klucza prywatnego jawnym tekstem.
package pl.jjboss.iskra.mesh

import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class IdentityTest {
    private class MemStore : BlobStore {
        var blob: ByteArray? = null
        override fun read() = blob
        override fun write(blob: ByteArray) { this.blob = blob }
    }

    private fun aes(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    @Test
    fun `pierwsze uruchomienie tworzy klucz, kolejne wczytuje ten sam`() {
        val store = MemStore()
        val k = aes()
        val a = Identity.loadOrCreate(store, AesGcmKeyWrapper { k })
        assertTrue(a.created)
        val b = Identity.loadOrCreate(store, AesGcmKeyWrapper { k })
        assertFalse(b.created)
        assertEquals(a.publicKeyHex, b.publicKeyHex)
        assertEquals(64, a.publicKeyHex.length)
    }

    @Test
    fun `w zapisie nie ma klucza prywatnego jawnym tekstem`() {
        val store = MemStore()
        val k = aes()
        val id = Identity.loadOrCreate(store, AesGcmKeyWrapper { k })
        val secret = AesGcmKeyWrapper { k }.unwrap(store.blob!!)
        assertEquals(id.publicKeyHex, Crypto.publicKeyOf(secret).toHex())
        val blobHex = store.blob!!.toHex()
        assertFalse(blobHex.contains(secret.toHex()))
        assertFalse(blobHex.contains(secret.toHex().substring(0, 16)))
    }

    @Test
    fun `bez klucza AES (kopia na innym telefonie) powstaje nowa tożsamość`() {
        val store = MemStore()
        val first = Identity.loadOrCreate(store, AesGcmKeyWrapper(aes().let { k -> { k } }))
        val other = Identity.loadOrCreate(store, AesGcmKeyWrapper(aes().let { k -> { k } }))
        assertTrue(other.created)
        assertNotEquals(first.publicKeyHex, other.publicKeyHex)
    }

    @Test
    fun `zdarzenie podpisane tożsamością przechodzi weryfikację`() {
        val k = aes()
        val id = Identity.loadOrCreate(MemStore(), AesGcmKeyWrapper { k })
        val e = id.createEvent("SOS", 1_765_004_440_000, mapOf("battery" to 8))
        assertEquals(id.publicKeyHex, e.author)
        assertTrue(Verify.verify(e.raw, 1_765_004_440_000) is VerifyResult.Ok)
    }
}
