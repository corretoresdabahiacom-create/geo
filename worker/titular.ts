import { DIREITOS } from '../src/tipos';
import type { D1 } from './painel';

/** Pedidos de titulares de dados (LGPD, art. 18): recebe com protocolo e prazo; quem administra responde por e-mail. */
export async function receberPedido(db: D1, b: { tipo?: unknown; contato?: unknown; mensagem?: unknown }): Promise<{ protocolo: string; prazo: string } | { erro: string; status: number }> {
  const tipo = String(b.tipo ?? ''), contato = String(b.contato ?? '').trim(), mensagem = String(b.mensagem ?? '').trim();
  if (!Object.hasOwn(DIREITOS, tipo)) return { erro: 'Escolha o tipo de pedido.', status: 400 };
  if (contato.length > 254 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(contato)) return { erro: 'Informe um e-mail válido para a resposta.', status: 400 };
  if (mensagem.length < 10 || mensagem.length > 2000) return { erro: 'Descreva o pedido em 10 a 2000 caracteres.', status: 400 };
  const agora = new Date(), prazo = new Date(+agora + 15 * 864e5).toISOString().slice(0, 10), protocolo = `${agora.toISOString().slice(0, 10).replace(/-/g, '')}-${[...crypto.getRandomValues(new Uint8Array(5))].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  // O teto do dia vai na própria gravação: uma enxurrada de pedidos falsos não enche o banco.
  const ok = await db.prepare("INSERT INTO pedido_titular (protocolo, quando, prazo, tipo, contato, mensagem) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM pedido_titular WHERE quando >= ?7) < 100 RETURNING protocolo")
    .bind(protocolo, agora.toISOString(), prazo, tipo, contato, mensagem, agora.toISOString().slice(0, 10)).first();
  return ok ? { protocolo, prazo } : { erro: 'Muitos pedidos hoje. Tente amanhã.', status: 429 };
}
export const listarPedidos = async (db: D1) => (await db.prepare("SELECT * FROM pedido_titular ORDER BY situacao = 'encerrado', quando LIMIT 100").bind().all()).results;
export const encerrarPedido = (db: D1, protocolo: string) => db.prepare("UPDATE pedido_titular SET situacao = 'encerrado', encerrado = ? WHERE protocolo = ?").bind(new Date().toISOString(), protocolo).run();
