// Czytanie wspólnych wektorów z testvectors/ (W-30.3). Konwencje: testvectors/README.md.
package pl.jjboss.iskra.mesh

import java.io.File
import org.json.JSONArray
import org.json.JSONObject

object Vectors {
    private val dir = File(System.getProperty("iskra.testvectors") ?: "../../../testvectors")

    fun load(name: String): JSONObject = JSONObject(File(dir, name).readText(Charsets.UTF_8))

    /** Klucze testowe z keys.json: nazwa → para kluczy. */
    val keys: Map<String, KeyPair> by lazy {
        val k = load("keys.json").getJSONObject("keys")
        k.keySet().associateWith { Crypto.keyPairFromSecret(k.getString(it).hexToBytes()) }
    }

    /** JSON → wartości jak z dekodera CBOR: {"$bytes": hex} → ByteArray, liczby całkowite → Long. */
    fun data(x: Any?): Any? = when (x) {
        is JSONObject ->
            if (x.length() == 1 && x.has("\$bytes")) x.getString("\$bytes").hexToBytes()
            else x.keySet().associateWith { data(x.get(it)) }
        is JSONArray -> (0 until x.length()).map { data(x.get(it)) }
        is Int -> x.toLong()
        is Long -> x
        is Number -> x.toDouble()
        JSONObject.NULL -> null
        else -> x
    }

    @Suppress("UNCHECKED_CAST")
    fun dataMap(x: JSONObject): Map<String, Any?> = data(x) as Map<String, Any?>

    fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
}
