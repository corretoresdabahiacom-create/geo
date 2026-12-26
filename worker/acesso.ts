import { DOIS_FATORES } from '../src/doisFatores';
import type { D1 } from './painel';

/** Acesso ao painel: conta do Firebase de quem administra, já com autenticador, mais a senha do painel. Sessão curta em cookie e trilha de auditoria. */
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

const PROJETO = 'geneabrasil', b64 = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
type Chave = JsonWebKey & { kid: string };
/** Chaves públicas com que o Google assina os logins do Firebase. */
export const google = { chaves: async (): Promise<Chave[]> => { const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { signal: AbortSignal.timeout(5000), cf: { cacheTtl: 3600, cacheEverything: true } } as RequestInit); if (!r.ok) throw new Error('chaves do Google indisponíveis'); return (await r.json() as { keys: Chave[] }).keys; } };
export type Conta = { email: string; confirmado: boolean; fator: boolean };
/** Lê o login do Firebase só se a assinatura, o projeto e o prazo estiverem certos. O e-mail digitado nunca é prova. */
export async function contaDoLogin(token: unknown, agora = Date.now()): Promise<Conta | null> {
  if (typeof token !== 'string' || token.length > 5000) return null; const p = token.split('.'); if (p.length !== 3) return null;
  let h: any, c: any; try { [h, c] = p.slice(0, 2).map(x => JSON.parse(new TextDecoder().decode(b64(x)))); } catch { return null; }
  if (h?.alg !== 'RS256' || c?.aud !== PROJETO || c.iss !== `https://securetoken.google.com/${PROJETO}` || !c.sub || !(c.exp * 1000 > agora) || !(c.iat * 1000 < agora + 300000) || !(c.auth_time * 1000 > agora - 30 * 864e5)) return null;
  const k = (await google.chaves()).find(x => x.kid === h.kid); if (!k) return null;
  const chave = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', chave, b64(p[2]), enc.encode(`${p[0]}.${p[1]}`)).catch(() => false)) return null;
  return { email: String(c.email ?? '').toLowerCase(), confirmado: c.email_verified === true, fator: c.firebase?.sign_in_second_factor === 'totp' };
}

/** A origem fica pseudonimizada: permite ligar tentativas entre si sem guardar o endereço IP. */
export const origemDe = async (ip: string, sal = '') => (await resumo(`${sal}|${rede(ip)}`)).slice(0, 16);
export const auditar = (db: D1, origem: string, acao: string, detalhe: string | null = null) => db.prepare('INSERT INTO auditoria (quando, origem, acao, detalhe) VALUES (?, ?, ?, ?) RETURNING id').bind(new Date().toISOString(), origem, acao, detalhe).first<{ id: number }>();

type Segredo = { DB: D1; ADMIN_TOKEN?: string; ADMIN_EMAIL?: string };
const cookie = (v: string, idade: number) => `${COOKIE}=${v}; Path=/; Max-Age=${idade}; HttpOnly; Secure; SameSite=Strict`;
const doCookie = (req: Request) => new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.get('Cookie') ?? '')?.[1];

export async function ehAdmin(req: Request, db: D1): Promise<boolean> {
  const t = doCookie(req); if (!t) return false;
  return !!await db.prepare('SELECT 1 ok FROM sessao WHERE id = ? AND expira > ?').bind(await resumo(t), new Date().toISOString()).first();
}

export async function entrar(req: Request, env: Segredo, ip: string, b: { senha?: unknown; login?: unknown }): Promise<{ cookie: string } | { erro: string; status: number }> {
  if (!env.ADMIN_TOKEN || !env.ADMIN_EMAIL) return { erro: 'O acesso ao painel ainda não foi criado. Rode "npm run painel" no computador.', status: 401 };
  const { DB: db } = env, origem = await origemDe(ip, env.ADMIN_TOKEN), agora = new Date();
  const conta = await contaDoLogin(b.login), dono = !!conta?.confirmado && await igual(conta.email, env.ADMIN_EMAIL.trim().toLowerCase());
  if (!dono) { await auditar(db, origem, 'conta_recusada'); return { erro: 'Esta conta não administra o site. Saia, em Conta, e entre com o e-mail de quem administra.', status: 401 }; }
  if (DOIS_FATORES && !conta.fator) return { erro: 'Para abrir o painel, saia, em Conta, e entre de novo com o código do autenticador.', status: 401 };
  // Grava antes de conferir e conta até a própria linha: tentativas simultâneas não furam o bloqueio.
  const eu = (await auditar(db, origem, 'tentativa'))!.id;
  const antes = await db.prepare(`SELECT COUNT(*) n, MAX(quando) ultima FROM auditoria WHERE origem = ?1 AND acao = 'tentativa' AND id < ?2 AND quando > ?3 AND id > COALESCE((SELECT MAX(id) FROM auditoria WHERE origem = ?1 AND acao = 'entrou'), 0)`)
    .bind(origem, eu, new Date(+agora - HORA).toISOString()).first<{ n: number; ultima: string | null }>();
  const n = antes?.n ?? 0, espera = n < 5 ? 0 : Math.min(60, 2 ** (n - 5)) * 60000;
  if (espera && +agora - Date.parse(antes!.ultima!) < espera) return { erro: `Muitas tentativas. Espere ${Math.round(espera / 60000)} min.`, status: 429 };
  // Só o dono da conta chega aqui, então dá para dizer que o erro está na senha.
  if (!await igual(String(b.senha ?? '').trim(), env.ADMIN_TOKEN)) return { erro: 'Sua conta está certa, mas a senha do painel não confere. Vale só a última criada por npm.cmd run painel.', status: 401 };
  const t = hex(crypto.getRandomValues(new Uint8Array(32)).buffer), ua = req.headers.get('User-Agent') ?? '';
  const aparelho = `${/Edg|OPR|Firefox|Chrome|Safari/.exec(ua)?.[0] ?? 'navegador'} em ${/Android|iPhone|iPad|Windows|Mac|Linux/.exec(ua)?.[0] ?? 'aparelho desconhecido'}`;
  await db.batch([
    db.prepare('DELETE FROM sessao WHERE expira < ?').bind(agora.toISOString()),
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
