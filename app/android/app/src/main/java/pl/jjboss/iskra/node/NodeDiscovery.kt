// Węzeł znajdowany sam w sieci lokalnej (W-17.5, N-13): NsdManager szuka usługi `_iskra._tcp`, którą
// węzeł ogłasza przez bonjour-service (server/src/mdns.ts). Wynik to lista [NodeAddress] dla NodeLink.tick;
// kolejność, zaufanie (TXT `node` z seed/nodes.json) i sam sync są w czystej logice `:mesh` (NodeLink.kt).
//
// Cienka warstwa Androida, bez testów JUnit (logika jest w NodeAddress.fromMdns, testowana w :mesh).
// Sprawdzenie: telefon w sieci demo bez wpisanego adresu, węzeł z `npm run dev -w server` (TEST_RADIA.md).
package pl.jjboss.iskra.node

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.util.Log
import pl.jjboss.iskra.mesh.NodeAddress

class NodeDiscovery(
    context: Context,
    /** Wołane przy każdej zmianie listy (z wątku NsdManager): MeshService robi wtedy od razu NodeLink.tick. */
    private val onChange: (List<NodeAddress>) -> Unit,
) {
    private companion object {
        const val TAG = "IskraNodeDiscovery"
    }

    private val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val lock = Any()
    private val found = LinkedHashMap<String, NodeAddress>() // nazwa usługi → adres
    private val pending = ArrayDeque<NsdServiceInfo>() // do resolve; przed API 34 tylko jeden naraz
    private var resolving = false
    private var listener: NsdManager.DiscoveryListener? = null

    /** Ostatnio znalezione węzły ISKRY. */
    fun addresses(): List<NodeAddress> = synchronized(lock) { found.values.toList() }

    fun start() {
        val l = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(serviceType: String) {
                Log.i(TAG, "szukam $serviceType")
            }
            override fun onDiscoveryStopped(serviceType: String) {
                Log.i(TAG, "koniec szukania")
            }
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                Log.w(TAG, "start szukania: błąd $errorCode")
                synchronized(lock) { if (listener === this) listener = null }
            }
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {
                Log.w(TAG, "stop szukania: błąd $errorCode")
            }
            override fun onServiceFound(info: NsdServiceInfo) {
                synchronized(lock) { pending.addLast(info) }
                resolveNext()
            }
            override fun onServiceLost(info: NsdServiceInfo) {
                val changed = synchronized(lock) { found.remove(info.serviceName) != null }
                if (changed) onChange(addresses())
            }
        }
        synchronized(lock) {
            if (listener != null) return
            listener = l
        }
        nsd.discoverServices(NodeAddress.MDNS_TYPE, NsdManager.PROTOCOL_DNS_SD, l)
    }

    fun stop() {
        val l = synchronized(lock) {
            pending.clear()
            found.clear()
            listener.also { listener = null }
        } ?: return
        try {
            nsd.stopServiceDiscovery(l)
        } catch (e: IllegalArgumentException) {
            Log.w(TAG, "stop: ${e.message}") // słuchacz już niezarejestrowany
        }
    }

    private fun resolveNext() {
        val info = synchronized(lock) {
            if (resolving || listener == null) return
            pending.removeFirstOrNull()?.also { resolving = true }
        } ?: return
        // resolveService jest przestarzałe od API 34 (registerServiceInfoCallback), ale działa i jest jedyne na API 24–33.
        @Suppress("DEPRECATION")
        nsd.resolveService(info, object : NsdManager.ResolveListener {
            override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                Log.w(TAG, "resolve ${serviceInfo.serviceName}: błąd $errorCode")
                done()
            }

            override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
                val host = hostOf(serviceInfo)
                val address = host?.let { NodeAddress.fromMdns(it, serviceInfo.port, serviceInfo.attributes.orEmpty()) }
                Log.i(TAG, "znaleziono ${serviceInfo.serviceName} → ${address?.baseUrl ?: "nie węzeł ISKRY"}")
                val changed = address != null && synchronized(lock) {
                    listener != null && found.put(serviceInfo.serviceName, address) != address
                }
                done()
                if (changed) onChange(addresses())
            }
        })
    }

    private fun done() {
        synchronized(lock) { resolving = false }
        resolveNext()
    }

    /** Pierwszy adres IPv4, jeśli jest (sieć demo; IPv6 link-local wymaga strefy). */
    @Suppress("DEPRECATION") // NsdServiceInfo.host: jedyne na API 24–33
    private fun hostOf(info: NsdServiceInfo): String? {
        val all: List<java.net.InetAddress> = if (Build.VERSION.SDK_INT >= 34) info.hostAddresses else listOfNotNull(info.host)
        val pick = all.firstOrNull { it is java.net.Inet4Address } ?: all.firstOrNull()
        return pick?.hostAddress
    }
}
