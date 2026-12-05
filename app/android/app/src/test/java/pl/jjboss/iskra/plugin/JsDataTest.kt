// W-K4: treść z JS do podpisu tylko z liczbami całkowitymi; bstr jako {"$bytes": hex}.
package pl.jjboss.iskra.plugin

import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class JsDataTest {
    @Test
    fun bajtyLiczbyListyMapy() {
        val d = JsData.toEventData(
            JSONObject("""{"ref":{"${'$'}bytes":"00ff"},"pos":{"lat":52229700,"lon":21012200,"acc":12,"fixTs":1765004440000},"injured":true,"what":"x","skip":null,"ids":[{"${'$'}bytes":"0102"}]}"""),
        )
        assertArrayEquals(byteArrayOf(0, -1), d["ref"] as ByteArray)
        @Suppress("UNCHECKED_CAST") val pos = d["pos"] as Map<String, Any?>
        assertEquals(52_229_700L, pos["lat"])
        assertEquals(1_765_004_440_000L, pos["fixTs"])
        assertEquals(true, d["injured"])
        assertFalse(d.containsKey("skip"))
        assertArrayEquals(byteArrayOf(1, 2), (d["ids"] as List<*>)[0] as ByteArray)
        assertEquals(12L, JsData.toEventData(JSONObject("""{"a":12.0}"""))["a"])
    }

    @Test(expected = IllegalArgumentException::class)
    fun ulamekToBlad() {
        JsData.toEventData(JSONObject("""{"lat":52.2297}"""))
    }

    @Test(expected = IllegalArgumentException::class)
    fun zlyHexToBlad() {
        JsData.toEventData(JSONObject("""{"ref":{"${'$'}bytes":"zz"}}"""))
    }
}
