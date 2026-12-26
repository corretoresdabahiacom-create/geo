import type { Censo, Consulta, Pais, Registro } from '../../src/tipos';
import { palavras } from '../../src/nomes';
import { type Conector, curto, json, nomeCompleto, type Pedido } from './base';

const ou = (l: string[]) => l.length > 1 ? `(${l.join(' OR ')})` : l[0] ?? '';
const e = (s: string) => palavras(s).join(' AND ');
/** "(souza OR sousa)" ou "bezerra menezes", conforme haja variantes. */
const sobrenomeOu = (p: Pedido, junta = ' AND ') => p.sobrenomes.length > 1 ? ou(p.sobrenomes.map(s => palavras(s).join(' '))) : palavras(p.sobrenome).join(junta);
const temSobrenome = (c: Consulta) => palavras(c.sobrenome).length > 0;

const ibge: Conector = {
  id: 'ibge', nome: 'IBGE, Censo 2022', instituicao: 'Instituto Brasileiro de Geografia e Estatística', paises: ['BR'], natureza: 'documental',
  dados: 'Frequência de nomes e sobrenomes por município, estado e década', limite: 'Não publicado', docs: 'https://censo2022.ibge.gov.br/nomes', prova: { sobrenome: 'Cavalcanti' },
  async buscar(p) {
    const um = async (nome: string, tipo: Censo['tipo']): Promise<Censo | null> => {
      const d = await json(`https://servicodados.ibge.gov.br/api/v3/nomes/2022/nome/${nome}?tipo=${tipo}&localidade=0`);
      if (!d) return null;
      const maiores = (l: any[] = []) => [...l].sort((a, b) => b.percent - a.percent).slice(0, 8).map(({ nome, uf, percent, frequencia }) => ({ nome, uf, percent, frequencia }));
      return { nome: d.nome, tipo, frequencia: d.frequencia, rank: d.rank, idade: d.idade, ufs: maiores(d.top_ufs), municipios: maiores(d.top_munics),
        similares: (d.top_similares ?? []).map((s: any) => s.nome),
        decadas: (d.decadas ?? []).map((o: object) => { const [decada, total] = Object.entries(o)[0]; return { decada, total }; }) };
    };
    const primeiro = palavras(p.nome)[0];
    const pedidos = [...palavras(p.sobrenome).slice(0, 3).map(s => um(s, 'sobrenome')), ...(primeiro ? [um(primeiro, 'nome')] : [])];
    return { censo: (await Promise.all(pedidos)).filter(x => x !== null) };
  }
};

const CIDADANIAS: Partial<Record<Pais, string[]>> = { BR: ['Q155', 'Q217230'], PT: ['Q45', 'Q45670'], IT: ['Q38', 'Q172579'], ES: ['Q29'], DE: ['Q183', 'Q43287'], FR: ['Q142'], PL: ['Q36'], AT: ['Q40', 'Q28513'],
  US: ['Q30'], GB: ['Q145'], IE: ['Q27'], NL: ['Q55'], BE: ['Q31'], CH: ['Q39'], SE: ['Q34'], NO: ['Q20'], UA: ['Q212'], RU: ['Q159', 'Q34266'], JP: ['Q17'], CA: ['Q16'], AR: ['Q414'], UY: ['Q77'], PY: ['Q733'], CL: ['Q298'] };
