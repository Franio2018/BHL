// Wejście dla UI (A3): `const mesh = await getMesh()`. Jedna instancja na aplikację.
// Kontrakt: app/src/mesh/README.md.
import { Mesh, type MeshOptions } from './mesh.ts';

export { Mesh, HOLD_MS, DEFAULT_NODE_URL, toBagItem } from './mesh.ts';
export type { BagItem, MeshStatus, Neighbor, MeshOptions } from './mesh.ts';
export type { NearbyPermissions } from './nearby.ts';
export type { NodeSyncState, SyncReport } from './sync.ts';

let instance: Promise<Mesh> | undefined;

/** Otwiera torbę i tożsamość (raz). Radio startuje dopiero `mesh.start()` po ekranie zgód. */
export function getMesh(o?: MeshOptions): Promise<Mesh> {
  instance ??= Mesh.open(o);
  return instance;
}
