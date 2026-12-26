import { CAMPOS_CONSULTA, type Consulta } from '../src/tipos';
import { buscarEmTodas, CONECTORES, limpar, type Medida, pedido } from './conectores';
import { json, type Segredos } from './conectores/base';
import { claude, gratuita, type Modelo, orientar, testarClaude, transcrever } from './ia';
import { anotarUso, chamadasHoje, type D1, ehAdmin, estadoDasFontes, lerAjustes } from './painel';

type Limite = { limit(o: { key: string }): Promise<{ success: boolean }> };
export type Env = Segredos & { AI: Modelo; DB: D1; LIMITE_BUSCA: Limite; LIMITE_IA: Limite; LIMITE_FONTE: Limite; LIMITE_CLAUDE_DIA?: string; MODELO_CLAUDE?: string };
type Contexto = { waitUntil(p: Promise<unknown>): void };

const MAX_CORPO = 4_000_000;
const responder = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const erro = (status: number, mensagem: string) => responder({ erro: mensagem }, status);

/** Lê o corpo sem confiar no Content-Length, parando ao passar do limite. */
async function corpo(req: Request): Promise<any> {
  let total = 0; const partes: Uint8Array[] = [];
  const leitor = req.body?.getReader();
  for (let p = await leitor?.read(); p && !p.done; p = await leitor!.read()) {
    if ((total += p.value.length) > MAX_CORPO) { await leitor!.cancel(); return null; }
    partes.push(p.value);
  }
  try { return JSON.parse(await new Blob(partes as BlobPart[]).text()) ?? {}; } catch { return {}; }
}

