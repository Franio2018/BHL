// Lista zaufanych węzłów (seed/nodes.json): tylko klucze publiczne.

export type NodesFile = { nodes: { name: string; publicKey: string }[] };

export function trustedSet(file: NodesFile): Set<string> {
  return new Set(file.nodes.map((n) => n.publicKey.toLowerCase()));
}
