// Prawdziwa warstwa mesh za kontraktem UI `MeshApi` A3 (app/src/api/mesh.ts): torba w Dexie,
// sesje plotki przez wtyczkę Nearby i sync z węzłem. Zastępuje `FakeMesh` na telefonie.
import { toHex } from '@iskra/core';
import type { BagItem, Fix, LinkName, LinkState, MeshApi, MeshStatus, PermissionKind, PermissionsState, Role } from '../api/mesh.ts';
import { HOLD_MS, Mesh } from './mesh.ts';
import type { NearbyPermissions } from './nearby.ts';

const LOCATION = ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'];
const ROLE_KEY = 'iskra.role';
/** Węzeł „osiągalny”, jeśli ostatni udany sync był niedawno (sync co 5 s). */
const NODE_FRESH_MS = 20_000;

/** Zgody wtyczki Nearby → stan zgód w UI. `asked`: po prośbie brak zgody to odmowa. */
export function toPermissionsState(p: NearbyPermissions, asked = false): PermissionsState {
  const missing = new Set(p.missing);
  const lack = asked ? 'denied' : 'prompt';
  return {
    location: LOCATION.some((x) => missing.has(x)) ? lack : 'granted',
    nearby: p.missing.some((x) => !LOCATION.includes(x)) ? lack : 'granted',
  };
}

/**
 * Zgody poza Nearby (`notifications`, `battery`): wtyczka `Mesh` w Kotlinie (MeshPlugin.kt) już je obsługuje.
 * Na Androidzie < 13 zgody na powiadomienia nie ma i wtyczka zwraca „granted”.
 */
export type SystemPermissions = {
  checkPermissions(): Promise<PermissionsState>;
  requestPermissions(o: { kinds: PermissionKind[] }): Promise<PermissionsState>;
};

/** Zgody, o które pytamy wtyczkę `Mesh`, a nie `Nearby`. */
const SYSTEM_KINDS: readonly PermissionKind[] = ['notifications', 'battery'];

function pickSystem(p: Partial<PermissionsState>): Partial<PermissionsState> {
  const out: Partial<PermissionsState> = {};
  for (const k of SYSTEM_KINDS) if (p[k]) out[k] = p[k];
  return out;
}

export type MeshApiOptions = {
  fix?: () => Fix | undefined;
  battery?: () => number | undefined;
  now?: () => number;
  system?: SystemPermissions;
};

type Publishable = Parameters<MeshApi['publish']>[0]['type'];

export class TsMeshApi implements MeshApi {
  readonly mesh: Mesh;
  private readonly o: MeshApiOptions;
  private started = false;

  constructor(mesh: Mesh, o: MeshApiOptions = {}) {
    this.mesh = mesh;
    this.o = o;
  }

  private now(): number {
    return (this.o.now ?? Date.now)();
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    await this.mesh.start({ keepAwake: true });
  }

  async permissions(): Promise<PermissionsState> {
    return { ...toPermissionsState(await this.mesh.checkPermissions()), ...(await this.systemState()) };
  }

  /** Bez `kinds`: `nearby` i `location` (jak w DEMO). `sms` nie ma jeszcze wtyczki: zostaje bez zmian. */
  async requestPermissions(o?: { kinds: PermissionKind[] }): Promise<PermissionsState> {
    const kinds = o?.kinds ?? ['nearby', 'location'];
    const radio = kinds.includes('nearby') || kinds.includes('location');
    const base = radio ? toPermissionsState(await this.mesh.requestPermissions(), true) : toPermissionsState(await this.mesh.checkPermissions());
    const sys = kinds.filter((k) => SYSTEM_KINDS.includes(k));
    if (!sys.length || !this.o.system) return { ...base, ...(await this.systemState()) };
    // Kotlin odpowiada po zamknięciu okna systemu (także okna wyjątku z optymalizacji baterii).
    const s = pickSystem(await this.o.system.requestPermissions({ kinds: sys }));
    for (const k of sys) if (s[k] !== 'granted') s[k] = 'denied';
    return { ...base, ...s };
  }

  private async systemState(): Promise<Partial<PermissionsState>> {
    if (!this.o.system) return {};
    return pickSystem(await this.o.system.checkPermissions().catch(() => ({}) as PermissionsState));
  }

  async identity(): Promise<{ publicKey: string }> {
    return { publicKey: this.mesh.self };
  }

