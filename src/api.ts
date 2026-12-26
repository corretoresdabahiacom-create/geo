import type { Evento } from './tipos';

const pedir = (rota: string, corpo?: unknown) => fetch(`/api/${rota}`, corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : undefined)
  .catch(() => { throw new Error('Sem conexão. Verifique a internet e tente de novo.'); });
const falha = async (r: Response) => new Error((await r.json().catch(() => null))?.erro ?? 'O serviço não respondeu. Tente de novo em instantes.');

export async function api<T>(rota: string, corpo?: unknown): Promise<T> {
  const r = await pedir(rota, corpo);
  if (!r.ok) throw await falha(r);
  return r.json().catch(() => { throw new Error('O serviço não respondeu. Tente de novo em instantes.'); });
}
/** Lê a resposta linha a linha: cada fonte ou IA aparece assim que responde. */
export async function fluxo<T = Evento>(rota: string, cada: (e: T) => void, corpo?: unknown): Promise<void> {
  const r = await pedir(rota, corpo); if (!r.ok || !r.body) throw await falha(r);
  const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader(); let resto = '';
  for (let p = await leitor.read(); !p.done; p = await leitor.read()) { const l = (resto + p.value).split('\n'); resto = l.pop()!; l.filter(Boolean).forEach(x => cada(JSON.parse(x))); }
}
