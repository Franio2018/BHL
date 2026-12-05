// Pomocnicze operacje na bajtach. Hex tylko do wyświetlania, logów i kluczy map (MODEL_DANYCH.md, pkt 1).
package pl.jjboss.iskra.mesh

private val HEX = "0123456789abcdef".toCharArray()

fun ByteArray.toHex(): String {
    val out = CharArray(size * 2)
    for (i in indices) {
        val v = this[i].toInt() and 0xff
        out[i * 2] = HEX[v ushr 4]
        out[i * 2 + 1] = HEX[v and 0x0f]
    }
    return String(out)
}

fun String.hexToBytes(): ByteArray {
    require(length % 2 == 0) { "hex: nieparzysta długość" }
    return ByteArray(length / 2) { i ->
        val hi = Character.digit(this[i * 2], 16)
        val lo = Character.digit(this[i * 2 + 1], 16)
        require(hi >= 0 && lo >= 0) { "hex: zły znak" }
        ((hi shl 4) or lo).toByte()
    }
}
