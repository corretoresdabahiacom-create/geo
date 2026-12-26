// Invasões simuladas contra a API, com dados fictícios e banco SQLite real em memória.
import { createSign, generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/cache', () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() }));
import worker, { type Env } from '../../worker/index';
import { DOIS_FATORES } from '../../src/doisFatores';
import { contaDoLogin, google, origemDe, rede } from '../../worker/acesso';
import { moldarArvore, moldarDocumentos } from '../../src/familia';
import { mensagemDaConta, problemaDaSenha } from '../../src/senha';
import { bancoReal } from './d1';

const SITE = 'https://geneabrasil.test', livre = { limit: async () => ({ success: true }) };
const par = generateKeyPairSync('rsa', { modulusLength: 2048 }), outro = generateKeyPairSync('rsa', { modulusLength: 2048 });
/** Login assinado como o Firebase assina; `x` troca o que se quiser falsificar. */
const login = (x: Record<string, unknown> = {}, chave = par.privateKey, cab: object = {}) => { const n = Math.floor(Date.now() / 1000), j = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url'), t = `${j({ alg: 'RS256', kid: 'k1', ...cab })}.${j({ iss: 'https://securetoken.google.com/geneabrasil', aud: 'geneabrasil', sub: 'u1', iat: n - 5, exp: n + 3600, auth_time: n - 60, email: 'Dono@exemplo.com', email_verified: true, firebase: { sign_in_second_factor: 'totp' }, ...x })}`; return `${t}.${createSign('RSA-SHA256').update(t).sign(chave).toString('base64url')}`; };
const env = (x: Partial<Env> = {}) => ({ AI: { run: vi.fn(async () => ({ response: 'ok' })) }, DB: bancoReal(), LIMITE_BUSCA: livre, LIMITE_IA: livre, LIMITE_FONTE: livre, LIMITE_ADMIN: livre, LIMITE_IA_DIA: '400', ADMIN_TOKEN: 'senha-de-teste', ADMIN_EMAIL: 'dono@exemplo.com', ...x }) as Env & { DB: ReturnType<typeof bancoReal> };
const ctx = { waitUntil: (p: Promise<unknown>) => { p.catch(() => {}); } };
const req = (rota: string, e: Env, corpo?: unknown, headers: Record<string, string> = {}, cru?: string) => worker.fetch(new Request(`${SITE}/api/${rota}`, { headers: { 'CF-Connecting-IP': '203.0.113.7', ...(corpo !== undefined || cru ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(corpo !== undefined || cru ? { method: 'POST', body: cru ?? JSON.stringify(corpo) } : {}) }), e, ctx);
const entrar = async (e: Env, c = login()) => { const r = await req('entrar', e, { senha: ' senha-de-teste ', login: c }); return { r, cookie: (r.headers.get('Set-Cookie') ?? '').split(';')[0] }; };
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(google, 'chaves').mockResolvedValue([{ ...par.publicKey.export({ format: 'jwk' }), kid: 'k1' }]); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('painel: segundo fator, sessão e auditoria', () => {
  it('login falsificado, de outro projeto, vencido ou de outra pessoa não vale, nem com a senha certa', async () => {
    const e = env(), n = Math.floor(Date.now() / 1000), semAssinatura = login({}, undefined, { alg: 'none' }).replace(/[^.]+$/, '');
    for (const t of [undefined, '', 'a.b.c', 'dono@exemplo.com', semAssinatura, login({}, outro.privateKey), login({}, undefined, { kid: 'k2' }), login({ aud: 'outro' }), login({ iss: 'https://malicioso.test' }), login({ exp: n - 1 }), login({ auth_time: n - 31 * 86400 }), login({ email: 'invasor@exemplo.com' }), login({ email_verified: false }), ...(DOIS_FATORES ? [login({ firebase: {} })] : [])]) { const r = await req('entrar', e, { senha: 'senha-de-teste', login: t }); expect(r.status).toBe(401); expect(r.headers.get('Set-Cookie')).toBeNull(); }
    const [h, , f] = login().split('.'), trocado = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(login({ email: 'x@x.com' }).split('.')[1], 'base64url').toString()), email: 'dono@exemplo.com' })).toString('base64url'); expect(await contaDoLogin(`${h}.${trocado}.${f}`)).toBeNull();
  });
  it('dono com senha errada é avisado de que o erro é a senha; com a certa, entra', async () => {
    const e = env(), x = await req('entrar', e, { senha: 'errada', login: login() }); expect(x.status).toBe(401); expect(await x.text()).toMatch(/senha do painel não confere/); const { r, cookie } = await entrar(e); expect(r.status).toBe(200);
    for (const y of ['__Host-', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(r.headers.get('Set-Cookie')).toContain(y);
    expect((await req('admin', e, { acao: 'vigiar' }, { Cookie: cookie })).status).toBe(200);
  });
  it('sem o código do autenticador, a entrada segue a chave geral', async () => expect((await req('entrar', env(), { senha: 'senha-de-teste', login: login({ firebase: {} }) })).status).toBe(DOIS_FATORES ? 401 : 200));
  it('sem administrador definido ninguém entra', async () => expect((await entrar(env({ ADMIN_EMAIL: undefined }))).r.status).toBe(401));
  it('sessão forjada, vencida, encerrada ou no cabeçalho antigo não vale', async () => {
    const e = env(), a = { acao: 'vigiar' };
    for (const h of [{}, { Cookie: '__Host-painel=' + 'a'.repeat(64) }, { Cookie: "__Host-painel=' OR 1=1 --" }, { 'X-Admin': 'senha-de-teste' }] as Record<string, string>[]) expect((await req('admin', e, a, h)).status).toBe(401);
    const { cookie } = await entrar(e); expect(JSON.stringify(e.DB.sql.prepare('SELECT * FROM sessao').all())).not.toContain(cookie.split('=')[1]);
    await req('admin', e, { acao: 'sair_de_todas' }, { Cookie: cookie }); expect((await req('admin', e, a, { Cookie: cookie })).status).toBe(401);
    vi.useFakeTimers({ now: Date.now() + 60000, toFake: ['Date'] }); const n = await entrar(e); expect(n.r.status).toBe(200); vi.setSystemTime(Date.now() + 3601e3); expect((await req('admin', e, a, { Cookie: n.cookie })).status).toBe(401);
  });
  it('força bruta simultânea: 200 tentativas da mesma rede, só 5 chegam a ser conferidas, e outra rede continua entrando', async () => {
    const e = env(), r = await Promise.all(Array.from({ length: 200 }, (_, i) => req('entrar', e, { senha: `s${i}`, login: login() }, { 'CF-Connecting-IP': `2001:db8:1:2::${i.toString(16)}` })));
    expect(r.filter(x => x.status === 401)).toHaveLength(5); expect(r.filter(x => x.status === 429)).toHaveLength(195);
    expect((await entrar(e)).r.status).toBe(200);
  });
  it('trilha não pode ser alterada nem apagada, e não guarda IP', async () => {
    const e = env(); await entrar(e); const db = e.DB.sql;
    expect(() => db.exec("UPDATE auditoria SET acao = 'nada'")).toThrow(); expect(() => db.exec('DELETE FROM auditoria')).toThrow();
    expect(JSON.stringify(db.prepare('SELECT * FROM auditoria').all())).not.toContain('203.0.113'); expect(rede('2001:db8::1')).toBe('2001:db8:0:0'); expect(await origemDe('2001:db8::1')).toBe(await origemDe('2001:db8::ffff:2'));
  });
});

describe('API sob ataque', () => {
  const imagem = 'data:image/jpeg;base64,/9j/AAAA';
  it('outro site não usa a API nem com o cookie de quem administra', async () => {
    const e = env(), { cookie } = await entrar(e);
    for (const h of [{ Origin: 'https://malicioso.test' }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }] as Record<string, string>[]) { expect((await req('admin', e, { acao: 'ajustar', fonte: 'gnd', ativa: false }, { Cookie: cookie, ...h })).status).toBe(403); expect((await req('buscar?sobrenome=Lima', e, undefined, h)).status).toBe(403); }
    expect((await req('admin', e, undefined, { Cookie: cookie, 'Content-Type': 'text/plain' }, '{"acao":"sair_de_todas"}')).status).toBe(415);
    const r = await req('fontes', e); expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull(); expect(r.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'"); expect(r.headers.get('Strict-Transport-Security')).toBeTruthy();
  });
  it('teto diário resiste a pedidos simultâneos', async () => {
    const e = env({ LIMITE_IA_DIA: '10' }), r = await Promise.all(Array.from({ length: 80 }, () => req('orientar', e, { pergunta: 'Por onde começo?' })));
    expect(r.filter(x => x.status === 200)).toHaveLength(10); expect(e.AI.run).toHaveBeenCalledTimes(10);
  });
  it('entradas hostis são recusadas sem derrubar nem vazar detalhe', async () => {
    const e = env(), mal = ["'; DROP TABLE uso; --", '<script>alert(1)</script>', '../../etc/passwd', '${7*7}', '\u0000', '__proto__', 'x'.repeat(100000)];
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    for (const m of mal) for (const [rota, c] of [[`buscar?sobrenome=${encodeURIComponent(m)}`], [`lugar?nome=${encodeURIComponent(m)}`], ['transcrever', { imagem: m }], ['titular', { tipo: m, contato: m, mensagem: m }], ['entrar', { senha: m, codigo: m }], ['admin', { acao: m }], ['analisar', { alvo: m, itens: [{ titulo: m }] }]] as [string, unknown?][]) { const r = await req(rota, e, c, { 'CF-Connecting-IP': `192.0.2.${mal.indexOf(m)}` }), t = await r.text(); expect(r.status).toBeLessThan(500); expect(t).not.toMatch(/SQLITE|at .*\.ts|stack/i); }
    for (const cru of ['{', 'null', '[]', '"x"', '{"__proto__":{"admin":true}}']) expect((await req('entrar', e, undefined, {}, cru)).status).toBeLessThan(500);
    expect(e.DB.sql.prepare('SELECT COUNT(*) n FROM uso').get().n).toBeGreaterThanOrEqual(0); expect(({} as any).admin).toBeUndefined();
  });
  it('arquivo que finge ser imagem e corpo gigante são recusados', async () => {
    const e = env(); for (const x of ['data:image/jpeg;base64,PHN2Zz4=', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGh0bWw+', 'https://169.254.169.254/latest/meta-data']) expect((await req('transcrever', e, { imagem: x })).status).toBe(400);
    expect((await req('transcrever', e, { imagem: imagem + 'A'.repeat(4_100_000) })).status).toBe(413); expect(e.AI.run).not.toHaveBeenCalled();
  });
  it('erro interno não vaza detalhe, e trecho de documento não vai para o banco', async () => {
    const e = env({ AI: { run: vi.fn(async () => ({ response: '{"literal":"Maria Ficticia de Teste' })) } }); expect((await req('transcrever', e, { imagem })).status).toBe(502);
    await vi.waitFor(() => expect(e.DB.sql.prepare("SELECT mensagem FROM uso WHERE fonte = 'workersai'").get().mensagem).toBe('A IA devolveu um formato inválido'));
    const q = env({ DB: { prepare: () => { throw new Error('segredo interno'); }, batch: async () => {} } as any }), r = await req('fontes', q); expect(r.status).toBe(500); expect(await r.text()).not.toContain('segredo');
  });
  it('pedido de titular: protocolo, prazo, teto diário e leitura só no painel', async () => {
    const e = env(), b = { tipo: 'oposicao', contato: 'teste@exemplo.com', mensagem: 'Não quero aparecer nos resultados.' }, r = await (await req('titular', e, b)).json() as any; expect(r.protocolo).toMatch(/^\d{8}-[0-9A-F]{10}$/); expect(r.prazo > new Date().toISOString()).toBe(true);
    const l = await Promise.all(Array.from({ length: 150 }, () => req('titular', e, b))); expect(l.filter(x => x.status === 200)).toHaveLength(99); expect((await req('admin', e, { acao: 'vigiar' })).status).toBe(401);
    const { cookie } = await entrar(e); const v = await (await req('admin', e, { acao: 'vigiar' }, { Cookie: cookie })).json() as any; expect(v.pedidos[0].contato).toBe('teste@exemplo.com');
    await req('admin', e, { acao: 'encerrar_pedido', protocolo: r.protocolo }, { Cookie: cookie }); expect(e.DB.sql.prepare('SELECT situacao FROM pedido_titular WHERE protocolo = ?').get(r.protocolo).situacao).toBe('encerrado');
  });
});

describe('navegador', () => {
  it('senha: curta, repetida, com o e-mail e vazada são recusadas; a senha não sai inteira', async () => {
    const urls: string[] = []; vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return new Response('0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9'); });
    expect(await problemaDaSenha('curta')).toContain('12'); expect(await problemaDaSenha('aaaaaaaaaaaaaaa')).toContain('repetitiva'); expect(await problemaDaSenha('fulano-de-tal-99', 'fulano@x.com')).toContain('e-mail');
    expect(await problemaDaSenha('cavalo grampo bateria')).toBe(''); expect(urls[0]).toMatch(/range\/[0-9A-F]{5}$/); vi.stubGlobal('fetch', async () => { throw new Error(); }); expect(await problemaDaSenha('cavalo grampo bateria')).toBe('');
  });
  it('erro de conta não revela se o e-mail existe', () => expect(new Set(['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-credential', 'auth/email-already-in-use'].map(code => mensagemDaConta({ code }))).size).toBe(1));
  it('cópia adulterada não derruba o aplicativo', () => {
    const [p] = moldarArvore([{ id: 'a', nome: { x: 1 }, conjuges: 'b', fontes: [null, { url: 5, ficha: 'z' }], eventos: { a: 1 } }]); expect(p).toMatchObject({ id: 'a', nome: '', conjuges: [], eventos: [] }); expect(p.fontes[1]).toMatchObject({ url: '', ficha: { nome: '' } });
    expect(moldarArvore('x')).toEqual([]); expect(new Set(moldarArvore([{}, {}]).map(x => x.id)).size).toBe(2); expect(moldarDocumentos([{ id: '1', imagem: 'https://rastreador.test/x.gif' }, { id: '2', imagem: 'data:image/png;base64,AA' }])).toHaveLength(1);
  });
});
