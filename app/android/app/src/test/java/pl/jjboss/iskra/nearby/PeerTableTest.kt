package pl.jjboss.iskra.nearby

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PeerTableTest {

    @Test
    fun `inicjuje strona o mniejszej nazwie, druga czeka 8 s (W-J1_5)`() {
        val a = PeerTable("iskra-1111")
        val b = PeerTable("iskra-2222")
        assertEquals(0L, a.onFound("B", "iskra-2222", 0))
        assertEquals(PeerTable.FALLBACK_MS, b.onFound("A", "iskra-1111", 0))
        assertEquals(8_000L, PeerTable.FALLBACK_MS)
    }

    @Test
    fun `blad juz polaczono nie powoduje ponowienia, inny blad tak`() {
        val t = PeerTable("a")
        t.onFound("x", "b", 0)
        t.onRequested("x")
        assertFalse(t.shouldConnect("x"))
        assertNull(t.onRequestFailed("x", PeerTable.Failure.ALREADY_CONNECTED))
        t.onRequested("x")
        assertEquals(PeerTable.RETRY_MS, t.onRequestFailed("x", PeerTable.Failure.OTHER))
        assertTrue(t.shouldConnect("x"))
    }

    @Test
    fun `po polaczeniu nie laczymy sie drugi raz i znamy czas od znalezienia`() {
        val t = PeerTable("a")
        t.onFound("x", "b", 1_000)
        t.onInitiated("x", "b")
        assertEquals(2_500L, t.onResult("x", ok = true, now = 3_500))
        assertTrue(t.isConnected("x"))
        assertFalse(t.shouldConnect("x"))
    }

    @Test
    fun `rozlaczenie z widocznym telefonem - ponowne laczenie, z niewidocznym - szukanie od nowa (W-J1_4)`() {
        val t = PeerTable("a")
        t.onFound("x", "b", 0)
        t.onInitiated("x", "b")
        t.onResult("x", true, 10)
        assertEquals(PeerTable.AfterDisconnect.Reconnect(PeerTable.RETRY_MS), t.onDisconnected("x"))

        t.onInitiated("x", "b")
        t.onResult("x", true, 20)
        t.onLost("x")
        assertEquals(PeerTable.AfterDisconnect.Rediscover, t.onDisconnected("x"))
        assertTrue(t.idle())
    }

    @Test
    fun `po nieudanym polaczeniu strona o wiekszej nazwie czeka dluzej`() {
        val t = PeerTable("zzz")
        t.onFound("x", "aaa", 0)
        t.onInitiated("x", "aaa")
        assertEquals(PeerTable.RETRY_MS + PeerTable.FALLBACK_MS, t.onResult("x", false, 5))
    }

    @Test
    fun `10 kolejnych spotkan A-B konczy sie polaczeniem (symulacja W-J1_5)`() {
        val a = PeerTable("iskra-aaaa")
        val b = PeerTable("iskra-bbbb")
        repeat(10) { i ->
            val now = i * 100_000L
            val da = a.onFound("B", b.myName, now)
            val db = b.onFound("A", a.myName, now)
            // A inicjuje od razu, B czeka; zanim minie 8 s, A już się połączył
            assertEquals(0L, da)
            assertTrue(db > da)
            assertTrue(a.shouldConnect("B"))
            a.onRequested("B")
            b.onInitiated("A", a.myName)
            a.onResult("B", true, now + 2_000)
            b.onResult("A", true, now + 2_000)
            assertFalse(b.shouldConnect("A")) // zapas B się nie odpali
            // oddalenie: zniknięcie i rozłączenie
            a.onLost("B"); b.onLost("A")
            assertEquals(PeerTable.AfterDisconnect.Rediscover, a.onDisconnected("B"))
            assertEquals(PeerTable.AfterDisconnect.Rediscover, b.onDisconnected("A"))
            a.forgetFound(); b.forgetFound()
            assertTrue(a.idle() && b.idle())
        }
    }

    @Test
    fun `forgetFound zostawia tylko polaczone i w toku`() {
        val t = PeerTable("a")
        t.onFound("x", "b", 0)
        t.onFound("y", "c", 0)
        t.onRequested("y")
        t.forgetFound()
        assertEquals(1, t.foundCount)
        assertTrue(t.shouldConnect("x").not())
    }

    @Test
    fun `duch - ENDPOINT_UNKNOWN zapomina telefon od razu, bez ponawiania`() {
        val t = PeerTable("a")
        t.onFound("ghost", "b", 0)
        t.onRequested("ghost")
        assertNull(t.onRequestFailed("ghost", PeerTable.Failure.UNKNOWN_ENDPOINT))
        assertFalse(t.isFound("ghost"))
        assertTrue(t.idle()) // watchdog może zacząć szukanie od nowa
    }

    @Test
    fun `po 2 nieudanych probach (IO_ERROR) zapominamy telefon`() {
        val t = PeerTable("a")
        t.onFound("x", "b", 0)
        t.onRequested("x")
        assertEquals(PeerTable.RETRY_MS, t.onRequestFailed("x", PeerTable.Failure.OTHER))
        t.onRequested("x")
        assertNull(t.onRequestFailed("x", PeerTable.Failure.OTHER))
        assertFalse(t.isFound("x"))
    }

    @Test
    fun `nieudane wyniki polaczenia tez sie licza, a ponowne znalezienie zeruje licznik`() {
        val t = PeerTable("a")
        t.onFound("x", "b", 0)
        t.onInitiated("x", "b")
        assertEquals(PeerTable.RETRY_MS, t.onResult("x", false, 1))
        t.onInitiated("x", "b")
        assertNull(t.onResult("x", false, 2))
        assertFalse(t.isFound("x"))
        t.onFound("x", "b", 3)
        t.onRequested("x")
        assertEquals(PeerTable.RETRY_MS, t.onRequestFailed("x", PeerTable.Failure.OTHER))
    }

    @Test
    fun `jedna wychodzaca prosba naraz`() {
        val t = PeerTable("a")
        t.onFound("x", "b", 0)
        t.onFound("y", "c", 0)
        assertEquals(PeerTable.ConnectDecision.Connect, t.decide("x"))
        t.onRequested("x")
        assertEquals(PeerTable.ConnectDecision.Later(PeerTable.BUSY_RETRY_MS), t.decide("y"))
        t.onResult("x", true, 10)
        assertEquals(PeerTable.ConnectDecision.Connect, t.decide("y"))
        assertEquals(PeerTable.ConnectDecision.Skip, t.decide("x"))
    }

    @Test
    fun `test S24 + A3 z 5_12 - stary wpis S24 nie blokuje nowego, najswiezszy ma pierwszenstwo`() {
        val a3 = PeerTable("iskra-9696f5be")
        a3.onFound("old", "iskra-40899185", 1_000) // S24 przed restartem aplikacji: duch
        a3.onFound("new", "iskra-f81776c0", 440_000) // S24 po restarcie
        assertEquals(PeerTable.ConnectDecision.Later(PeerTable.BUSY_RETRY_MS), a3.decide("old"))
        assertEquals(PeerTable.ConnectDecision.Connect, a3.decide("new"))
        a3.onRequested("new")
        a3.onResult("new", true, 442_000)
        // po połączeniu z nowym duch może dostać swoją próbę, ale po UNKNOWN znika na dobre
        assertEquals(PeerTable.ConnectDecision.Connect, a3.decide("old"))
        a3.onRequested("old")
        assertNull(a3.onRequestFailed("old", PeerTable.Failure.UNKNOWN_ENDPOINT))
        assertEquals(PeerTable.ConnectDecision.Skip, a3.decide("old"))
        assertEquals(setOf("new"), a3.connectedIds)
    }
}
