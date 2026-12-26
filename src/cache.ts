import { openDB } from 'idb';
const dbp = openDB('geneabrasil', 1, {
  upgrade(d) { d.createObjectStore('kv'); }
});
export async function cacheGet<T>(key: string): Promise<T | undefined> { return (await dbp).get('kv', key); }
export async function cacheSet(key: string, value: unknown): Promise<void> { await (await dbp).put('kv', value, key); }
export async function apagarTudo(): Promise<void> { await (await dbp).clear('kv'); }
