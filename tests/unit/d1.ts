import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/** D1 de mentira sobre SQLite de verdade, com as migrações reais: consultas, travas e gatilhos são exercitados. */
export function bancoReal() {
  const db = new DatabaseSync(':memory:'); for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'));
  const prepare = (sql: string) => { const com = (v: any[]): any => ({ bind: (...x: any[]) => com(x), all: async () => ({ results: db.prepare(sql).all(...v) }), first: async () => db.prepare(sql).get(...v) ?? null, run: async () => db.prepare(sql).run(...v) }); return com([]); };
  return { prepare, batch: async (l: any[]) => { for (const s of l) await s.run(); }, sql: db } as any;
}