const valor = (x: any, p: string) => x?.claims?.[p]?.[0]?.mainsnak?.datavalue?.value;
const rotulo = (x: any): string | undefined => (x?.labels?.['pt-br'] ?? x?.labels?.pt ?? x?.labels?.en ?? Object.values(x?.labels ?? {})[0] as any)?.value;
/** Data do Wikidata respeitando a precisão: 9 = ano, 10 = mês, 11 = dia. */
export function dataWiki(v: any): string | undefined {
  const m = /^([+-])0*(\d+)-(\d\d)-(\d\d)/.exec(v?.time ?? '');
  if (!m) return;
  const a = m[2] + (m[1] === '-' ? ' a.C.' : '');
  if (v.precision >= 11) return `${m[4]}/${m[3]}/${a}`;
  if (v.precision === 10) return `${m[3]}/${a}`;
  return v.precision === 9 ? a : `c. ${a}`;
}
const wikidata: Conector = {
  id: 'wikidata', nome: 'Wikidata', instituicao: 'Wikimedia Foundation', paises: [], natureza: 'colaborativa',
  dados: 'Pessoas notáveis: filiação, cônjuge, datas, lugares e sepultamento', limite: 'Uso moderado, com identificação', docs: 'https://www.wikidata.org/wiki/Wikidata:Data_access', prova: { sobrenome: 'Cavalcanti' },
  async buscar(p) {
    const api = 'https://www.wikidata.org/w/api.php?format=json&';
    const ler = async (ids: string[], props: string) => ids.length ? (await json(`${api}action=wbgetentities&props=${props}&languages=pt-br|pt|en&languagefallback=1&ids=${ids.join('|')}`))?.entities ?? {} : {};
    const cid = CIDADANIAS[p.pais as Pais];
    const q = [palavras(p.nome).join(' '), sobrenomeOu(p, ' '), 'haswbstatement:P31=Q5', cid && `haswbstatement:${cid.map(c => `P27=${c}`).join('|')}`].filter(Boolean).join(' ');
    const s = await json(`${api}action=query&list=search&srlimit=20&srsearch=${encodeURIComponent(q)}`);
    if (s?.error) throw new Error(curto(s.error.info));
    const ids: string[] = (s?.query?.search ?? []).map((x: any) => x.title), pessoas = await ler(ids, 'labels|descriptions|claims');
    const PROPS = ['P19', 'P20', 'P22', 'P25', 'P26', 'P27', 'P106', 'P119'];
    const achadas = ids.map(id => pessoas[id]).filter(Boolean);
    const nomes = await ler([...new Set(achadas.flatMap(x => PROPS.map(k => valor(x, k)?.id)).filter(Boolean))].slice(0, 50) as string[], 'labels');
    return { registros: achadas.map((x): Registro => {
      const n = (k: string) => rotulo(nomes[valor(x, k)?.id]), nome = rotulo(x) ?? x.id;
      return { fonte: 'wikidata', tipo: 'pessoa', natureza: 'colaborativa', titulo: nome, url: `https://www.wikidata.org/wiki/${x.id}`, instituicao: 'Wikidata',
        resumo: curto((x.descriptions?.['pt-br'] ?? x.descriptions?.pt ?? x.descriptions?.en)?.value),
        pessoa: { nome, nascimento: dataWiki(valor(x, 'P569')), local: n('P19'), obito: dataWiki(valor(x, 'P570')), localObito: n('P20'), sepultamento: n('P119'), pai: n('P22'), mae: n('P25'), conjuge: n('P26'), profissao: n('P106'), nacionalidade: n('P27') } };
    }) };
  }
};

const archive: Conector = {
  id: 'archive', nome: 'Internet Archive', instituicao: 'Internet Archive', paises: [], natureza: 'nao_verificada',
  dados: 'Livros de genealogia, nobiliarquias e inventários digitalizados', limite: 'Uso moderado', docs: 'https://archive.org/advancedsearch.php', prova: { sobrenome: 'Cavalcanti' }, aceita: temSobrenome,
  async buscar(p) {
    const lugar = e(p.lugar);
    // Só título e assunto: no texto integral e na descrição vêm obras sem relação com a família.
    const em = (v: string) => `(title:(${v}) OR subject:(${v}))`;
    const q = `${em(sobrenomeOu(p))} AND ${em('genealogia OR genealogy OR genealogie OR nobiliarchia OR nobiliario OR familia OR familias OR imigrantes')}${lugar && ` AND (${lugar})`} AND mediatype:texts`;
    const d = await json(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=year&fl[]=creator&rows=8&output=json`);
    return { registros: (d?.response?.docs ?? []).map((o: any): Registro => ({ fonte: 'archive', tipo: 'livro', natureza: 'nao_verificada', titulo: curto(o.title), url: `https://archive.org/details/${encodeURIComponent(o.identifier)}`,
      instituicao: 'Internet Archive', resumo: curto(o.creator, 120), data: o.year && String(o.year), imagem: `https://archive.org/services/img/${encodeURIComponent(o.identifier)}` })) };
  }
};

