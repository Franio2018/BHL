// NearbyLink (N-08, W-J1.7, W-J1.9): cienka warstwa nad Nearby Connections. Decyzje (kiedy łączyć,
// limit 4, ochłonięcie, cisza, duchy) są w LinkPolicy (:mesh, testy JUnit), sesja plotki w MeshCore.
// Tu tylko: ogłaszanie i szukanie według Schedulera, `endpointInfo` w ogłoszeniu, akceptacja bez kliknięcia,
// bajty w obie strony. Callbacki Nearby przychodzą na wątek główny i przechodzą na wątek rdzenia (`post`).
package pl.jjboss.iskra.service

import android.content.Context
import android.util.Log
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.ConnectionsClient
import com.google.android.gms.nearby.connection.ConnectionsStatusCodes
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy
import pl.jjboss.iskra.mesh.EndpointInfo
import pl.jjboss.iskra.mesh.LinkPolicy
import pl.jjboss.iskra.mesh.MeshCore
import pl.jjboss.iskra.mesh.Radio

class NearbyLink(
    context: Context,
    private val core: MeshCore,
    /** Przejście na wątek rdzenia. */
    private val post: (() -> Unit) -> Unit,
) {
    companion object {
        const val TAG = "IskraNearby"
        const val SERVICE_ID = "pl.jjboss.iskra.mesh.v1"

        /** Nowy `endpointInfo` (skrót torby) ogłaszamy najwyżej tak często: restart ogłaszania kosztuje. */
        const val READVERTISE_MS = 10_000L
    }

    private val client: ConnectionsClient = Nearby.getConnectionsClient(context)
    private val policy = LinkPolicy()
    private val strategy = Strategy.P2P_CLUSTER

    // tylko na wątku rdzenia
    var advertising = false
        private set
    var discovering = false
        private set
    private var advertisedInfo: String? = null
    private var advertisedAt = 0L
    private var me: EndpointInfo? = null
    private var lastDigest: String? = null
    private var stopped = false

    val foundCount: Int get() = policy.foundCount

    /** Co sekundę z MeshRuntime: radio według Schedulera, nowe `endpointInfo`, cisza na połączeniach. */
    fun apply(radio: Radio, info: EndpointInfo, now: Long) {
        if (stopped) return
        me = info
        val encoded = info.encode().joinToString("") { "%02x".format(it) }

        if (radio.advertise) {
            val stale = advertising && advertisedInfo != encoded && now - advertisedAt >= READVERTISE_MS
            if (!advertising || stale) startAdvertising(info, encoded, now)
        } else if (advertising) {
            client.stopAdvertising()
            advertising = false
        }

        if (radio.discover && !discovering) startDiscovery()
        else if (!radio.discover && discovering) {
            client.stopDiscovery()
            discovering = false
        }

        // nowe zdarzenie u nas: od razu do znanych sąsiadów (ochłonięcie nie obowiązuje przy nowym skrócie)
        if (info.digestHex != lastDigest) {
            lastDigest = info.digestHex
            policy.candidates().forEach { tryConnect(it) }
        }

        for (id in policy.silent(now)) {
            Log.i(TAG, "15 s ciszy z $id: bye")
            core.bye(id)
            client.disconnectFromEndpoint(id) // Nearby nie woła wtedy onDisconnected po naszej stronie
            disconnected(id, now)
        }
    }

    fun stop() {
        stopped = true
        client.stopAdvertising()
        client.stopDiscovery()
        client.stopAllEndpoints()
        for (id in policy.connectedIds) core.disconnected(id)
        policy.clear()
        advertising = false
        discovering = false
    }

    private fun startAdvertising(info: EndpointInfo, encoded: String, now: Long) {
        if (advertising) client.stopAdvertising()
        advertising = true
        advertisedInfo = encoded
        advertisedAt = now
        client.startAdvertising(info.encode(), SERVICE_ID, lifecycle, AdvertisingOptions.Builder().setStrategy(strategy).build())
            .addOnSuccessListener { Log.i(TAG, "ogłaszanie: $info") }
            .addOnFailureListener { e -> post { if (advertisedInfo == encoded) advertising = false; Log.w(TAG, "ogłaszanie: ${err(e)}") } }
    }

    private fun startDiscovery() {
        policy.forgetFound() // nowe okno szukania: Nearby zgłosi obecnych od nowa, z aktualnym skrótem
        discovering = true
        client.startDiscovery(SERVICE_ID, discovery, DiscoveryOptions.Builder().setStrategy(strategy).build())
            .addOnFailureListener { e -> post { discovering = false; Log.w(TAG, "szukanie: ${err(e)}") } }
    }

    private fun tryConnect(id: String) {
        val my = me ?: return
        when (val d = policy.decide(id, my, System.currentTimeMillis())) {
            LinkPolicy.Decision.Connect -> {
                policy.onRequested(id)
                Log.i(TAG, "łączę z $id (${policy.info(id)})")
                client.requestConnection(my.encode(), id, lifecycle).addOnFailureListener { e ->
                    post {
                        val f = when ((e as? ApiException)?.statusCode) {
                            ConnectionsStatusCodes.STATUS_ALREADY_CONNECTED_TO_ENDPOINT -> LinkPolicy.Failure.ALREADY_CONNECTED
                            ConnectionsStatusCodes.STATUS_ENDPOINT_UNKNOWN -> LinkPolicy.Failure.UNKNOWN_ENDPOINT
                            else -> LinkPolicy.Failure.OTHER
                        }
                        Log.w(TAG, "requestConnection $id: ${err(e)}")
                        policy.onRequestFailed(id, f)?.let { later(id, it) }
                    }
                }
            }
            is LinkPolicy.Decision.Later -> later(id, d.delayMs)
            LinkPolicy.Decision.Skip -> Unit
        }
    }

    private fun later(id: String, delayMs: Long) {
        MeshRuntime.handler.postDelayed({ if (!stopped) tryConnect(id) }, delayMs)
    }

    private fun send(id: String, bytes: ByteArray): Boolean {
        if (stopped || !policy.isConnected(id) || bytes.size > ConnectionsClient.MAX_BYTES_DATA_SIZE) return false
        policy.onActivity(id, System.currentTimeMillis())
        client.sendPayload(id, Payload.fromBytes(bytes)).addOnFailureListener { e -> Log.w(TAG, "sendPayload $id: ${err(e)}") }
        return true
    }

    private fun disconnected(id: String, now: Long) {
        val my = me ?: return
        policy.onDisconnected(id, my, now)
        core.disconnected(id)
    }

    private val discovery = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(id: String, info: DiscoveredEndpointInfo) {
            val remote = EndpointInfo.decode(info.endpointInfo)
            post {
                val my = me ?: return@post
                if (stopped || remote == null) return@post // nie ISKRA MVP (np. DEMO z nazwą tekstową)
                val delay = policy.onFound(id, remote, my, System.currentTimeMillis()) ?: return@post
                Log.i(TAG, "znaleziono $id: $remote")
                if (delay == 0L) tryConnect(id) else later(id, delay)
            }
        }

        override fun onEndpointLost(id: String) = post { policy.onLost(id) }
    }

    private val lifecycle = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(id: String, info: ConnectionInfo) {
            val remote = EndpointInfo.decode(info.endpointInfo)
            post {
                if (!stopped && policy.acceptIncoming(id, remote, System.currentTimeMillis())) {
                    client.acceptConnection(id, payloads).addOnFailureListener { e -> Log.w(TAG, "acceptConnection: ${err(e)}") }
                } else {
                    Log.i(TAG, "odrzucam połączenie $id (pełno albo nie ISKRA)")
                    client.rejectConnection(id)
                }
            }
        }

        override fun onConnectionResult(id: String, res: ConnectionResolution) = post {
            val now = System.currentTimeMillis()
            if (res.status.isSuccess) {
                policy.onResult(id, true, now)
                val peer = policy.info(id)?.sessionHex ?: id
                Log.i(TAG, "połączono z $id ($peer)")
                core.connected(id, peer) { b -> send(id, b) }
            } else {
                Log.w(TAG, "połączenie z $id nieudane: ${res.status.statusCode}")
                policy.onResult(id, false, now)?.let { later(id, it) }
            }
        }

        override fun onDisconnected(id: String) = post {
            Log.i(TAG, "rozłączono z $id")
            disconnected(id, System.currentTimeMillis())
        }
    }

    private val payloads = object : PayloadCallback() {
        override fun onPayloadReceived(id: String, p: Payload) {
            val bytes = p.asBytes() ?: return
            post {
                if (stopped) return@post
                policy.onActivity(id, System.currentTimeMillis())
                core.frame(id, bytes)
            }
        }

        override fun onPayloadTransferUpdate(id: String, update: PayloadTransferUpdate) {}
    }

    private fun err(e: Exception) = if (e is ApiException) "${e.statusCode} (${e.message})" else e.toString()
}
