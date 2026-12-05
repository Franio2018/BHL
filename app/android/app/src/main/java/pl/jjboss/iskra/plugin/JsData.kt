// Treść zdarzenia z JS do Kotlina (wtyczka `Mesh`, `publish`). JSON nie ma bajtów, więc bstr przychodzi
// jako `{"$bytes": "<hex>"}` (ta sama konwencja co testvectors/). Liczby tylko całkowite (CLAUDE.md, W-K4):
// ułamek → błąd, zanim cokolwiek zostanie podpisane.
package pl.jjboss.iskra.plugin

import org.json.JSONArray
import org.json.JSONObject
import pl.jjboss.iskra.mesh.hexToBytes

object JsData {
    private const val MAX_SAFE = 9_007_199_254_740_991L // 2^53 − 1: tyle JS przekaże bez strat

    @Suppress("UNCHECKED_CAST")
    fun toEventData(o: JSONObject): Map<String, Any?> = value(o, "d") as Map<String, Any?>

    private fun value(v: Any?, path: String): Any? = when (v) {
        null, JSONObject.NULL -> null
        is JSONObject ->
            if (v.length() == 1 && v.has("\$bytes")) {
                val hex = v.getString("\$bytes")
                require(hex.length % 2 == 0 && hex.all { it in "0123456789abcdefABCDEF" }) { "$path: zły hex w \$bytes" }
                hex.lowercase().hexToBytes()
            } else {
                val m = LinkedHashMap<String, Any?>()
                for (k in v.keys()) value(v.opt(k), "$path.$k")?.let { m[k] = it } // null w JS = brak pola
                m
            }
        is JSONArray -> (0 until v.length()).map { value(v.opt(it), "$path[$it]") }
        is Boolean, is String -> v
        is Int, is Long, is Short, is Byte -> (v as Number).toLong()
        is Number -> {
            val d = v.toDouble()
            require(d == Math.floor(d) && !d.isInfinite() && Math.abs(d) <= MAX_SAFE) { "$path: tylko liczby całkowite ($v)" }
            d.toLong()
        }
        else -> throw IllegalArgumentException("$path: nieobsługiwany typ ${v.javaClass.simpleName}")
    }
}
