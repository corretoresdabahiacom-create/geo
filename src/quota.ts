import { cacheGet, cacheSet } from './cache';
// Limites operacionais locais (abaixo das cotas Spark) por dispositivo/dia. Ajustar após medição.
export const LIMITS = { reads: 300, writes: 60 } as const;
type Day = { day: string; reads: number; writes: number };
const today = () => new Date().toISOString().slice(0, 10);
async function load(): Promise<Day> {
  const d = await cacheGet<Day>('quota');
  return d && d.day === today() ? d : { day: today(), reads: 0, writes: 0 };
}
export async function usage() { return load(); }
/** Registra consumo; retorna false (e não consome) se o limite local foi atingido. */
export async function consume(kind: 'reads' | 'writes', n = 1): Promise<boolean> {
  const d = await load();
  if (d[kind] + n > LIMITS[kind]) return false;
  d[kind] += n; await cacheSet('quota', d); return true;
}