const wikipedia: Conector = {
  id: 'wikipedia', nome: 'Wikipédia', instituicao: 'Wikimedia Foundation', paises: [], natureza: 'colaborativa',
  dados: 'Artigos sobre famílias e pessoas', limite: 'Uso moderado, com identificação', docs: 'https://www.mediawiki.org/wiki/API:Search', prova: { sobrenome: 'Cavalcanti' },
  async buscar(p) {
    const q = `${p.nome ? `${nomeCompleto(p)} ${p.lugar}` : `intitle:"${p.sobrenome}" ${p.lugar} (sobrenome OR apelido OR genealogia OR "família ${p.sobrenome}")`}`.replace(/\s+/g, ' ').trim();
    // A categoria "Pessoas vivas" da própria Wikipédia diz quem não pode ser mostrado.
    const d = await json(`https://pt.wikipedia.org/w/api.php?format=json&action=query&generator=search&gsrlimit=10&prop=extracts%7Ccategories&exintro=1&explaintext=1&exchars=220&exlimit=max&cllimit=max&clcategories=${encodeURIComponent('Categoria:Pessoas vivas')}&gsrsearch=${encodeURIComponent(q)}`);
    return { registros: Object.values<any>(d?.query?.pages ?? {}).sort((a, b) => a.index - b.index).map((a): Registro => ({ fonte: 'wikipedia', tipo: 'pagina', natureza: 'colaborativa', titulo: a.title, url: `https://pt.wikipedia.org/?curid=${a.pageid}`, instituicao: 'Wikipédia em português', resumo: curto(a.extract, 240), viva: !!a.categories?.length })) };
  }
};

const ddb: Conector = {
  id: 'ddb', nome: 'Biblioteca Digital Alemã', instituicao: 'Deutsche Digitale Bibliothek', paises: ['DE'], natureza: 'nao_verificada',
  dados: 'Processos de emigração e fichas pessoais de arquivos alemães', limite: 'Não publicado', docs: 'https://api.deutsche-digitale-bibliothek.de/', prova: { sobrenome: 'Schmidt' }, aceita: temSobrenome,
  async buscar(p) {
    const nome = e(p.nome), q = `${sobrenomeOu(p)}${nome && ` AND ${nome}`} AND (Auswanderung OR Auswanderer OR Personenakte OR Standesamt OR Kirchenbuch)`;
    const d = await json(`https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select?rows=10&fl=id,label,view,provider,objecttype&q=${encodeURIComponent(q)}`);
    return { registros: (d?.response?.docs ?? []).map((o: any): Registro => {
      const vista: string[] = o.view ?? [], titulo = curto(o.label), emigrou = /auswander|brasil/i.test(vista.join(' ') + titulo);
      return { fonte: 'ddb', tipo: emigrou ? 'imigracao' : 'documento', natureza: 'nao_verificada', pais: 'DE', titulo, url: `https://www.deutsche-digitale-bibliothek.de/item/${o.id}`, instituicao: curto(o.provider, 90),
        resumo: curto(vista.filter(v => v.includes('>>') || /\bNr\b/.test(v)), 260), data: vista.find(v => /^\D{0,12}\d{4}(\s*[-–]\s*\d{4})?$/.test(v)) };
    }) };
  }
};

