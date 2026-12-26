import { openDB } from 'idb';
const dbp = openDB('geneabrasil', 1, {
  upgrade(d) { d.createObjectStore('kv'); }
});
export async function cacheGet<T>(key: string): Promise<T | undefined> { return (await dbp).get('kv', key); }
export async function cacheSet(key: string, value: unknown): Promise<void> { await (await dbp).put('kv', value, key); }
export async function apagarTudo(): Promise<void> { await (await dbp).clear('kv'); }

/** Cópia de tudo o que está neste navegador, menos o que se refaz sozinho. */
const MEUS = ['arvore', 'eu', 'fotos', 'historico', 'documentos', 'investigacoes', 'pesos'] as const;
export async function copiarTudo(): Promise<string> { return JSON.stringify({ geneabrasil: 1, quando: new Date().toISOString(), ...Object.fromEntries(await Promise.all(MEUS.map(async k => [k, await cacheGet(k)]))) }); }
