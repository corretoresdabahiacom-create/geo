import type { Achado, Biografia, Censo, Consulta, Resultado } from '../src/tipos';

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'del', 'della', 'von', 'van']);
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const palavras = (s: string) => semAcento(s).split(/[^a-z]+/).filter(p => p.length > 1 && !PARTICULAS.has(p));

async function json(url: string): Promise<any> {
  const r = await fetch(url, {
    headers: { 'User-Agent': 'GeneaBrasilAI/1.0 (https://geoneologia.corretoresdabahia-com.workers.dev)' },
    signal: AbortSignal.timeout(8000),
    cf: { cacheTtl: 86400, cacheEverything: true }
  } as RequestInit);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function censo(nome: string, tipo: Censo['tipo']): Promise<Censo | null> {
  const d = await json(`https://servicodados.ibge.gov.br/api/v3/nomes/2022/nome/${nome}?tipo=${tipo}&localidade=0`);
  if (!d) return null;
  const maiores = (l: any[] = []) => [...l].sort((a, b) => b.percent - a.percent).slice(0, 8)
    .map(({ nome, uf, percent, frequencia }) => ({ nome, uf, percent, frequencia }));
  return {
    nome: d.nome, tipo, frequencia: d.frequencia, rank: d.rank, idade: d.idade,
    ufs: maiores(d.top_ufs), municipios: maiores(d.top_munics),
    similares: (d.top_similares ?? []).map((s: any) => s.nome),
    decadas: (d.decadas ?? []).map((o: object) => { const [decada, total] = Object.entries(o)[0]; return { decada, total }; })
  };
}
async function ibge(c: Consulta): Promise<Censo[]> {
  const pedidos = palavras(c.sobrenome).slice(0, 3).map(p => censo(p, 'sobrenome'));
  const primeiro = palavras(c.nome)[0];
  if (primeiro) pedidos.push(censo(primeiro, 'nome'));
  return (await Promise.all(pedidos)).filter(x => x !== null);
}

const rotulo = (e: any): string | undefined => (e?.labels?.['pt-br'] ?? e?.labels?.pt ?? e?.labels?.en ?? Object.values(e?.labels ?? {})[0] as any)?.value;
const valor = (e: any, p: string) => e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value;
/** Data do Wikidata respeitando a precisão: 9 = ano, 10 = mês, 11 = dia. */
export function dataWiki(v: any): string | undefined {
  const m = /^([+-])0*(\d+)-(\d\d)-(\d\d)/.exec(v?.time ?? '');
  if (!m) return;
  const ano = m[2] + (m[1] === '-' ? ' a.C.' : '');
  if (v.precision >= 11) return `${m[4]}/${m[3]}/${ano}`;
  if (v.precision === 10) return `${m[3]}/${ano}`;
  return v.precision === 9 ? ano : `c. ${ano}`;
}
async function wikidata(c: Consulta): Promise<Biografia[]> {
  const api = 'https://www.wikidata.org/w/api.php?format=json&';
  const entidades = async (ids: string[], props: string) => ids.length
    ? (await json(`${api}action=wbgetentities&props=${props}&languages=pt-br|pt|en&languagefallback=1&ids=${ids.join('|')}`)).entities : {};
  // Seres humanos (Q5) do Brasil, do Império do Brasil, de Portugal ou do Reino de Portugal.
  const q = `${palavras(`${c.nome} ${c.sobrenome}`).join(' ')} haswbstatement:P31=Q5 haswbstatement:P27=Q155|P27=Q217230|P27=Q45|P27=Q45670`;
  const s = await json(`${api}action=query&list=search&srlimit=20&srsearch=${encodeURIComponent(q)}`);
  const ids: string[] = (s?.query?.search ?? []).map((x: any) => x.title);
  const pessoas = await entidades(ids, 'labels|descriptions|claims');
  const noPeriodo = ids.map(id => pessoas[id]).filter(e => {
    if (!c.de && !c.ate) return true;
    const ano = Number(/^\+0*(\d+)/.exec(valor(e, 'P569')?.time ?? '')?.[1]);
    return ano >= Number(c.de || 0) && ano <= Number(c.ate || 9999);
  }).slice(0, 8);
  const ligados = [...new Set(noPeriodo.flatMap(e => ['P19', 'P22', 'P25'].map(p => valor(e, p)?.id)).filter(Boolean))];
  const nomes = await entidades(ligados as string[], 'labels');
  const nome = (e: any, p: string) => rotulo(nomes[valor(e, p)?.id]);
  return noPeriodo.map(e => ({
    titulo: rotulo(e) ?? e.id, url: `https://www.wikidata.org/wiki/${e.id}`,
    resumo: (e.descriptions?.['pt-br'] ?? e.descriptions?.pt ?? e.descriptions?.en)?.value ?? '',
    nascimento: dataWiki(valor(e, 'P569')), obito: dataWiki(valor(e, 'P570')),
    local: nome(e, 'P19'), pai: nome(e, 'P22'), mae: nome(e, 'P25')
  }));
}

async function acervo(c: Consulta): Promise<Achado[]> {
  const nome = palavras(c.sobrenome).join(' AND ');
  const lugar = palavras(c.lugar).join(' AND ');
  const q = `(${nome}) AND (genealogia OR nobiliarchia OR familias OR inventarios OR testamentos)${lugar ? ` AND (${lugar})` : ''} AND mediatype:texts`;
  const d = await json(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=year&fl[]=creator&rows=8&output=json`);
  return (d?.response?.docs ?? []).map((o: any) => ({
    titulo: String(o.title).slice(0, 160), url: `https://archive.org/details/${encodeURIComponent(o.identifier)}`,
    resumo: [o.creator].flat().filter(Boolean).join('; ').slice(0, 120), ano: o.year && String(o.year)
  }));
}

const ENTIDADES: Record<string, string> = { '&quot;': '"', '&#039;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' };
async function wikipedia(c: Consulta): Promise<Achado[]> {
  const q = `${c.nome} ${c.sobrenome} ${c.lugar} (família OR genealogia)`.replace(/\s+/g, ' ').trim();
  const d = await json(`https://pt.wikipedia.org/w/api.php?format=json&action=query&list=search&srlimit=6&srsearch=${encodeURIComponent(q)}`);
  return (d?.query?.search ?? []).map((a: any) => ({
    titulo: a.title, url: `https://pt.wikipedia.org/?curid=${a.pageid}`,
    resumo: a.snippet.replace(/<[^>]+>/g, '').replace(/&(quot|#039|lt|gt|amp);/g, (m: string) => ENTIDADES[m])
  }));
}

/** Consulta todas as fontes ao mesmo tempo; a queda de uma não derruba as outras. */
export async function buscar(c: Consulta): Promise<Resultado> {
  const falhas: string[] = [];
  const tentar = <T,>(fonte: string, p: Promise<T[]>) => p.catch((e): T[] => { console.error(fonte, e); falhas.push(fonte); return []; });
  const [censo, pessoas, obras, artigos] = await Promise.all([
    tentar('IBGE', ibge(c)), tentar('Wikidata', wikidata(c)), tentar('Internet Archive', acervo(c)), tentar('Wikipédia', wikipedia(c))
  ]);
  return { censo, pessoas, obras, artigos, falhas };
}