const gnd: Conector = {
  id: 'gnd', nome: 'GND, autoridades alemãs', instituicao: 'Biblioteca Nacional da Alemanha, via lobid', paises: ['DE', 'AT', 'CH'], natureza: 'nao_verificada',
  dados: 'Pessoas com datas, lugares e profissão', limite: 'Não publicado', docs: 'https://lobid.org/gnd/api', prova: { sobrenome: 'Schmidt' }, aceita: temSobrenome,
  async buscar(p) {
    const nome = e(p.nome), d = await json(`https://lobid.org/gnd/search?format=json&size=8&filter=type:DifferentiatedPerson&q=${encodeURIComponent(`preferredName:(${sobrenomeOu(p)}${nome && ` AND ${nome}`})`)}`);
    return { registros: (d?.member ?? []).map((o: any): Registro => {
      const n = o.preferredNameEntityForThePerson, r = (k: string) => o[k]?.[0]?.label, nome = curto([n?.forename?.join(' '), n?.prefix, n?.surname?.join(' ')].filter(Boolean).join(' ') || o.preferredName);
      return { fonte: 'gnd', tipo: 'pessoa', natureza: 'nao_verificada', titulo: nome, url: `https://lobid.org/gnd/${o.gndIdentifier}`, instituicao: 'Biblioteca Nacional da Alemanha', resumo: curto(o.biographicalOrHistoricalInformation),
        pessoa: { nome, nascimento: iso(o.dateOfBirth?.[0]), obito: iso(o.dateOfDeath?.[0]), local: r('placeOfBirth'), localObito: r('placeOfDeath'), profissao: r('professionOrOccupation') } };
    }) };
  }
};
const iso = (d?: string) => d?.replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1');

const suecia: Conector = {
  id: 'suecia', nome: 'Arquivo Nacional da Suécia', instituicao: 'Riksarkivet', paises: ['SE'], natureza: 'nao_verificada',
  dados: 'Catálogo de documentos dos arquivos suecos', limite: 'Não publicado', docs: 'https://github.com/Riksarkivet/dataplattform/wiki/Search-API', prova: { sobrenome: 'Lindqvist' }, aceita: temSobrenome,
  async buscar(p) {
    const d = await json(`https://data.riksarkivet.se/api/records?max=10&text=${encodeURIComponent(`${nomeCompleto(p)} ${p.lugar}`.trim())}`);
    return { registros: (d?.items ?? []).slice(0, 10).map((o: any): Registro => ({ fonte: 'suecia', tipo: 'documento', natureza: 'nao_verificada', pais: 'SE', titulo: curto(o.caption ?? [o.metadata?.hierarchy?.map((h: any) => h.caption).join(', '), o.metadata?.referenceCode].filter(Boolean).join(' · ')),
      url: o._links?.html ?? `https://sok.riksarkivet.se/arkiv/${o.id}`, instituicao: curto(o.metadata?.archivalInstitution?.[0]?.caption ?? 'Riksarkivet', 90), resumo: curto(o.metadata?.note, 220), data: curto(o.metadata?.date, 40) })) };
  }
};

const arquivopt: Conector = {
  id: 'arquivopt', nome: 'Arquivo.pt', instituicao: 'Fundação para a Ciência e a Tecnologia', paises: ['PT', 'BR'], natureza: 'nao_verificada',
  dados: 'Páginas portuguesas preservadas, com sites de genealogia já extintos', limite: '250 pedidos a cada 3 minutos', docs: 'https://github.com/arquivo/pwa-technologies/wiki/Arquivo.pt-API', prova: { sobrenome: 'Pereira de Souza' }, aceita: temSobrenome,
  async buscar(p) {
    const d = await json(`https://arquivo.pt/textsearch?maxItems=10&dedupValue=1&dedupField=title&q=${encodeURIComponent(`"${nomeCompleto(p)}" genealogia ${p.lugar}`.trim())}`, {}, 12000);
    return { registros: (d?.response_items ?? []).map((o: any): Registro => ({ fonte: 'arquivopt', tipo: 'pagina', natureza: 'nao_verificada', titulo: curto(o.title) || curto(o.originalURL, 90), url: o.linkToArchive, instituicao: 'Arquivo.pt', resumo: curto(o.snippet ?? o.originalURL, 220),
      data: /^\d{8}/.test(o.tstamp ?? '') ? `preservada em ${o.tstamp.slice(0, 4)}` : undefined })) };
  }
};

