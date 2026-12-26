import type { EstadoFonte } from '../src/tipos';
import { CONECTORES, type Medida } from './conectores';
import type { Segredos } from './conectores/base';

type Consulta1 = { bind(...v: unknown[]): Consulta1; all<T>(): Promise<{ results: T[] }>; first<T>(): Promise<T | null>; run(): Promise<unknown> };
export type D1 = { prepare(sql: string): Consulta1; batch(l: Consulta1[]): Promise<unknown> };
const hoje = () => new Date().toISOString().slice(0, 10);

export const anotarUso = (db: D1, fonte: string, m: Medida & { entrada?: number; saida?: number }) => db.prepare(
  `INSERT INTO uso (fonte, dia, chamadas, erros, ms, entrada, saida, ultimo_ok, ultimo_erro, mensagem) VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
   ON CONFLICT (fonte, dia) DO UPDATE SET chamadas = chamadas + 1, erros = erros + ?3, ms = ms + ?4, entrada = entrada + ?5, saida = saida + ?6,
   ultimo_ok = COALESCE(?7, ultimo_ok), ultimo_erro = COALESCE(?8, ultimo_erro), mensagem = COALESCE(?9, mensagem)`
).bind(fonte, hoje(), m.erro ? 1 : 0, m.ms, m.entrada ?? 0, m.saida ?? 0, m.erro ? null : new Date().toISOString(), m.erro ? new Date().toISOString() : null, m.erro?.slice(0, 200) ?? null);

export async function lerAjustes(db: D1) {
  const { results } = await db.prepare('SELECT fonte, ativa, prioridade FROM ajuste').all<{ fonte: string; ativa: number; prioridade: number }>();
  return new Map(results.map(r => [r.fonte, { ativa: r.ativa === 1, prioridade: r.prioridade }]));
}
export const chamadasHoje = async (db: D1, fonte: string) => (await db.prepare('SELECT chamadas FROM uso WHERE fonte = ? AND dia = ?').bind(fonte, hoje()).first<{ chamadas: number }>())?.chamadas ?? 0;

const IA: Pick<EstadoFonte, 'id' | 'nome' | 'instituicao' | 'dados' | 'limite' | 'docs' | 'segredo'>[] = [
  { id: 'workersai', nome: 'IA gratuita', instituicao: 'Cloudflare Workers AI', dados: 'Leitura de documentos e orientação, para todos os visitantes', limite: '10.000 neurons por dia', docs: 'https://developers.cloudflare.com/workers-ai/platform/pricing/' },
  { id: 'claude', nome: 'Claude', instituicao: 'Anthropic', dados: 'Leitura de documentos e orientação, só para quem administra', limite: 'Teto diário em LIMITE_CLAUDE_DIA', docs: 'https://platform.claude.com/docs', segredo: 'ANTHROPIC_API_KEY' }
];
/** Saúde medida em chamadas reais dos últimos 7 dias. Ter chave cadastrada não conta como funcionar. */
export async function estadoDasFontes(db: D1, s: Segredos, admin: boolean): Promise<EstadoFonte[]> {
  const desde = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10);
  const [{ results }, ajustes] = await Promise.all([db.prepare(
    `SELECT fonte, SUM(chamadas) chamadas, SUM(erros) erros, SUM(ms) ms, SUM(entrada) entrada, SUM(saida) saida, MAX(ultimo_ok) ok, MAX(ultimo_erro) erro,
     (SELECT mensagem FROM uso u2 WHERE u2.fonte = uso.fonte AND mensagem IS NOT NULL ORDER BY ultimo_erro DESC LIMIT 1) mensagem FROM uso WHERE dia >= ? GROUP BY fonte`).bind(desde).all<any>(), lerAjustes(db)]);
  const uso = new Map(results.map(r => [r.fonte, r]));
  return [...CONECTORES.map(({ id, nome, instituicao, paises, dados, limite, docs, segredo }) => ({ id, nome, instituicao, paises, dados, limite, docs, segredo })), ...IA.map(x => ({ ...x, paises: [] }))].map(c => {
    const u = uso.get(c.id), a = ajustes.get(c.id);
    return { ...c, temChave: !c.segredo || !!s[c.segredo as keyof Segredos], ativa: a?.ativa ?? true, prioridade: a?.prioridade ?? 0, chamadas: u?.chamadas ?? 0, erros: u?.erros ?? 0, ms: u?.chamadas ? Math.round(u.ms / u.chamadas) : 0,
      entrada: admin ? u?.entrada ?? 0 : 0, saida: admin ? u?.saida ?? 0 : 0, ultimoOk: u?.ok ?? undefined, ultimoErro: u?.erro ?? undefined, mensagem: admin ? u?.mensagem ?? undefined : undefined };
  });
}

/** Compara resumos SHA-256 para não revelar a senha pelo tempo de resposta. */
export async function ehAdmin(req: Request, senha?: string): Promise<boolean> {
  const dada = req.headers.get('X-Admin'); if (!senha || !dada) return false;
  const [a, b] = await Promise.all([dada, senha].map(async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))));
  return a.reduce((dif, x, i) => dif | (x ^ b[i]), 0) === 0;
}
