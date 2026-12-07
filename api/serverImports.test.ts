import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

// api/assess-leavers.ts reaches into src/lib. Vercel runs these files as native ES modules, where an import
// without a ".js" ending cannot be found ("ERR_MODULE_NOT_FOUND") and the whole function crashes on load.
// Vite and vitest do not care, so nothing else catches it before production. This walks every relative
// import reachable from the server entry files and requires the ending.

const ENTRIES = ['api/assess-leavers.ts'];

function relativeImports(source: string): string[] {
  const found: string[] = [];
  const re = /(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\s*['"](\.{1,2}\/[^'"]+)['"]/g;
  for (const m of source.matchAll(re)) found.push((m[1] ?? m[2])!);
  return found;
}

function walk(entry: string, seen = new Map<string, string[]>()): Map<string, string[]> {
  if (seen.has(entry)) return seen;
  const abs = resolve(process.cwd(), entry);
  const source = readFileSync(abs, 'utf8');
  // Comments (usage examples) and type-only imports do not exist when the server runs the file.
  const runtime = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/import\s+type\s[^;]*;/g, '').replace(/export\s+type\s[^;]*from[^;]*;/g, '');
  const specs = relativeImports(runtime);
  seen.set(entry, specs);
  for (const spec of specs) {
    const target = resolve(dirname(abs), spec).replace(process.cwd() + '/', '');
    const asSource = target.replace(/\.js$/, '.ts');
    for (const candidate of [asSource, target]) {
      try {
        readFileSync(resolve(process.cwd(), candidate));
        if (/\.(ts|js)$/.test(candidate)) walk(candidate, seen);
        break;
      } catch { /* try the next spelling */ }
    }
  }
  return seen;
}

describe('server entry files import with an explicit .js ending', () => {
  for (const entry of ENTRIES) {
    it(entry, () => {
      const graph = walk(entry);
      const bad: string[] = [];
      for (const [file, specs] of graph) {
        for (const spec of specs) if (!/\.(js|json)$/.test(spec)) bad.push(`${file}: ${spec}`);
      }
      expect(bad).toEqual([]);
      // The walk really reached the shared modules (guards against a regex that silently matches nothing).
      expect([...graph.keys()]).toContain('src/lib/leaverSweep.ts');
      expect([...graph.keys()]).toContain('src/lib/learnerProfileCore.ts');
    });
  }
});
