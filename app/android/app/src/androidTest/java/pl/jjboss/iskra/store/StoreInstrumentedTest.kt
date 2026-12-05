// Na telefonie (Room i Android Keystore nie działają na JVM):
//   cd app/android && ./gradlew connectedDebugAndroidTest
// Reguły torby sprawdza BagContractTest w :mesh; tu tylko, że Room zapisuje i oddaje ten sam stan,
// a klucz z Keystore przetrwa ponowne wczytanie i nie leży jawnym tekstem w pliku (N-02, N-03, W-02.2).
package pl.jjboss.iskra.store

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import pl.jjboss.iskra.mesh.Codec
import pl.jjboss.iskra.mesh.Crypto
import pl.jjboss.iskra.mesh.Ingest
import pl.jjboss.iskra.mesh.IngestOptions
import pl.jjboss.iskra.mesh.PersistentBag
import pl.jjboss.iskra.mesh.SignedSnapshot
import pl.jjboss.iskra.mesh.Via
import pl.jjboss.iskra.mesh.hexToBytes
import pl.jjboss.iskra.mesh.toHex

@RunWith(AndroidJUnit4::class)
class StoreInstrumentedTest {
    private val ctx = InstrumentationRegistry.getInstrumentation().targetContext
    private val t0 = System.currentTimeMillis()

    @Test
    fun roomBagStore_restart_maTenSamStan() {
        val db = MeshDatabase.open(ctx, name = null)
        try {
            val store = RoomBagStore(db)
            val node = Crypto.generateKeyPair()
            val me = Crypto.generateKeyPair()
            val other = Crypto.generateKeyPair()
            val opts = IngestOptions(trustedNodes = setOf(node.publicKeyHex), self = me.publicKeyHex)
            val bag = PersistentBag(store)
            val sos = Codec.createEvent(me, "SOS", t0, mapOf("battery" to 50L))
            val held = Codec.createEvent(me, "HAZARD", t0, mapOf("category" to "fire"))
            val foreign = Codec.createEvent(other, "HAZARD", t0, mapOf("category" to "flood"))
            Ingest.accept(sos.raw, Via.SELF, 0, t0, bag, opts)
            Ingest.accept(held.raw, Via.SELF, 0, t0, bag.withHold(t0 + 5_000), opts)
            Ingest.accept(foreign.raw, Via.MESH, 2, t0, bag, opts)
            Ingest.accept(Codec.createEvent(node, "NODE_ACK", t0, mapOf("ids" to listOf(foreign.id8.hexToBytes(), sos.id8.hexToBytes()))).raw, Via.NODE, 0, t0, bag, opts)
            bag.markForwarded(sos.id, "0a0b0c0d")
            val snap = SignedSnapshot.sign(mapOf("view" to "resident", "points" to emptyList<Any>(), "incidents" to emptyList<Any>()), node, t0)
            bag.acceptSnapshot(snap, setOf(node.publicKeyHex), t0)

            val again = PersistentBag(RoomBagStore(db))
            assertEquals(bag.all().map { it.id }, again.all().map { it.id })
            assertEquals(t0, again.get(sos.id)!!.deliveredAt)
            assertEquals(t0 + 5_000, again.get(held.id)!!.holdUntil)
            assertNull(again.get(foreign.id))
            assertTrue(again.hasTombstone(foreign.id8))
            assertEquals(1, again.forwardedCount(sos.id))
            assertEquals(snap.toHex(), again.snapshots().single().raw.toHex())
        } finally {
            db.close()
        }
    }

    @Test
    fun keystoreIdentity_tenSamKlucz_bezJawnegoKluczaWPliku() {
        val a = KeystoreIdentity.loadOrCreate(ctx)
        val b = KeystoreIdentity.loadOrCreate(ctx)
        assertEquals(a.publicKeyHex, b.publicKeyHex)
        assertFalse(b.created)
        val blob = File(ctx.noBackupFilesDir, "identity.bin").readBytes().toHex()
        // podpis testowy: weryfikuje się kluczem publicznym, a blob nie zawiera klucza prywatnego (tylko szyfrogram)
        val msg = ByteArray(32) { it.toByte() }
        assertTrue(Crypto.verify(a.sign(msg), msg, a.publicKey))
        assertFalse(blob.contains(a.publicKeyHex))
    }
}
