import type { Consulta } from '../src/tipos';
import { buscar } from './fontes';
import { orientar, transcrever, type Modelo } from './ia';

type Limite = { limit(o: { key: string }): Promise<{ success: boolean }> };
export type Env = { AI: Modelo; LIMITE_BUSCA: Limite; LIMITE_IA: Limite };

const MAX_CORPO = 4_000_000;
const erro = (status: number, mensagem: string) => Response.json({ erro: mensagem }, { status });

/** Lê o corpo sem confiar no Content-Length, parando ao passar do limite. */
async function corpo(req: Request): Promise<any> {
  let total = 0; const partes: Uint8Array[] = [];
  const leitor = req.body?.getReader();
  for (let p = await leitor?.read(); p && !p.done; p = await leitor!.read()) {
    if ((total += p.value.length) > MAX_CORPO) { await leitor!.cancel(); return null; }
    partes.push(p.value);
  }
  try { return JSON.parse(await new Blob(partes as BlobPart[]).text()); } catch { return {}; }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const key = req.headers.get('CF-Connecting-IP') ?? 'local';

    if (url.pathname === '/api/buscar' && req.method === 'GET') {
      const campo = (k: string) => (url.searchParams.get(k) ?? '').trim().slice(0, 80);
      const c: Consulta = { nome: campo('nome'), sobrenome: campo('sobrenome'), lugar: campo('lugar'), de: campo('de'), ate: campo('ate') };
      if (!/\p{L}{2}/u.test(c.sobrenome)) return erro(400, 'Informe um sobrenome.');
      if (![c.de, c.ate].every(a => /^(\d{4})?$/.test(a))) return erro(400, 'Os anos devem ter quatro algarismos.');
      if (!(await env.LIMITE_BUSCA.limit({ key })).success) return erro(429, 'Muitas buscas seguidas. Espere um minuto.');
      return Response.json(await buscar(c));
    }

    if ((url.pathname === '/api/transcrever' || url.pathname === '/api/orientar') && req.method === 'POST') {
      if (!(await env.LIMITE_IA.limit({ key })).success) return erro(429, 'Muitos pedidos à IA. Espere um minuto.');
      const b = await corpo(req);
      if (!b) return erro(413, 'Imagem grande demais.');
      try {
        if (url.pathname === '/api/orientar') {
          if (typeof b.pergunta !== 'string' || !b.pergunta.trim()) return erro(400, 'Escreva a pergunta.');
          return Response.json({ resposta: await orientar(env.AI, b.pergunta.slice(0, 1500)) });
        }
        if (typeof b.imagem !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(b.imagem)) return erro(400, 'Envie uma imagem JPG, PNG ou WebP.');
        return Response.json(await transcrever(env.AI, b.imagem));
      } catch (e) {
        console.error(url.pathname, e);
        return erro(502, 'A IA não respondeu agora. A cota gratuita do dia pode ter acabado; tente mais tarde.');
      }
    }
    return erro(404, 'Rota inexistente.');
  }
};
