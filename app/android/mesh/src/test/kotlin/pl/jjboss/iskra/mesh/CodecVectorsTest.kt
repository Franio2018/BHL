// W-30.3: Kotlin koduje i dekoduje bajt w bajt jak TS (testvectors/codec.json, verify.json, keys.json).
package pl.jjboss.iskra.mesh

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import pl.jjboss.iskra.mesh.Vectors.objects

class CodecVectorsTest {
    private val cases = Vectors.load("codec.json").getJSONArray("cases").objects()

    @Test
    fun `body, id, podpis i Wire bajt w bajt jak w TS`() {
        assertTrue(cases.size >= 10)
        for (c in cases) {
            val name = c.getString("name")
            val key = Vectors.keys.getValue(c.getString("key"))
            assertEquals(name, c.getString("author"), key.publicKeyHex)
            val body = Codec.encodeBody(c.getString("type"), key.publicKey, c.getLong("ts"), Vectors.dataMap(c.getJSONObject("data")))
            assertEquals(name, c.getString("body"), body.toHex())
            val id = Codec.idOf(body)
            assertEquals(name, c.getString("id"), id.toHex())
            val sig = Crypto.sign(key.secretKey, id)
            assertEquals(name, c.getString("sig"), sig.toHex())
            val wire = Codec.encodeWire(body, sig)
            assertEquals(name, c.getString("wire"), wire.toHex())
            assertEquals(name, c.getInt("wireLen"), wire.size)
            if (c.optBoolean("lora")) assertTrue("$name: Wire ${wire.size} B > 220", wire.size <= Codec.MAX_WIRE_LORA)
        }
    }

    @Test
    fun `dekodowanie Wire z wektora daje typ, autora, czas i to samo raw`() {
        for (c in cases) {
            val raw = c.getString("wire").hexToBytes()
            val e = Codec.decodeWire(raw)
            val name = c.getString("name")
            assertEquals(name, c.getString("type"), e.type)
            assertEquals(name, c.getInt("t"), e.t)
            assertEquals(name, c.getString("author"), e.author)
            assertEquals(name, c.getLong("ts"), e.ts)
            assertEquals(name, c.getString("id"), e.id)
            assertEquals(name, c.getString("id8"), e.id8)
            assertArrayEquals(name, raw, e.raw)
            // pośrednik nie koduje ponownie: treść z dekodera zakodowana przez autora daje te same bajty
            assertEquals(name, c.getString("body"), Cbor.encode(Cbor.decode(Codec.splitWire(raw).first)).toHex())
            assertTrue(name, Verify.verify(raw, c.getLong("ts")) is VerifyResult.Ok)
        }
    }

    @Test
    fun `verify json - powody odrzucenia jak w TS (telefon, bez strict)`() {
        var checked = 0
        for (c in Vectors.load("verify.json").getJSONArray("cases").objects()) {
            val expect = c.getString("expect")
            // schemat `d` sprawdza tylko węzeł; na telefonie liczą się przypadki bez strict i strict z „ok”
            if (c.optBoolean("strict") && expect != "ok") continue
            val r = Verify.verify(c.getString("wire").hexToBytes(), c.getLong("now"))
            val got = when (r) {
                is VerifyResult.Ok -> "ok"
                is VerifyResult.Rejected -> r.reason.code
            }
            assertEquals(c.getString("name"), expect, got)
            checked++
        }
        assertTrue(checked >= 14)
    }

    @Test
    fun `liczba niecałkowita w treści własnego zdarzenia jest odrzucona (W-K4)`() {
        val k = Vectors.keys.getValue("residentA")
        val e = runCatching { Codec.createEvent(k, "SOS", 1L, mapOf("battery" to 8.5)) }.exceptionOrNull()
        assertTrue(e is IllegalArgumentException)
    }
}
