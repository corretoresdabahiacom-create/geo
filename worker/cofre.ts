import { type EstadoIa, IAS, type IdIa } from '../src/ias';
import { compativel, claude, type Motor } from './ia';
import { type D1, hoje } from './painel';

/** Chaves de IA cifradas com AES-GCM no D1. A chave mestra é o segredo COFRE: cópia do banco, sozinha, não abre nada. */
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))), deB64 = (t: string) => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function mestra(cofre: string) { return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cofre)), 'AES-GCM', false, ['encrypt', 'decrypt']); }
// O id entra como dado autenticado: trocar as linhas do banco de lugar invalida a chave.
export async function cifrar(cofre: string, id: string, texto: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id) }, await mestra(cofre), new TextEncoder().encode(texto)))}`; }
export async function decifrar(cofre: string, id: string, cifrado: string) { const [iv, t] = cifrado.split('.').map(deB64); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id) }, await mestra(cofre), t)); }

type Cofre = { DB: D1; COFRE?: string };
type Linha = { id: IdIa; chave: string; final: string; modelo: string; teto: number; ativa: number };
export type Pago = Motor & { teto: number; ve: boolean };
const motor = (id: IdIa, chave: string, modelo: string): Motor => id === 'claude' ? claude(chave, modelo) : compativel(id, IAS[id].base, chave, modelo);
const ORDEM = Object.keys(IAS) as IdIa[];

/** As IAs ligadas, na ordem de IAS: ChatGPT, Gemini, outras e, por último, Claude. */
export async function motoresPagos(env: Cofre): Promise<Pago[]> {
  if (!env.COFRE) return [];
  const { results } = await env.DB.prepare('SELECT * FROM ia WHERE ativa = 1').bind().all<Linha>(), l: Pago[] = [];
  for (const id of ORDEM) { const r = results.find(x => x.id === id); if (r) try { l.push({ ...motor(id, await decifrar(env.COFRE, id, r.chave), r.modelo), teto: r.teto, ve: IAS[id].ve }); } catch { console.error('cofre', id, 'chave não abre'); } }
  return l;
}
export async function listarIas(env: Cofre): Promise<EstadoIa[]> {
  const { results } = await env.DB.prepare('SELECT ia.id, final, modelo, teto, ativa, COALESCE(chamadas, 0) hoje, COALESCE(erros, 0) erros, COALESCE(entrada, 0) entrada, COALESCE(saida, 0) saida, mensagem FROM ia LEFT JOIN uso ON uso.fonte = ia.id AND uso.dia = ?').bind(hoje()).all<any>();
  return ORDEM.flatMap(id => results.filter(r => r.id === id)).map(r => ({ ...r, ativa: r.ativa === 1, mensagem: r.mensagem ?? undefined }));
}

/** Modelos que a chave alcança. Serve também para trocar sozinho um modelo aposentado pelo sucessor. */
async function modelos(id: IdIa, chave: string): Promise<string[]> {
  const r = await fetch(`${IAS[id].base}/models${id === 'claude' ? '?limit=100' : ''}`, { headers: id === 'claude' ? { 'x-api-key': chave, 'anthropic-version': '2023-06-01' } : { Authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  const d: any = r?.ok ? await r.json().catch(() => null) : null;
  return (Array.isArray(d?.data) ? d.data : []).map((m: any) => String(m?.id ?? '').replace(/^models\//, '')).filter(Boolean).slice(0, 600);
}
const teto = (v: unknown, padrao: number) => Number.isFinite(+(v as number)) && v !== undefined && v !== '' ? Math.max(1, Math.min(1000, Math.trunc(+(v as number)))) : padrao;

/** Guarda ou altera. Chave nova só entra depois de uma chamada real aceita pela empresa. */
export async function guardarIa(env: Cofre, b: { id?: unknown; chave?: unknown; modelo?: unknown; teto?: unknown; ativa?: unknown }): Promise<{ ok: boolean; erro?: string; modelo?: string; modelos?: string[]; ms?: number }> {
  const id = String(b.id) as IdIa; if (!Object.hasOwn(IAS, id)) return { ok: false, erro: 'IA desconhecida.' };
  if (!env.COFRE) return { ok: false, erro: 'O cofre ainda não foi criado. Rode "npm run painel" no computador.' };
  const antes = await env.DB.prepare('SELECT * FROM ia WHERE id = ?').bind(id).first<Linha>(), nova = typeof b.chave === 'string' ? b.chave.trim() : '';
  if (nova && !/^[\x21-\x7e]{16,400}$/.test(nova)) return { ok: false, erro: 'Isto não parece uma chave. Copie de novo, sem espaços.' };
  if (!nova && !antes) return { ok: false, erro: 'Cole a chave.' };
  let chave: string; try { chave = nova || await decifrar(env.COFRE, id, antes!.chave); } catch { return { ok: false, erro: 'O cofre mudou e esta chave não abre mais. Cole a chave de novo.' }; }
  const lista = await modelos(id, chave), pedido = String(b.modelo ?? antes?.modelo ?? '').trim();
  if (pedido && !/^[\w.:/@-]{2,120}$/.test(pedido)) return { ok: false, erro: 'Nome de modelo inválido.' };
  const modelo = !lista.length || lista.includes(pedido) ? pedido || IAS[id].modelo : lista.includes(IAS[id].modelo) ? IAS[id].modelo : lista.filter(m => IAS[id].prefere.test(m)).sort().pop() ?? lista[0];
  const t = Date.now(); let erro: string | undefined;
  try { await motor(id, chave, modelo).pedir('Responda só: ok', 'ok', undefined, undefined, 200); } catch (e) { erro = (e as Error).message; }
  // Sem crédito ou fora do ar, a chave é boa e fica guardada. Recusada, não.
  if (erro && nova && /recusada/.test(erro)) return { ok: false, erro };
  await env.DB.prepare('INSERT INTO ia (id, chave, final, modelo, teto, ativa, quando) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (id) DO UPDATE SET chave = ?2, final = ?3, modelo = ?4, teto = ?5, ativa = ?6, quando = ?7')
    .bind(id, nova ? await cifrar(env.COFRE, id, nova) : antes!.chave, nova ? nova.slice(-4) : antes!.final, modelo, teto(b.teto, antes?.teto ?? 50), b.ativa === undefined ? antes?.ativa ?? 1 : b.ativa === false ? 0 : 1, new Date().toISOString()).run();
  return { ok: !erro, erro, modelo, modelos: lista, ms: Date.now() - t };
}
export const apagarIa = (db: D1, id: string) => db.prepare('DELETE FROM ia WHERE id = ?').bind(id).run();
