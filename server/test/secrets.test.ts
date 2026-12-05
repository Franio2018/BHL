import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// W-K8: klucz węzła, keystore APK i *.pem poza repo.
describe('sekrety poza repo (W-K8)', () => {
  let files: string[] = [];
  try {
    files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n');
  } catch {
    files = [];
  }
  it.skipIf(files.length === 0)('git nie śledzi server/data/, *.pem, *.jks, *.keystore', () => {
    const bad = files.filter((f) => /^server\/data\/|\.pem$|\.jks$|\.keystore$|node\.key$/.test(f));
    expect(bad).toEqual([]);
  });
});
