/// <reference types="vite/client" />
const files = import.meta.glob('../../src/core/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Every refusal the rules core can write, with each ${...} replaced by a sample value. */
export function coreRefusals(): string[] {
  const src = Object.values(files).join('\n');
  const plain = [...src.matchAll(/fail\('((?:[^'\\]|\\.)+)'\)/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
  const templ = [...src.matchAll(/fail\(`([^`]+)`\)/g)].map((m) => m[1]!.replace(/\$\{[^}]+\}/g, 'X7'));
  const gcKey = Object.keys(files).find((k) => k.endsWith('/core/GameCore.ts'))!;
  const gc = files[gcKey]!;
  const refuse = gc.slice(gc.indexOf('refuse('));
  const fromRefuse = [...refuse.matchAll(/return '([^']+\.)';/g)].map((m) => m[1]!);
  return [...new Set([...plain, ...templ, ...fromRefuse])];
}