  /**
   * „Cofnij” (5 s) dla SOS i zgłoszeń. Dopisek do mojego wstrzymanego zgłoszenia (np. „Są ranni”)
   * czeka tyle samo, żeby po „Cofnij” nie wyszedł sam.
   */
  async publish(o: { type: Publishable; data: Record<string, unknown> }): Promise<{ id: string }> {
    const now = this.now();
    let holdMs = o.type === 'SOS' || o.type === 'HAZARD' ? HOLD_MS : 0;
    const ref = o.data.ref instanceof Uint8Array ? toHex(o.data.ref) : undefined;
    if (ref) {
      const r = await this.mesh.bag.get(ref);
      if (r?.own && r.holdUntil !== undefined && r.holdUntil > now) holdMs = Math.max(holdMs, r.holdUntil - now);
    }
    const item = await this.mesh.publish(o.type, o.data, { holdMs });
    return { id: item.id };
  }

  async cancel(o: { id: string }): Promise<{ ok: boolean }> {
    return { ok: await this.mesh.undo(o.id) };
  }

  async bag(): Promise<BagItem[]> {
    return (await this.mesh.bag.all()).map((e) => ({
      event: e.event,
      hops: e.hops,
      via: e.via,
      own: e.own,
      ...(e.deliveredAt !== undefined ? { deliveredAt: e.deliveredAt } : {}),
      ...(e.holdUntil !== undefined ? { holdUntil: e.holdUntil } : {}),
    }));
  }

  snapshots(): Promise<Uint8Array[]> {
    return this.mesh.bag.snapshots();
  }

  async status(): Promise<MeshStatus> {
    const s = this.mesh.status();
    const now = this.now();
    const reachable = s.node.lastOkAt !== undefined && now - s.node.lastOkAt < NODE_FRESH_MS;
    const meshState: LinkState = !s.running ? 'off' : s.neighbors.length ? 'working' : s.advertising || s.discovering ? 'idle' : 'error';
    const nodeState: LinkState = !s.running ? 'off' : reachable ? 'working' : s.node.lastError ? 'error' : 'idle';
    const links: { name: LinkName; state: LinkState; detail?: string }[] = [
      { name: 'mesh', state: meshState, detail: `${s.neighbors.length} połączonych, widzę ${s.found}` },
      { name: 'node', state: nodeState, detail: s.node.lastError ?? s.node.url },
    ];
    return {
      mode: 'active',
      peersNearby: s.neighbors.length,
      carrying: s.carrying,
      carryingSos: s.carryingSos,
      node: { reachable, ...(s.node.lastOkAt !== undefined ? { lastAckAt: s.node.lastOkAt } : {}) },
      links,
      counters: { ...this.mesh.counters },
    };
  }

  async setRole(o: { role: Role }): Promise<void> {
    try {
      globalThis.localStorage?.setItem(ROLE_KEY, o.role);
    } catch {
      /* bez localStorage: tylko do restartu */
    }
  }

  async lastFix(): Promise<Fix | undefined> {
    return this.o.fix?.();
  }

  async battery(): Promise<number | undefined> {
    return this.o.battery?.();
  }

  onChange(cb: (what: 'bag' | 'status') => void): () => void {
    const a = this.mesh.onChange(() => cb('bag'));
    const b = this.mesh.onStatus(() => cb('status'));
    return () => {
      a();
      b();
    };
  }
}

/**
 * `MeshApi` od razu, choć torba otwiera się asynchronicznie (IndexedDB): każde wywołanie czeka
 * na gotową implementację. Tak `app/src/api/index.ts` może eksportować `mesh` synchronicznie.
 */
export function lazyMeshApi(ready: Promise<MeshApi>): MeshApi {
  const call =
    <K extends keyof MeshApi>(k: K) =>
    (...args: Parameters<MeshApi[K]>) =>
      ready.then((m) => (m[k] as (...a: Parameters<MeshApi[K]>) => unknown)(...args));
  return {
    start: call('start') as MeshApi['start'],
    permissions: call('permissions') as MeshApi['permissions'],
    requestPermissions: call('requestPermissions') as MeshApi['requestPermissions'],
    identity: call('identity') as MeshApi['identity'],
    publish: call('publish') as MeshApi['publish'],
    cancel: call('cancel') as MeshApi['cancel'],
    bag: call('bag') as MeshApi['bag'],
    snapshots: call('snapshots') as MeshApi['snapshots'],
    status: call('status') as MeshApi['status'],
    setRole: call('setRole') as MeshApi['setRole'],
    lastFix: call('lastFix') as MeshApi['lastFix'],
    battery: call('battery') as MeshApi['battery'],
    onChange(cb) {
      let off: (() => void) | undefined;
      let dead = false;
      void ready.then((m) => {
        if (!dead) off = m.onChange(cb);
      });
      return () => {
        dead = true;
        off?.();
      };
    },
  };
}
