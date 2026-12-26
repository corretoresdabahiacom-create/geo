import type { D1 } from './painel';

/** Acesso ao painel: senha e código do autenticador (TOTP), sessão curta em cookie e trilha de auditoria. */
const COOKIE = '__Host-painel', HORA = 36e5, enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const resumo = async (t: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
/** Compara resumos para não revelar o segredo pelo tempo de resposta. */
async function igual(a: string, b: string) { const [x, y] = await Promise.all([resumo(a), resumo(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; }

/** Rede de origem: quem tem IPv6 controla um bloco /64 inteiro, então o limite vale para o bloco. */
export function rede(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [a, b = ''] = ip.split('::'), ini = a.split(':').filter(Boolean), fim = b.split(':').filter(Boolean);
  return [...ini, ...Array(Math.max(0, 8 - ini.length - fim.length)).fill('0'), ...fim].slice(0, 4).join(':');
}

/** Código de 6 dígitos do RFC 6238, aceito também um passo antes ou depois. Devolve o passo usado. */
export async function conferirCodigo(segredo: string, codigo: string, agora = Date.now()): Promise<number | null> {
  const bits = [...segredo.toUpperCase().replace(/[^A-Z2-7]/g, '')].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const chave = await crypto.subtle.importKey('raw', new Uint8Array((bits.match(/.{8}/g) ?? []).map(b => parseInt(b, 2))), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const base = Math.floor(agora / 30000); let achado: number | null = null;
  for (const passo of [base - 1, base, base + 1]) {
    const m = new DataView(new ArrayBuffer(8)); m.setUint32(4, passo);
    const h = new DataView(await crypto.subtle.sign('HMAC', chave, m.buffer)), i = h.getUint8(19) & 15;
    if (await igual(String((h.getUint32(i) & 0x7fffffff) % 1e6).padStart(6, '0'), codigo)) achado = passo;
  }
  return achado;
}

/** A origem fica pseudonimizada: permite ligar tentativas entre si sem guardar o endereço IP. */
export const origemDe = async (ip: string, sal = '') => (await resumo(`${sal}|${rede(ip)}`)).slice(0, 16);
export const auditar = (db: D1, origem: string, acao: string, detalhe: string | null = null) => db.prepare('INSERT INTO auditoria (quando, origem, acao, detalhe) VALUES (?, ?, ?, ?) RETURNING id').bind(new Date().toISOString(), origem, acao, detalhe).first<{ id: number }>();

type Segredo = { DB: D1; ADMIN_TOKEN?: string; ADMIN_TOTP?: string };
const cookie = (v: string, idade: number) => `${COOKIE}=${v}; Path=/; Max-Age=${idade}; HttpOnly; Secure; SameSite=Strict`;
const doCookie = (req: Request) => new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.get('Cookie') ?? '')?.[1];

export async function ehAdmin(req: Request, db: D1): Promise<boolean> {
  const t = doCookie(req); if (!t) return false;
  return !!await db.prepare('SELECT 1 ok FROM sessao WHERE id = ? AND expira > ?').bind(await resumo(t), new Date().toISOString()).first();
}

export async function entrar(req: Request, env: Segredo, ip: string, b: { senha?: unknown; codigo?: unknown }): Promise<{ cookie: string } | { erro: string; status: number }> {
  if (!env.ADMIN_TOKEN || !env.ADMIN_TOTP) return { erro: 'O acesso ao painel ainda não foi criado. Rode "npm run painel" no computador.', status: 401 };
  const { DB: db } = env, origem = await origemDe(ip, env.ADMIN_TOKEN), agora = new Date();
  // Grava antes de conferir e conta até a própria linha: tentativas simultâneas não furam o bloqueio.
  const eu = (await auditar(db, origem, 'tentativa'))!.id;
  const antes = await db.prepare(`SELECT COUNT(*) n, MAX(quando) ultima FROM auditoria WHERE origem = ?1 AND acao = 'tentativa' AND id < ?2 AND quando > ?3 AND id > COALESCE((SELECT MAX(id) FROM auditoria WHERE origem = ?1 AND acao = 'entrou'), 0)`)
    .bind(origem, eu, new Date(+agora - HORA).toISOString()).first<{ n: number; ultima: string | null }>();
  const n = antes?.n ?? 0, espera = n < 5 ? 0 : Math.min(60, 2 ** (n - 5)) * 60000;
  if (espera && +agora - Date.parse(antes!.ultima!) < espera) return { erro: `Muitas tentativas. Espere ${Math.round(espera / 60000)} min.`, status: 429 };
  const senhaCerta = await igual(String(b.senha ?? ''), env.ADMIN_TOKEN), passo = await conferirCodigo(env.ADMIN_TOTP, String(b.codigo ?? '').replace(/\s/g, ''));
  // Cada código abre uma sessão só, mesmo se for enviado duas vezes ao mesmo tempo.
  const novo = senhaCerta && passo !== null && await db.prepare('INSERT INTO codigo_usado (passo) VALUES (?) ON CONFLICT DO NOTHING RETURNING passo').bind(passo).first();
  if (!novo) return { erro: 'Não foi possível entrar. Confira a senha e o código e tente com o próximo código.', status: 401 };
  const t = hex(crypto.getRandomValues(new Uint8Array(32)).buffer), ua = req.headers.get('User-Agent') ?? '';
  const aparelho = `${/Edg|OPR|Firefox|Chrome|Safari/.exec(ua)?.[0] ?? 'navegador'} em ${/Android|iPhone|iPad|Windows|Mac|Linux/.exec(ua)?.[0] ?? 'aparelho desconhecido'}`;
  await db.batch([
    db.prepare('DELETE FROM sessao WHERE expira < ?').bind(agora.toISOString()), db.prepare('DELETE FROM codigo_usado WHERE passo < ?').bind(passo! - 10),
    db.prepare("DELETE FROM auditoria WHERE quando < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-181 days')"),
    db.prepare('INSERT INTO sessao (id, criada, expira, aparelho) VALUES (?, ?, ?, ?)').bind(await resumo(t), agora.toISOString(), new Date(+agora + HORA).toISOString(), aparelho)
  ]);
  await auditar(db, origem, 'entrou', aparelho);
  return { cookie: cookie(t, HORA / 1000) };
}
export async function sair(req: Request, db: D1, todas: boolean): Promise<string> {
  const t = doCookie(req);
  if (todas) await db.prepare('DELETE FROM sessao').bind().run(); else if (t) await db.prepare('DELETE FROM sessao WHERE id = ?').bind(await resumo(t)).run();
  return cookie('', 0);
}
export async function vigiar(db: D1) {
  const [s, a] = await Promise.all([db.prepare('SELECT criada, expira, aparelho FROM sessao WHERE expira > ? ORDER BY criada DESC').bind(new Date().toISOString()).all(), db.prepare('SELECT quando, origem, acao, detalhe FROM auditoria ORDER BY id DESC LIMIT 40').bind().all()]);
  return { sessoes: s.results, auditoria: a.results };
}
