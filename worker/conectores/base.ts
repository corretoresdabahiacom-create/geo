import type { Censo, Consulta, Ficha, Natureza, Pais, Registro } from '../../src/tipos';

export type Segredos = Partial<Record<'EUROPEANA_KEY' | 'DPLA_KEY' | 'NARA_KEY' | 'FAMILYSEARCH_KEY' | 'ADMIN_TOKEN' | 'ADMIN_EMAIL' | 'COFRE', string>>;
/** `sobrenomes` inclui o digitado e, se a pessoa pediu, outras grafias. */
export type Pedido = Consulta & { sobrenomes: string[]; ip: string };
export type Saida = { registros?: Registro[]; censo?: Censo[] };
/** Contrato de cada fonte. Para acrescentar uma, crie o objeto e inclua em index.ts. */
export type Conector = {
  id: string; nome: string; instituicao: string; paises: Pais[]; dados: string; limite: string; docs: string; natureza: Natureza;
  segredo?: keyof Segredos; prova: Partial<Consulta>; aceita?(c: Consulta): boolean; buscar(p: Pedido, s: Segredos): Promise<Saida>;
};

export class ErroFonte extends Error { constructor(public status: number, m: string) { super(m); } }
const UA = 'GeneaBrasilAI/2.0 (https://geoneologia.corretoresdabahia-com.workers.dev)';

// shortcut: vale para o processo inteiro; uma busca de visitante no mesmo instante também sai sem cache, o que não a prejudica.
let semCache = 0;
/** Faz as consultas de `f` direto na fonte. A vigia e o teste do painel precisam da resposta de agora, não da de ontem. */
export async function fresco<T>(f: () => Promise<T>): Promise<T> { semCache++; try { return await f(); } finally { semCache--; } }
/** Busca JSON com cache de um dia, prazo curto e uma nova tentativa quando a falha é do servidor. */
export async function json(url: string, init: RequestInit = {}, prazo = 9000): Promise<any> {
  const pedir = () => fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(prazo),
    ...(init.method || semCache ? {} : { cf: { cacheTtlByStatus: { '200-299': 86400, '404': 3600, '500-599': 0 }, cacheEverything: true } }) } as RequestInit);
  let r = await pedir();
  if (r.status >= 500) { await r.body?.cancel(); r = await pedir(); }
  if (r.status === 404) return null;
  if (!r.ok) throw new ErroFonte(r.status, r.status === 429 ? 'Limite de uso da fonte atingido' : r.status === 401 || r.status === 403 ? 'Acesso recusado pela fonte' : `HTTP ${r.status}`);
  if (!(r.headers.get('Content-Type') ?? '').includes('json')) throw new ErroFonte(r.status, 'A fonte respondeu uma página, não dados');
  // A mensagem original do erro traria um pedaço da resposta, com nomes de pessoas.
  return r.json().catch(() => { throw new ErroFonte(r.status, 'A fonte respondeu em formato inválido'); });
}
export const curto = (v: unknown, n = 160) => { const s = [v].flat().filter(Boolean).join('; ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
export const nomeCompleto = (c: Consulta) => `${c.nome} ${c.sobrenome}`.trim();

const ano = (d?: string) => { const m = /(?<!\d)(\d{4})(?!\d)/.exec(d ?? ''); return m ? +m[1] : undefined; };
/**
 * LGPD: sem óbito conhecido e nascida há menos de 110 anos (ou sem data nenhuma), a pessoa pode estar viva
 * e não é mostrada. Um evento com mais de 110 anos, como casamento, também basta para liberar.
 */
export function podeEstarViva(f: Ficha, data?: string, hoje = new Date().getFullYear()): boolean {
  if (f.obito || f.sepultamento) return false;
  const a = [f.nascimento, f.casamento, data].map(ano).filter(x => x !== undefined);
  return !a.length || Math.min(...a) > hoje - 110;
}
