import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// W-K2: core/ nie importuje niczego z przeglądarki, Node ani Capacitora.
describe('czystość core/src (W-K2)', () => {
  const dir = new URL('../src/', import.meta.url);
  const files: string[] = [];
  const walk = (u: URL) => {
    for (const d of readdirSync(u, { withFileTypes: true })) {
      if (d.isDirectory()) walk(new URL(`${d.name}/`, u));
      else if (d.name.endsWith('.ts')) files.push(new URL(d.name, u).pathname);
    }
  };
  walk(dir);

  it.each(files)('%s', (f) => {
    const src = readFileSync(decodeURIComponent(f).replace(/^\/([A-Za-z]:)/, '$1'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]node:/);
    expect(src).not.toMatch(/from\s+['"]@capacitor\//);
    expect(src).not.toMatch(/\bwindow\.|\bdocument\.|\blocalStorage\b|\bprocess\.|\bBuffer\b/);
  });
});