async function buscar(url: URL, env: Env, ctx: Contexto, ip: string): Promise<Response> {
  const c = Object.fromEntries(CAMPOS_CONSULTA.map(k => [k, (url.searchParams.get(k) ?? '').trim().slice(0, 80)])) as Consulta;
  if (!/\p{L}{2}/u.test(c.nome + c.sobrenome)) return erro(400, 'Informe ao menos um nome ou sobrenome.');
  if (![c.de, c.ate, c.casamento, c.obito].every(a => /^(\d{4})?$/.test(a))) return erro(400, 'Os anos devem ter quatro algarismos.');
  if (!(await env.LIMITE_BUSCA.limit({ key: ip })).success) return erro(429, 'Muitas buscas seguidas. Espere um minuto.');
  // Sem o banco de ajustes a busca continua, com todas as fontes ligadas.
  const ajustes = await lerAjustes(env.DB).catch(e => { console.error('ajustes', e); return new Map(); });
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(), w = writable.getWriter(), enc = new TextEncoder(), medidas: [string, Medida][] = [];
  ctx.waitUntil((async () => {
    await buscarEmTodas(pedido(c, ip), env, ajustes, async id => (await env.LIMITE_FONTE.limit({ key: id })).success,
      e => { w.write(enc.encode(JSON.stringify(e) + '\n')).catch(() => {}); }, (id, m) => medidas.push([id, m]));
    await w.close().catch(() => {});
    if (medidas.length) await env.DB.batch(medidas.map(([id, m]) => anotarUso(env.DB, id, m) as any)).catch(e => console.error('uso', e));
  })());
  return new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

async function pedirIA(rota: 'transcrever' | 'orientar', req: Request, env: Env, ctx: Contexto, admin: boolean): Promise<Response> {
  const b = await corpo(req);
  if (!b) return erro(413, 'Imagem grande demais.');
  if (rota === 'orientar' && (typeof b.pergunta !== 'string' || !b.pergunta.trim())) return erro(400, 'Escreva a pergunta.');
  if (rota === 'transcrever' && (typeof b.imagem !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(b.imagem))) return erro(400, 'Envie uma imagem JPG, PNG ou WebP.');
  // Claude é pago por uso: só atende quem administra, e com teto diário. Os visitantes usam a IA gratuita.
  const motores = [gratuita(env.AI), gratuita(env.AI)]; // a segunda tentativa cobre uma resposta travada ou cortada
  if (admin && env.ANTHROPIC_API_KEY && await chamadasHoje(env.DB, 'claude').catch(() => Infinity) < +(env.LIMITE_CLAUDE_DIA ?? 50)) motores.unshift(claude(env.ANTHROPIC_API_KEY, env.MODELO_CLAUDE));
  for (const m of motores) {
    const t = Date.now(), anotar = (x: object) => ctx.waitUntil(anotarUso(env.DB, m.id, { ms: Date.now() - t, ...x }).run().catch(e => console.error('uso', e)));
    try {
      const r = rota === 'orientar' ? await orientar(m, b.pergunta.slice(0, 1500)) : await transcrever(m, b.imagem);
      anotar({ entrada: r.entrada, saida: r.saida }); return responder(r.valor);
    } catch (e) { console.error(m.id, e); anotar({ erro: (e as Error).message }); }
  }
  return erro(502, 'A IA não respondeu agora. A cota gratuita do dia pode ter acabado; tente mais tarde.');
}

async function administrar(req: Request, env: Env, ip: string): Promise<Response> {
  const b = (await corpo(req)) ?? {}, c = CONECTORES.find(x => x.id === b.fonte);
  if (b.acao === 'ajustar' && c) {
    await env.DB.prepare('INSERT INTO ajuste (fonte, ativa, prioridade) VALUES (?1, ?2, ?3) ON CONFLICT (fonte) DO UPDATE SET ativa = ?2, prioridade = ?3').bind(c.id, b.ativa === false ? 0 : 1, Math.max(-9, Math.min(9, Math.trunc(+b.prioridade || 0)))).run();
    return responder({ ok: true });
  }
  if (b.acao === 'testar') {
    const t = Date.now(), fim = async (id: string, erro?: string, achados?: number) => { const ms = Date.now() - t; await anotarUso(env.DB, id, { ms, erro }).run(); return responder({ ok: !erro, ms, erro, achados }); };
    try {
      if (b.fonte === 'claude') { if (!env.ANTHROPIC_API_KEY) return responder({ ok: false, ms: 0, erro: 'Chave não cadastrada' }); await testarClaude(env.ANTHROPIC_API_KEY); return await fim('claude'); }
      if (b.fonte === 'workersai') { await gratuita(env.AI).pedir('Responda só: ok', 'ok', undefined, undefined, 10); return await fim('workersai'); }
      if (!c) return erro(404, 'Fonte inexistente.');
      if (c.segredo && !env[c.segredo]) return responder({ ok: false, ms: 0, erro: 'Chave não cadastrada' });
      const p = pedido({ ...Object.fromEntries(CAMPOS_CONSULTA.map(k => [k, ''])), ...c.prova } as Consulta, ip), s = await c.buscar(p, env);
      return await fim(c.id, undefined, (s.censo?.length ?? 0) + limpar(s, p).registros.length);
    } catch (e) { return fim(c?.id ?? b.fonte, (e as Error).message); }
  }
  return erro(400, 'Pedido inválido.');
}

export default {
  async fetch(req: Request, env: Env, ctx: Contexto): Promise<Response> {
    const url = new URL(req.url), rota = `${req.method} ${url.pathname}`, ip = req.headers.get('CF-Connecting-IP') ?? '127.0.0.1';
    if (rota === 'GET /api/buscar') return buscar(url, env, ctx, ip);
    if (rota === 'GET /api/lugar') {
      const nome = (url.searchParams.get('nome') ?? '').trim().slice(0, 80); if (nome.length < 2) return erro(400, 'Informe o lugar.');
      if (!(await env.LIMITE_BUSCA.limit({ key: `lugar:${ip}` })).success) return erro(429, 'Muitos lugares seguidos. Espere um minuto.');
      const l = (await json(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=${encodeURIComponent(nome.split(/[,/(]/)[0].trim())}`).catch(() => null))?.results?.[0];
      return responder(l ? { lat: l.latitude, lon: l.longitude, pais: l.country_code } : {});
    }
    if (['GET /api/fontes', 'POST /api/admin', 'POST /api/transcrever', 'POST /api/orientar'].includes(rota)) {
      const comSenha = req.headers.has('X-Admin');
      // O limite vem antes de conferir a senha: também freia tentativas de adivinhá-la.
      const ia = rota === 'POST /api/transcrever' || rota === 'POST /api/orientar';
      if (!(await (ia ? env.LIMITE_IA.limit({ key: ip }) : env.LIMITE_BUSCA.limit({ key: `admin:${ip}` }))).success) return erro(429, ia ? 'Muitos pedidos à IA. Espere um minuto.' : 'Muitas tentativas. Espere um minuto.');
      const admin = comSenha && await ehAdmin(req, env.ADMIN_TOKEN);
      if (comSenha && !admin && !ia) return erro(401, env.ADMIN_TOKEN ? 'Senha incorreta.' : 'A senha do painel ainda não foi criada no Cloudflare.');
      if (rota === 'GET /api/fontes') return responder({ admin, fontes: await estadoDasFontes(env.DB, env, admin) });
      if (rota === 'POST /api/admin') return admin ? administrar(req, env, ip) : erro(401, 'Informe a senha do painel.');
      return pedirIA(rota.endsWith('orientar') ? 'orientar' : 'transcrever', req, env, ctx, admin);
    }
    return erro(404, 'Rota inexistente.');
  }
};