const EVENTOS: [RegExp, string][] = [[/overlijden|death/i, 'óbito'], [/geboorte|birth/i, 'nascimento'], [/doop|baptism/i, 'batismo'], [/huwelijk|trouw|marriage/i, 'casamento'], [/begra|burial|funeral/i, 'sepultamento'], [/signature/i, 'assinatura']];
const openarch: Conector = {
  id: 'openarch', nome: 'Open Archives', instituicao: 'Coret Genealogie, arquivos holandeses e belgas', paises: ['NL', 'BE'], natureza: 'transcrita',
  dados: 'Registros civis e paroquiais transcritos: nome, papel, data e lugar', limite: '4 pedidos por segundo', docs: 'https://www.openarchieven.nl/api/', prova: { sobrenome: 'Wanderley' }, aceita: temSobrenome,
  async buscar(p) {
    // Muitas fichas vêm sem prenome ("#### Schmidt"): pede mais e fica com as dez primeiras com nome.
    const faixa = p.de || p.ate ? ` ${p.de || '1500'}-${p.ate || '1950'}` : '';
    const d = await json(`https://api.openarch.nl/1.1/records/search.json?number=50&lang=en&name=${encodeURIComponent(nomeCompleto(p) + faixa)}`);
    return { registros: (d?.response?.docs ?? []).filter((o: any) => /^\p{L}/u.test(o.personname ?? '')).slice(0, 10).map((o: any): Registro => {
      const t = o.eventdate ?? {}, data = [t.day, t.month, t.year].filter(Boolean).map((n: number) => String(n).padStart(2, '0')).join('/'), ev = EVENTOS.find(([r]) => r.test(o.eventtype ?? ''))?.[1] ?? o.eventtype ?? 'registro', lugar = curto(o.eventplace, 60);
      return { fonte: 'openarch', tipo: ev === 'sepultamento' ? 'cemiterio' : 'civil', natureza: 'transcrita', pais: 'NL', titulo: `${curto(o.personname)}: ${ev}`, url: o.url, instituicao: curto(o.archive_org ?? o.archive, 90), resumo: curto([o.relationtype, o.sourcetype], 120), data, local: lugar,
        pessoa: { nome: curto(o.personname), ...(ev === 'nascimento' || ev === 'batismo' ? { nascimento: data, local: lugar } : ev === 'óbito' ? { obito: data, localObito: lugar } : ev === 'casamento' ? { casamento: data } : {}) } };
    }) };
  }
};

const reinounido: Conector = {
  id: 'reinounido', nome: 'The National Archives', instituicao: 'Arquivo Nacional do Reino Unido', paises: ['GB'], natureza: 'nao_verificada',
  dados: 'Catálogo com militares, naturalizações e testamentos', limite: '3000 pedidos por dia', docs: 'https://discovery.nationalarchives.gov.uk/API/sandbox/index', prova: { sobrenome: 'Pereira' }, aceita: temSobrenome,
  async buscar(p) {
    const d = await json(`https://discovery.nationalarchives.gov.uk/API/search/records?sps.resultsPageSize=10&sps.searchQuery=${encodeURIComponent(`${nomeCompleto(p)} ${p.lugar}`.trim())}`);
    return { registros: (d?.records ?? []).map((o: any): Registro => ({ fonte: 'reinounido', tipo: /naturali[sz]|alien|passenger/i.test(`${o.title} ${o.description}`) ? 'imigracao' : 'documento', natureza: 'nao_verificada', pais: 'GB', titulo: curto(o.title) || curto(o.description),
      url: `https://discovery.nationalarchives.gov.uk/details/r/${o.id}`, instituicao: curto(o.heldBy, 90) || 'The National Archives', resumo: curto([o.reference, o.description], 220), data: curto(o.coveringDates, 40) })) };
  }
};

export const ABERTOS = [ibge, wikidata, archive, wikipedia, arquivopt, ddb, gnd, openarch, suecia, reinounido];
