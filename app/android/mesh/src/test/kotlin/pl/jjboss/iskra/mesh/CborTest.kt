package pl.jjboss.iskra.mesh

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CborTest {
    private fun bad(hex: String) = runCatching { Cbor.decode(hex.hexToBytes()) }.exceptionOrNull() is CborException

    @Test
    fun `najkrótsze kodowanie liczb`() {
        assertEquals("17", Cbor.encode(23).toHex())
        assertEquals("1818", Cbor.encode(24).toHex())
        assertEquals("1903e8", Cbor.encode(1000).toHex())
        assertEquals("1a000f4240", Cbor.encode(1_000_000).toHex())
        assertEquals("1b001fffffffffffff", Cbor.encode(Codec.MAX_SAFE).toHex())
        assertEquals("20", Cbor.encode(-1).toHex())
        assertEquals("3903e7", Cbor.encode(-1000).toHex())
    }

    @Test
    fun `klucze mapy - krótsze najpierw, potem bajtowo`() {
        val m = linkedMapOf("ts" to 1, "d" to 2, "a" to 3, "fixTs" to 4, "lat" to 5)
        assertEquals("a561610361640262747301636c617405656669785473 04".replace(" ", ""), Cbor.encode(m).toHex())
    }

    @Test
    fun `dekoder - wartości i długość nieokreślona`() {
        @Suppress("UNCHECKED_CAST")
        val m = Cbor.decode("bf616101616282f5f6ff".hexToBytes()) as Map<String, Any?>
        assertEquals(1L, m["a"])
        assertEquals(listOf(true, null), m["b"])
        assertArrayEquals(byteArrayOf(1, 2, 3), Cbor.decode("5f42010241 03ff".replace(" ", "").hexToBytes()) as ByteArray)
        assertEquals(1.5, Cbor.decode("f93e00".hexToBytes()))
        assertEquals(java.math.BigInteger("18446744073709551615"), Cbor.decode("1bffffffffffffffff".hexToBytes()))
    }

    @Test
    fun `dekoder odrzuca złe dane zamiast się wywrócić`() {
        assertTrue(bad("")) // puste
        assertTrue(bad("5820")) // ucięty bstr
        assertTrue(bad("0101")) // nadmiarowe bajty
        assertTrue(bad("a10101")) // klucz mapy nie jest tekstem
        assertTrue(bad("c11a514b67b0")) // tag
        assertTrue(bad("9b7fffffffffffffff")) // tablica o absurdalnej długości
        assertTrue(bad("ff")) // samotny break
        assertTrue(bad("81".repeat(100) + "00")) // za głęboko
    }
}
