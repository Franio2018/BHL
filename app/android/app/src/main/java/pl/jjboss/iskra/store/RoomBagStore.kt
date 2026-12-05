// Torba w Room (N-03, MODEL_DANYCH.md, pkt 6): tabele `bag`, `tombstone`, `forwarded`, `snapshot`.
// Tylko zapis i odczyt. Reguły (limity, TTL, nagrobki, „Cofnij”) liczy PersistentBag w :mesh
// i sprawdza je BagContractTest. Każda zmiana to jedna transakcja (BagStore.apply).
// Wywołania z wątku MeshService (Room nie pozwala na zapytania z wątku głównego).
package pl.jjboss.iskra.store

import android.content.Context
import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Upsert
import pl.jjboss.iskra.mesh.BagChanges
import pl.jjboss.iskra.mesh.BagStore
import pl.jjboss.iskra.mesh.StoredBag
import pl.jjboss.iskra.mesh.StoredEntry
import pl.jjboss.iskra.mesh.StoredSnapshot

@Entity(tableName = "bag")
class BagRow(
    @PrimaryKey val id: String,
    @ColumnInfo(typeAffinity = ColumnInfo.BLOB) val raw: ByteArray,
    val prio: Int,
    val hops: Int,
    val via: String,
    val receivedAt: Long,
    val expiresAt: Long?,
    val own: Boolean,
    val trusted: Boolean,
    val holdUntil: Long?,
    val deliveredAt: Long?,
)

@Entity(tableName = "tombstone")
class TombstoneRow(@PrimaryKey val id8: String, val until: Long)

@Entity(tableName = "forwarded", primaryKeys = ["id", "peer"])
class ForwardedRow(val id: String, val peer: String)

@Entity(tableName = "snapshot")
class SnapshotRow(@PrimaryKey val node: String, val gen: Long, @ColumnInfo(typeAffinity = ColumnInfo.BLOB) val raw: ByteArray)

@Dao
interface BagDao {
    @Query("SELECT * FROM bag") fun entries(): List<BagRow>
    @Query("SELECT * FROM tombstone") fun tombstones(): List<TombstoneRow>
    @Query("SELECT * FROM forwarded") fun forwarded(): List<ForwardedRow>
    @Query("SELECT * FROM snapshot") fun snapshots(): List<SnapshotRow>

    @Upsert fun upsertEntries(rows: List<BagRow>)
    @Query("DELETE FROM bag WHERE id IN (:ids)") fun deleteEntries(ids: List<String>)
    @Upsert fun upsertTombstones(rows: List<TombstoneRow>)
    @Query("DELETE FROM tombstone WHERE id8 IN (:ids)") fun deleteTombstones(ids: List<String>)
    @Upsert fun upsertForwarded(rows: List<ForwardedRow>)
    @Query("DELETE FROM forwarded WHERE id IN (:ids)") fun deleteForwarded(ids: List<String>)
    @Upsert fun upsertSnapshots(rows: List<SnapshotRow>)
    @Query("DELETE FROM snapshot WHERE node IN (:nodes)") fun deleteSnapshots(nodes: List<String>)
}

@Database(entities = [BagRow::class, TombstoneRow::class, ForwardedRow::class, SnapshotRow::class], version = 1, exportSchema = false)
abstract class MeshDatabase : RoomDatabase() {
    abstract fun bag(): BagDao

    companion object {
        const val NAME = "iskra-mesh.db"

        fun open(context: Context, name: String? = NAME): MeshDatabase =
            (if (name == null) Room.inMemoryDatabaseBuilder(context, MeshDatabase::class.java)
            else Room.databaseBuilder(context, MeshDatabase::class.java, name))
                .build()
    }
}

class RoomBagStore(private val db: MeshDatabase) : BagStore {
    private val dao = db.bag()

    override fun load(): StoredBag = db.runInTransaction<StoredBag> {
        StoredBag(
            entries = dao.entries().map {
                StoredEntry(it.id, it.raw, it.prio, it.hops, it.via, it.receivedAt, it.expiresAt, it.own, it.trusted, it.holdUntil, it.deliveredAt)
            },
            tombstones = dao.tombstones().associate { it.id8 to it.until },
            forwarded = dao.forwarded().map { it.id to it.peer },
            snapshots = dao.snapshots().map { StoredSnapshot(it.node, it.gen, it.raw) },
        )
    }

    override fun apply(changes: BagChanges) = db.runInTransaction {
        // SQLite ma limit zmiennych w zapytaniu (999 na starszych Androidach): dzielimy listy
        changes.deletes.chunked(CHUNK).forEach(dao::deleteEntries)
        if (changes.upserts.isNotEmpty()) dao.upsertEntries(changes.upserts.map {
            BagRow(it.id, it.raw, it.prio, it.hops, it.via, it.receivedAt, it.expiresAt, it.own, it.trusted, it.holdUntil, it.deliveredAt)
        })
        changes.tombstoneDeletes.chunked(CHUNK).forEach(dao::deleteTombstones)
        if (changes.tombstoneUpserts.isNotEmpty()) dao.upsertTombstones(changes.tombstoneUpserts.map { (k, v) -> TombstoneRow(k, v) })
        changes.forwardedDeletes.chunked(CHUNK).forEach(dao::deleteForwarded)
        if (changes.forwardedAdds.isNotEmpty()) dao.upsertForwarded(changes.forwardedAdds.map { (id, peer) -> ForwardedRow(id, peer) })
        changes.snapshotDeletes.chunked(CHUNK).forEach(dao::deleteSnapshots)
        if (changes.snapshotUpserts.isNotEmpty()) dao.upsertSnapshots(changes.snapshotUpserts.map { SnapshotRow(it.node, it.gen, it.raw) })
    }

    private companion object {
        const val CHUNK = 500
    }
}
