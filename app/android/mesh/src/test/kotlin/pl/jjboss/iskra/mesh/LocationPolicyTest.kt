// W-05.8 (LOCATION_UPDATE po lepszym fixie) i W-50.1 (bateria w SOS i HAZARD) na MeshCore w pamięci.
package pl.jjboss.iskra.mesh

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LocationPolicyTest {
    private var now = 1_765_004_440_000L
    private val keys = Vectors.keys
    private val trusted = setOf(keys.getValue("node").publicKeyHex)

    private fun core(battery: Int? = null) =
        MeshCore(PersistentBag(MemoryBagStore()), Signer.of(keys.getValue("residentA")), trusted, clock = { now })
            .also { c -> c.battery = { battery } }

    private fun fix(acc: Long, ageMs: Long = 0) = Fix(52_229_700, 21_012_200, acc, now - ageMs)

    private fun updates(c: MeshCore, ref: String) = c.bag.all().filter { it.type == "LOCATION_UPDATE" && it.ref == ref }

    @Test
    fun `Fix_of - mikrostopnie zaokrąglone, dokładność w górę`() {
        val f = Fix.of(52.2297004, 21.0122, 12.1, 5L)
        assertEquals(Fix(52_229_700, 21_012_200, 13, 5L), f)
        assertEquals(f, Fix.fromPos(f.toPos()))
    }

    @Test
    fun `promień na mapie rośnie 1,4 m na sekundę od fixTs`() {
        assertEquals(10L, LocationPolicy.radius(fix(10), now))
        assertEquals(10L + 84, LocationPolicy.radius(fix(10, ageMs = 60_000), now))
    }

    @Test
    fun `SOS bez fixu - pierwszy fix daje LOCATION_UPDATE z ref = id SOS, ten sam fix drugi raz nie`() {
        val c = core()
        val sos = c.publish("SOS", mapOf("noLocation" to true))
        assertTrue("w oknie Cofnij czekamy", c.onFix(fix(30)).isEmpty())
        now += 6_000; c.tick()
        val sent = c.onFix(fix(30))
        assertEquals(1, sent.size)
        assertEquals(sos.id, sent[0].ref)
        val pos = Fix.fromPos(sent[0].event.data["pos"])!!
        assertEquals(30L, pos.acc)
        now += 120_000
        assertTrue("ten sam fix nie jest lepszy", c.onFix(fix(30, ageMs = 120_000)).isEmpty())
        assertEquals(fix(30, ageMs = 120_000), c.lastFix)
    }

    @Test
    fun `wyraźnie lepszy fix po minucie - tak, trochę lepszy albo za wcześnie - nie`() {
        val c = core()
        val hz = c.publish("HAZARD", mapOf("category" to "flood", "pos" to fix(200).toPos()))
        now += 6_000; c.tick()
        assertTrue("190 m zamiast ~208 m: za mało", c.onFix(fix(190)).isEmpty())
        assertEquals(1, c.onFix(fix(40)).size)
        now += 10_000
        assertTrue("najwyżej raz na minutę", c.onFix(fix(5)).isEmpty())
        now += 60_000
        assertEquals(1, c.onFix(fix(5)).size)
        assertEquals(2, updates(c, hz.id).size)
    }

    @Test
    fun `zamknięte zgłoszenie i cudze typy nie dostają uzupełnień`() {
        val c = core()
        val sos = c.publish("SOS", emptyMap())
        c.publish("SURVEY", mapOf("ref" to sos.id.hexToBytes(), "injured" to true))
        now += 6_000; c.tick()
        c.publish("CLOSE", mapOf("ref" to sos.id.hexToBytes(), "reason" to "safe"))
        assertTrue(c.onFix(fix(10)).isEmpty())
        assertTrue(c.bag.all().none { it.type == "LOCATION_UPDATE" })
        assertTrue("GPS niepotrzebny", !LocationPolicy.wanted(c.bag, c.self, now))
        c.publish("HAZARD", mapOf("category" to "gas"))
        assertTrue("otwarte zgłoszenie: GPS włączony", LocationPolicy.wanted(c.bag, c.self, now))
    }

    @Test
    fun `fix z sieci komórkowej z daleka nic nie wysyła`() {
        val c = core()
        c.publish("SOS", emptyMap())
        now += 6_000; c.tick()
        assertTrue(c.onFix(fix(5_000)).isEmpty())
    }

    @Test
    fun `W-50_1 - SOS i HAZARD mają baterię z systemu, inne typy nie`() {
        val c = core(battery = 37)
        assertEquals(37L, c.publish("SOS", mapOf("battery" to 90L)).event.data["battery"])
        assertEquals(37L, c.publish("HAZARD", mapOf("category" to "fire")).event.data["battery"])
        val sos = c.bag.all().first { it.type == "SOS" }
        assertNull(c.publish("SURVEY", mapOf("ref" to sos.id.hexToBytes(), "injured" to false)).event.data["battery"])
        assertEquals("bez wskazania zostaje to, co podało UI", 50L, core(null).publish("SOS", mapOf("battery" to 50L)).event.data["battery"])
    }
}
