import { ACERVOS } from '../src/acervos';
import { CAMPOS_CONSULTA, type Consulta } from '../src/tipos';
import { CONECTORES, pedido } from './conectores';
import { fresco, type Saida, type Segredos } from './conectores/base';
import type { D1 } from './painel';

/**
 * De seis em seis horas consulta cada fonte de verdade e compara com o que ela costumava entregar.
 * Nunca exclui nem desliga nada: anota a mudança, dá menos tempo a quem está parado e volta ao normal sozinha.
 */
export type EstadoVigia = 'ok' | 'mudou' | 'falhou';
export type Vigiada = { fonte: string; estado: EstadoVigia; desde: string; visto: string; falhas: number; forma: string; detalhe: string | null };
export const PARADA = 3; // verificações seguidas sem resposta

/** Campos que vêm preenchidos em pelo menos metade dos resultados. */
export function formaDe(s: Saida): string {
  const l = [...(s.registros ?? []).map(r => Object.entries(r).flatMap(([k, v]) => k === 'pessoa' ? Object.entries(v ?? {}).filter(([, x]) => x).map(([x]) => `pessoa.${x}`) : v ? [k] : [])), ...(s.censo ?? []).map(c => Object.entries(c).filter(([, v]) => Array.isArray(v) ? v.length : v).map(([k]) => `censo.${k}`))];
  const n = new Map<string, number>(); for (const c of l.flat()) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].filter(([, x]) => x >= l.length / 2).map(([k]) => k).sort().join(',');
}
/** Compara com a verificação anterior. A forma antiga continua valendo até alguém corrigir o conector ou aceitar a mudança. */
export function avaliarFonte(fonte: string, antes: Vigiada | undefined, agora: { forma?: string; erro?: string }, quando: string): { linha: Vigiada; mudanca?: string } {
  const falhas = agora.erro ? (antes?.falhas ?? 0) + 1 : 0, antiga = antes?.forma ?? '', perdidos = agora.erro || !antiga ? [] : antiga.split(',').filter(c => !agora.forma!.split(',').includes(c));
  const estado: EstadoVigia = agora.erro ? 'falhou' : perdidos.length || (!agora.forma && !fonte.startsWith('link:')) ? 'mudou' : 'ok';
  const detalhe = agora.erro ?? (perdidos.length ? agora.forma ? `Deixou de trazer: ${perdidos.join(', ')}` : 'Responde, mas sem resultados' : estado === 'mudou' ? 'Responde, mas sem resultados' : null);
  const linha: Vigiada = { fonte, estado, desde: antes?.estado === estado ? antes.desde : quando, visto: quando, falhas, forma: estado === 'ok' ? agora.forma ?? antiga : antiga, detalhe };
  // Uma falha isolada é comum e não vira notícia: só a parada confirmada, a mudança de formato e a volta.
  const parou = falhas === PARADA, voltou = !!antes && !agora.erro && antes.falhas >= PARADA, mudou = estado === 'mudou' && antes?.estado !== 'mudou', consertou = estado === 'ok' && antes?.estado === 'mudou';
  return { linha, mudanca: parou ? `Parou de responder: ${detalhe}` : mudou ? detalhe! : voltou ? 'Voltou a responder' : consertou ? 'Voltou ao formato de antes' : undefined };
}

export async function vigiarFontes(env: Segredos & { DB: D1 }, agora = Date.now()) {
  const quando = new Date(agora).toISOString(), antes = new Map((await env.DB.prepare('SELECT * FROM vigia').bind().all<Vigiada>()).results.map(v => [v.fonte, v])), novos: { linha: Vigiada; mudanca?: string }[] = [];
  const anotar = (fonte: string, r: { forma?: string; erro?: string }) => novos.push(avaliarFonte(fonte, antes.get(fonte), r, quando));
  await fresco(() => Promise.all(CONECTORES.filter(c => !c.segredo || env[c.segredo]).map(async c => {
    try { anotar(c.id, { forma: formaDe(await c.buscar(pedido({ ...Object.fromEntries(CAMPOS_CONSULTA.map(k => [k, ''])), ...c.prova } as Consulta, '127.0.0.1'), env)) }); } catch (e) { anotar(c.id, { erro: (e as Error).message.slice(0, 160) }); }
  })));
  // Os acervos externos são muitos: um oitavo por vez, todos em dois dias. Recusar robô (403, 429) não é link quebrado.
  const vez = Math.floor(agora / 216e5) % 8;
  await Promise.all(ACERVOS.filter((_, i) => i % 8 === vez).map(async a => {
    const url = typeof a.url === 'string' ? a.url : new URL(a.url({ ...Object.fromEntries(CAMPOS_CONSULTA.map(k => [k, ''])), nome: 'Ana', sobrenome: 'Silva' } as Consulta)).origin;
    const r = await fetch(url, { signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GeneaBrasilAI/2.0)' } }).catch(() => null); await r?.body?.cancel();
    anotar(`link:${a.nome}`, r && ![404, 410].includes(r.status) && r.status < 500 ? { forma: '' } : { erro: r ? `HTTP ${r.status}` : 'Sem resposta' });
  }));
  await env.DB.batch(novos.flatMap(({ linha: l, mudanca }) => [
    env.DB.prepare('INSERT INTO vigia (fonte, estado, desde, visto, falhas, forma, detalhe) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (fonte) DO UPDATE SET estado = ?2, desde = ?3, visto = ?4, falhas = ?5, forma = ?6, detalhe = ?7').bind(l.fonte, l.estado, l.desde, l.visto, l.falhas, l.forma, l.detalhe),
    ...(mudanca ? [env.DB.prepare('INSERT INTO mudanca (quando, fonte, estado, detalhe) VALUES (?, ?, ?, ?)').bind(quando, l.fonte, l.estado, mudanca)] : [])]));
  await env.DB.prepare('DELETE FROM mudanca WHERE id <= (SELECT MAX(id) - 500 FROM mudanca)').bind().run();
  return novos;
}
export async function lerVigia(db: D1) {
  const [v, m] = await Promise.all([db.prepare("SELECT fonte, estado, desde, visto, falhas, detalhe FROM vigia WHERE estado <> 'ok' OR fonte NOT LIKE 'link:%'").bind().all<Vigiada>(), db.prepare('SELECT quando, fonte, estado, detalhe FROM mudanca ORDER BY id DESC LIMIT 30').bind().all()]);
  return { vigia: v.results, mudancas: m.results };
}
/** A pessoa confirma que o novo formato é o certo: ele passa a ser a referência na próxima verificação. */
export const aceitarMudanca = (db: D1, fonte: string) => db.prepare("UPDATE vigia SET forma = '', estado = 'ok', detalhe = NULL WHERE fonte = ? AND estado = 'mudou'").bind(fonte).run();
