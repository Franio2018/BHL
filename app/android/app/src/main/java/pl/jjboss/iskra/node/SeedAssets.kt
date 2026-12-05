// Dane startowe wbudowane w APK (W-01.5): assets/iskra/seed-snapshot.cbor i assets/iskra/nodes.json,
// kopiowane z seed/ przy budowaniu (zadanie `copyIskraSeed` w app/build.gradle).
// Przy pierwszym starcie MeshService: SeedSnapshot.install(bag, SeedAssets.snapshot(ctx), SeedAssets.trustedNodes(ctx), now)
// i mapa pokazuje punkty z seed.json bez kontaktu z węzłem.
package pl.jjboss.iskra.node

import android.content.Context
import java.io.IOException
import org.json.JSONObject

object SeedAssets {
    private const val SNAPSHOT = "iskra/seed-snapshot.cbor"
    private const val NODES = "iskra/nodes.json"

    /** Klucze publiczne (hex 64) zaufanych węzłów z seed/nodes.json. */
    fun trustedNodes(context: Context): Set<String> {
        val nodes = JSONObject(context.assets.open(NODES).use { it.readBytes().toString(Charsets.UTF_8) }).getJSONArray("nodes")
        return (0 until nodes.length()).map { nodes.getJSONObject(it).getString("publicKey").lowercase() }.toSet()
    }

    /** Podpisana migawka startowa albo `null`, gdy APK zbudowano bez niej. */
    fun snapshot(context: Context): ByteArray? = try {
        context.assets.open(SNAPSHOT).use { it.readBytes() }
    } catch (_: IOException) {
        null
    }
}
