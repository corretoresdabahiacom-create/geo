// IAs, cofre e vigia das fontes. As empresas são imitadas no formato da documentação de cada uma; pessoas e chaves são fictícias.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../../worker/index';
import { cifrar, decifrar } from '../../worker/cofre';
import { divergencias, lerParecer } from '../../worker/conselho';
import { CONECTORES } from '../../worker/conectores';
import { ACERVOS } from '../../src/acervos';
import { avaliarFonte, formaDe, vigiarFontes } from '../../worker/vigia';
import type { EtapaAnalise } from '../../src/ias';
import { bancoReal } from './d1';

const SITE = 'https://geneabrasil.test', livre = { limit: async () => ({ success: true }) }, CHAVE = 'chave-ficticia-de-teste-1234', ctx = { waitUntil: (p: Promise<unknown>) => { p.catch(() => {}); } };
const env = (x: Partial<Env> = {}) => ({ AI: { run: vi.fn(async () => ({ response: JSON.stringify({ resumo: 'gratuita', itens: [{ n: 1, relacao: 'possível', porque: 'nome' }] }) })) }, DB: bancoReal(), LIMITE_BUSCA: livre, LIMITE_IA: livre, LIMITE_FONTE: livre, LIMITE_ADMIN: livre, LIMITE_IA_DIA: '400', COFRE: 'cofre-de-teste', ...x }) as Env & { DB: ReturnType<typeof bancoReal> };
/** Sessão aberta direto no banco: o login tem testes próprios em ataques.test.ts. */
async function admin(e: ReturnType<typeof env>) { const t = 'ab'.repeat(32), id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join(''); e.DB.sql.prepare('INSERT INTO sessao VALUES (?, ?, ?, ?)').run(id, 'a', '2999', 'teste'); return { Cookie: `__Host-painel=${t}` }; }
const post = (rota: string, e: Env, corpo: unknown, h: Record<string, string> = {}) => worker.fetch(new Request(`${SITE}/api/${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(corpo) }), e, ctx);
const linhas = async (r: Response) => (await r.text()).trim().split('\n').map(l => JSON.parse(l) as EtapaAnalise);

type Pedido = { url: string; corpo: any; h: Record<string, string> }; let pedidos: Pedido[] = [];
type Falso = (p: Pedido) => unknown | Response;
const texto = (p: Pedido) => JSON.stringify(p.corpo?.messages ?? ''), quem = (u: string) => u.includes('openai.com') ? 'openai' : u.includes('googleapis') ? 'gemini' : u.includes('anthropic') ? 'claude' : u.includes('mistral') ? 'mistral' : 'outra';
function empresas(f: Partial<Record<string, Falso>>, modelos: Record<string, string[]> = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, o: any = {}) => {
    const p = { url, corpo: o.body ? JSON.parse(o.body) : null, h: o.headers ?? {} }, q = quem(url); if (/\/models/.test(url)) return Response.json({ data: (modelos[q] ?? []).map(id => ({ id })) });
    pedidos.push(p); const r = await (f[q] ?? (() => 'ok'))(p); if (r instanceof Response) return r; const t = typeof r === 'string' ? r : JSON.stringify(r);
    return Response.json(q === 'claude' ? { content: [{ type: 'text', text: t }], usage: { input_tokens: 10, output_tokens: 5 } } : { choices: [{ message: { content: t } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
  }));
}
const guardar = async (e: Env, h: Record<string, string>, ...ids: string[]) => { for (const id of ids) expect(await (await post('admin', e, { acao: 'ia_guardar', id, chave: `${CHAVE}-${id}` }, h)).json()).toMatchObject({ ok: true }); pedidos = []; };
beforeEach(() => { pedidos = []; vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

const ITENS = [{ titulo: 'Atto di nascita: Giovanni Modello', data: '12/03/1862', local: 'Treviso' }, { titulo: 'Lista de passageiros: Giovanni Modello, 26 anos', data: '1888', local: 'Santos' }, { titulo: 'João Modelo, óbito', data: '1700' }];
const analise = async (e: Env, h = {}) => linhas(await post('analisar', e, { alvo: 'João Modelo, nascido por volta de 1862', itens: ITENS }, h));
const par = (n: number, relacao: string, porque = 'nome e idade', x = {}) => ({ resumo: `vi ${n}`, itens: [{ n, relacao, porque }], buscas: [], cuidados: [], ...x });

describe('cofre das chaves', () => {
  it('a chave fica cifrada e não volta na resposta, na lista nem na auditoria', async () => {
    const e = env(), h = await admin(e); empresas({}); const r = await (await post('admin', e, { acao: 'ia_guardar', id: 'openai', chave: CHAVE }, h)).text(), l = await (await post('admin', e, { acao: 'ias' }, h)).text();
    const banco = JSON.stringify(['ia', 'auditoria', 'uso'].map(t => e.DB.sql.prepare(`SELECT * FROM ${t}`).all())); for (const x of [r, l, banco]) expect(x).not.toContain('chave-ficticia'); expect(l).toContain('"final":"1234"');
  });
  it('sem a chave mestra, com outra, ou trocada de linha, não abre', async () => {
    const c = await cifrar('mestra', 'openai', CHAVE); expect(await decifrar('mestra', 'openai', c)).toBe(CHAVE); await expect(decifrar('outra', 'openai', c)).rejects.toThrow(); await expect(decifrar('mestra', 'gemini', c)).rejects.toThrow(); expect(await cifrar('mestra', 'openai', CHAVE)).not.toBe(c);
    const e = env({ COFRE: undefined }), h = await admin(e); empresas({}); expect(await (await post('admin', e, { acao: 'ia_guardar', id: 'openai', chave: CHAVE }, h)).json()).toMatchObject({ ok: false, erro: expect.stringContaining('cofre') });
  });
  it('visitante não lista, não guarda, não apaga', async () => { const e = env(); for (const acao of ['ias', 'ia_guardar', 'ia_apagar', 'verificar_fontes', 'aceitar_mudanca']) expect((await post('admin', e, { acao, id: 'openai', chave: CHAVE })).status).toBe(401); });
  it('chave recusada não é guardada e a mensagem da empresa não vaza; sem crédito é guardada com aviso', async () => {
    const e = env(), h = await admin(e), eco = () => Response.json({ error: { message: `Incorrect API key provided: ${CHAVE}` } }, { status: 401 }); empresas({ openai: eco, gemini: () => Response.json([{ error: { message: 'Please pass a valid API key' } }], { status: 400 }), mistral: () => Response.json({}, { status: 429 }) });
    for (const id of ['openai', 'gemini']) { const t = await (await post('admin', e, { acao: 'ia_guardar', id, chave: CHAVE }, h)).text(); expect(t).toContain('chave recusada'); expect(t).not.toContain(CHAVE); }
    expect(await (await post('admin', e, { acao: 'ia_guardar', id: 'mistral', chave: CHAVE }, h)).json()).toMatchObject({ ok: false, erro: expect.stringContaining('crédito') }); expect(e.DB.sql.prepare('SELECT id FROM ia').all().map((x: any) => x.id)).toEqual(['mistral']);
    for (const b of [{ id: 'nenhuma', chave: CHAVE }, { id: '__proto__', chave: CHAVE }, { id: 'openai', chave: 'curta' }, { id: 'openai', chave: 'com espaço no meio da chave' }, { id: 'openai' }, { id: 'mistral', modelo: '../x y' }]) expect(await (await post('admin', e, { acao: 'ia_guardar', ...b }, h)).json()).toMatchObject({ ok: false });
  });
  it('modelo aposentado é trocado pelo sucessor que a chave alcança', async () => {
    const e = env(), h = await admin(e); empresas({}, { gemini: ['models/gemini-9.1-flash', 'models/gemini-embedding-2', 'models/gemini-8.0-flash'], openai: ['gpt-6-luna', 'gpt-6.3-astra'] });
    expect(await (await post('admin', e, { acao: 'ia_guardar', id: 'gemini', chave: CHAVE }, h)).json()).toMatchObject({ ok: true, modelo: 'gemini-9.1-flash' }); expect(await (await post('admin', e, { acao: 'ia_guardar', id: 'openai', chave: CHAVE, modelo: 'gpt-6.3-astra', teto: 7 }, h)).json()).toMatchObject({ modelo: 'gpt-6.3-astra' });
    expect((await (await post('admin', e, { acao: 'ias' }, h)).json() as any).ias.map((i: any) => [i.id, i.teto])).toEqual([['openai', 7], ['gemini', 50]]);
  });
});

describe('ChatGPT, Gemini e outras trabalham, Claude confere', () => {
  it('ordem, formato de cada empresa, e o Claude recebe o trabalho das outras com os registros', async () => {
    const e = env(), h = await admin(e); empresas({}); await guardar(e, h, 'claude', 'mistral', 'gemini', 'openai');
    empresas({ openai: () => par(1, 'provavel', 'nascido em 1862 em Treviso'), gemini: () => par(3, 'provavel', 'mesmo nome'), mistral: () => '```json\n' + JSON.stringify(par(2, 'possível')) + '\n```',
      claude: () => ({ ...par(1, 'provavel', 'nascimento em 1862'), itens: [{ n: 1, relacao: 'provavel', porque: 'nascimento em 1862' }, { n: 3, relacao: 'improvavel', porque: 'óbito de 1700, antes do nascimento' }], buscas: [{ nome: 'João', sobrenome: 'Modelo', de: '1858', ate: 'x', pais: 'BR', motivo: 'casamento' }], conferencias: [{ ia: 'openai', confiavel: true, observacao: 'certo' }, { ia: 'gemini', confiavel: 'false', observacao: 'aceitou um homônimo de 1700' }, { ia: 'inventada', confiavel: true }] }) });
    const l = await analise(e, h); expect(l[0]).toEqual({ etapa: 'inicio', ias: ['openai', 'gemini', 'mistral'], conferente: 'claude' });
    expect(pedidos.map(p => quem(p.url))).toEqual(['openai', 'gemini', 'mistral', 'claude']);
    expect(pedidos[0]).toMatchObject({ url: 'https://api.openai.com/v1/chat/completions', h: { Authorization: `Bearer ${CHAVE}-openai` }, corpo: { model: 'gpt-6-luna', max_completion_tokens: 8000 } }); expect(pedidos[1]).toMatchObject({ url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', corpo: { model: 'gemini-3.8-flash', max_tokens: 8000 } });
    expect(texto(pedidos[3])).toContain('mesmo nome'); expect(texto(pedidos[3])).toContain('Treviso'); expect(texto(pedidos[0])).not.toContain('mesmo nome');
    const f = l.at(-1) as Extract<EtapaAnalise, { etapa: 'final' }>; expect(f).toMatchObject({ etapa: 'final', por: 'claude', conferencias: [{ ia: 'openai', confiavel: true }, { ia: 'gemini', confiavel: false }] }); expect(f.parecer.itens.map(i => i.relacao)).toEqual(['provavel', 'improvavel']); expect(f.parecer.buscas[0]).toMatchObject({ de: '1858', ate: '', pais: 'BR' });
  });
  it('uma IA fora do ar não para as outras; sem o Claude vale a maioria, com a divergência à mostra', async () => {
    const e = env(), h = await admin(e); empresas({}); await guardar(e, h, 'openai', 'gemini', 'mistral', 'claude');
    empresas({ openai: () => new Response('erro', { status: 503 }), gemini: () => par(1, 'provavel'), mistral: () => par(1, 'improvavel'), claude: () => new Response('{}', { status: 500 }) });
    const l = await analise(e, h), f = l.at(-1) as any; expect(l.find((x: any) => x.ia === 'openai')).toMatchObject({ erro: 'ChatGPT: fora do ar agora' }); expect(f).toMatchObject({ por: 'maioria', erro: expect.stringContaining('não conferiu') }); expect(f.parecer.cuidados[0]).toContain('discordam');
  });
  it('só o Claude: ele analisa; nenhuma responde: aviso claro; visitante: só a gratuita', async () => {
    const e = env(), h = await admin(e); empresas({ claude: () => par(2, 'possivel') }); await guardar(e, h, 'claude'); expect((await analise(e, h)).at(-1)).toMatchObject({ etapa: 'final', por: 'claude' });
    pedidos = []; expect((await analise(e)).at(-1)).toMatchObject({ etapa: 'final', por: 'workersai' }); expect(pedidos).toHaveLength(0);
    empresas({ claude: () => 'não sei' }); expect((await analise(e, h)).at(-1)).toMatchObject({ etapa: 'falha' });
  });
  it('teto diário por IA vale mesmo com pedidos simultâneos', async () => {
    const e = env(), h = await admin(e); empresas({ openai: () => par(1, 'possivel') }); await post('admin', e, { acao: 'ia_guardar', id: 'openai', chave: CHAVE, teto: 3 }, h); pedidos = [];
    const r = await Promise.all(Array.from({ length: 20 }, () => analise(e, h))); expect(pedidos).toHaveLength(3); expect(r.filter(l => l.at(-1)!.etapa === 'final')).toHaveLength(3);
  });
  it('registro inexistente, repetido ou resposta malformada some; ano inventado vira aviso', () => {
    const p = lerParecer({ resumo: 'Casou em 1899.', itens: [{ n: 1, relacao: 'Provável', porque: 'a' }, { n: 1, relacao: 'possivel' }, { n: 9, relacao: 'provavel' }, { n: 2, relacao: 'certeza' }, null], buscas: [{ nome: '<b>', sobrenome: '' }, { sobrenome: 'Modelo', pais: 'XX' }], cuidados: 'texto' }, 'nascido em 1862', 3);
    expect(p.itens).toEqual([{ n: 1, relacao: 'provavel', porque: 'a' }]); expect(p.cuidados[0]).toContain('1899'); expect(p.buscas.at(-1)).toMatchObject({ sobrenome: 'Modelo', pais: '' }); expect(lerParecer(null, '', 3)).toEqual({ resumo: '', itens: [], buscas: [], cuidados: [] });
  });
  it('leitura de documento: cada uma lê a imagem, o Claude confere e as divergências ficam em destaque', async () => {
    const doc = (nome: string, data: string) => ({ tipo: 'batismo', confianca: 'alta', data, pessoas: [{ nome, papel: 'principal' }] }), imagem = 'data:image/jpeg;base64,/9j/AAAA', e = env(), h = await admin(e); empresas({}); await guardar(e, h, 'openai', 'gemini', 'deepseek', 'claude');
    empresas({ openai: () => doc('Ana Lima', '01/02/1890'), gemini: () => doc('Anna Lima', '07/02/1890'), claude: () => doc('Anna Lima', '01/02/1890') });
    const t = await (await post('transcrever', e, { imagem }, h)).json() as any; expect(t).toMatchObject({ motor: 'ChatGPT e Gemini, conferido por Claude', evento: { data: '01/02/1890' } }); expect(t.duvidas).toHaveLength(2); expect(t.duvidas[0]).toContain('07/02/1890');
    expect(pedidos.map(p => quem(p.url))).toEqual(['openai', 'gemini', 'claude']); expect(texto(pedidos[0])).toContain('image_url'); expect(texto(pedidos[2])).toContain('07/02/1890'); expect(divergencias([])).toEqual([]);
  });
  it('sem alvo ou com entrada hostil', async () => { const e = env(); expect((await post('analisar', e, { alvo: '' })).status).toBe(400); expect((await post('analisar', e, { alvo: { a: 1 }, itens: 'x' })).status).toBe(400); expect((await post('analisar', e, { alvo: 'Ana Teste', itens: [null, { titulo: 5 }, { titulo: 'x'.repeat(9999) }] })).status).toBe(200); });
});

describe('vigia das fontes', () => {
  const T = '2026-01-01T00:00:00.000Z', passo = (a: any, r: any) => avaliarFonte('gnd', a, r, T);
  it('mudança de formato, parada confirmada e volta são anotadas; falha isolada não', () => {
    const a = passo(undefined, { forma: 'data,titulo,url' }); expect(a.mudanca).toBeUndefined(); expect(a.linha.estado).toBe('ok');
    const b = passo(a.linha, { forma: 'titulo,url' }); expect(b.linha).toMatchObject({ estado: 'mudou', forma: 'data,titulo,url' }); expect(b.mudanca).toContain('data'); expect(passo(b.linha, { forma: 'titulo,url' }).mudanca).toBeUndefined(); expect(passo(b.linha, { forma: 'data,titulo,url' }).mudanca).toContain('Voltou');
    let f = passo(a.linha, { erro: 'HTTP 503' }); expect(f.mudanca).toBeUndefined(); f = passo(f.linha, { erro: 'HTTP 503' }); f = passo(f.linha, { erro: 'HTTP 503' }); expect(f.mudanca).toContain('Parou'); expect(f.linha.falhas).toBe(3); expect(passo(f.linha, { erro: 'HTTP 503' }).mudanca).toBeUndefined(); expect(passo(f.linha, { forma: 'data,titulo,url' }).mudanca).toBe('Voltou a responder');
    expect(passo(a.linha, { forma: '' }).mudanca).toContain('sem resultados'); expect(formaDe({ registros: [{ titulo: 'a', url: 'b' }, { titulo: 'c', url: 'd', data: '1' }, { titulo: 'c', url: 'd' }] as any })).toBe('titulo,url');
  });
  it('a verificação periódica consulta todas, inclusive acervos, sem cache, e nunca exclui nem desliga', async () => {
    const e = env(), urls: any[] = [], total = CONECTORES.length, links = ACERVOS.length; vi.stubGlobal('fetch', async (u: string, o: any) => { urls.push([u, o]); return new Response('', { status: 503 }); });
    for (let i = 0; i < 24; i++) await vigiarFontes(e, i * 216e5); expect(CONECTORES).toHaveLength(total); expect(ACERVOS).toHaveLength(links); expect(e.DB.sql.prepare('SELECT COUNT(*) n FROM ajuste').get().n).toBe(0);
    expect(e.DB.sql.prepare("SELECT COUNT(*) n FROM vigia WHERE fonte LIKE 'link:%'").get().n).toBe(links); expect(urls.some(([, o]) => o?.cf)).toBe(false); expect(e.DB.sql.prepare("SELECT COUNT(*) n FROM mudanca WHERE fonte = 'gnd'").get().n).toBe(1);
    const d = await (await worker.fetch(new Request(`${SITE}/api/fontes`), e, ctx)).json() as any; expect(d.fontes.filter((f: any) => f.id !== 'workersai')).toHaveLength(total); expect(d.vigia.find((v: any) => v.fonte === 'gnd').falhas).toBe(24);
  });
  it('fonte parada continua na busca, mas não segura a resposta', async () => {
    const e = env(); e.DB.sql.exec("INSERT INTO vigia VALUES ('gnd', 'falhou', 'a', 'b', 5, '', 'x')"); vi.stubGlobal('fetch', (u: string, o: any) => u.includes('lobid') ? new Promise((_, nao) => o.signal.addEventListener('abort', () => nao(new Error('prazo')))) : Promise.resolve(new Response('', { status: 404 })));
    const t = Date.now(), r = await (await worker.fetch(new Request(`${SITE}/api/buscar?sobrenome=Lima`), e, ctx)).text(); expect(Date.now() - t).toBeLessThan(4000); expect(r).toContain('"fonte":"gnd"');
  });
  it('aceitar a mudança adota o novo formato', async () => { const e = env(), h = await admin(e); e.DB.sql.exec("INSERT INTO vigia VALUES ('gnd', 'mudou', 'a', 'b', 0, 'data,titulo', 'x')"); await post('admin', e, { acao: 'aceitar_mudanca', fonte: 'gnd' }, h); expect(e.DB.sql.prepare('SELECT estado, forma FROM vigia').get()).toEqual({ estado: 'ok', forma: '' }); });
});
