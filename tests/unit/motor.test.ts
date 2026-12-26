// Todos os cenários abaixo usam pessoas FICTÍCIAS, criadas para teste.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/cache', () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() })); // IndexedDB não existe no Node
import worker, { type Env } from '../../worker/index';
import { dataWiki } from '../../worker/conectores/abertos';
import { CONECTORES } from '../../worker/conectores';
import { podeEstarViva as registroVivo } from '../../worker/conectores/base';
import { ACERVOS } from '../../src/acervos';
import { analisar } from '../../src/nacionalidade';
import { caminhos, dicasDe, paisDe, possiveisParentes, sugerirGenitor } from '../../src/dicas';
import { moldarFotos } from '../../src/fotos';
import { materialDeNomes } from '../../src/Quadro';
import { analisarSobrenomes, sobrenomesDe } from '../../src/sobrenomes';
import { acrescentar, aplicar, excluir, ligar, lugaresPara, type Documento, moldarDocumentos, descendentes, juntar, type Laco, linhaDireta, parentesco, type Pessoa, pessoaVazia, podeEstarViva, semVivos } from '../../src/familia';
import { provar } from '../../src/prova';
import { deGedcom, deGedcomX, paraGedcom, paraGedcomX } from '../../src/gedcom';
import { grafias } from '../../src/grafias';
import { compararNomes, equivalentes, jaroWinkler, levenshtein, metafone, soundex } from '../../src/nomes';
import type { Consulta, Evento, Registro, Transcricao } from '../../src/tipos';
import { avaliar, comparar, cruzar, PESOS } from '../../src/vinculo';
import { bancoReal } from './d1';

const livre = { limit: async () => ({ success: true }) }, cheio = { limit: async () => ({ success: false }) };
const banco = (linhas: any[] = []) => { const s: any = { bind: () => s, all: async () => ({ results: linhas }), first: async () => null, run: async () => ({}) }; return { prepare: vi.fn(() => s), batch: vi.fn(async () => {}) }; };
const env = (extra: Partial<Env> = {}): Env => ({ AI: { run: vi.fn() }, DB: banco(), LIMITE_BUSCA: livre, LIMITE_IA: livre, LIMITE_FONTE: livre, LIMITE_ADMIN: livre, LIMITE_IA_DIA: '400', ...extra });
const ctx = { waitUntil: (p: Promise<unknown>) => { p.catch(() => {}); } };
const pedir = (rota: string, e = env(), corpo?: unknown, headers: Record<string, string> = {}) => worker.fetch(new Request(`https://x/api/${rota}`, { headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(corpo ? { method: 'POST', body: JSON.stringify(corpo) } : {}) }), e, ctx);
const eventos = async (r: Response): Promise<Evento[]> => (await r.text()).trim().split('\n').map(l => JSON.parse(l));
const pessoa = (x: Partial<Pessoa>): Pessoa => ({ ...pessoaVazia(), ...x });
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('nomes', () => {
  it('distâncias e chaves fonéticas', () => {
    expect(levenshtein('souza', 'sousa')).toBe(1); expect(levenshtein('', 'abc')).toBe(3);
    expect(jaroWinkler('martha', 'marhta')).toBeCloseTo(.961, 2); expect(jaroWinkler('abc', 'xyz')).toBe(0);
    expect(soundex('Robert')).toBe('R163'); expect(soundex('Rupert')).toBe('R163'); expect(soundex('')).toBe('');
    for (const [a, b] of [['Souza', 'Sousa'], ['Giuliani', 'Juliani'], ['Schmitt', 'Schmit'], ['Philippe', 'Felipe'], ['Queiroz', 'Queiros']]) expect(metafone(a)).toBe(metafone(b));
  });
  it('reconhece o mesmo nome em outra língua e explica', () => {
    expect(equivalentes('João')).toEqual(expect.arrayContaining(['juan', 'giovanni', 'johann']));
    const r = compararNomes('João da Silva', 'Juan Silva'); expect(r.valor).toBeGreaterThan(.9); expect(r.motivo).toContain('outra língua');
    expect(compararNomes('João Silva', 'Pedro Oliveira').valor).toBe(0);
  });
  it('grafias são hipóteses com motivo', () => {
    expect(grafias('Souza').map(g => g.grafia)).toContain('sousa'); expect(grafias('Bagnoli').map(g => g.grafia)).toContain('banholi');
    expect(grafias('Müller').map(g => g.grafia)).toContain('mueller'); expect(grafias('Souza').every(g => g.motivo)).toBe(true); expect(grafias('Bezerra de Menezes')).toEqual([]);
  });
});

describe('cruzamento de registros', () => {
  const r = (fonte: string, p: Registro['pessoa']): Registro => ({ fonte, tipo: 'pessoa', natureza: 'nao_verificada', titulo: p!.nome, url: `https://t/${fonte}/${JSON.stringify(p)}`, instituicao: fonte, pessoa: p });
  it('nascimento e casamento da mesma pessoa em países diferentes', () => {
    const v = comparar({ nome: 'João da Silva', nascimento: '1885', pai: 'Manoel da Silva', mae: 'Rosa Pereira' }, { nome: 'Juan Silva', nascimento: '1886', pai: 'Manuel Silva', mae: 'Rosa Pereyra' });
    expect(v.nivel).toBe('forte'); expect(v.favor.join()).toContain('Nascimento');
  });
  it('só o nome nunca dá correspondência forte', () => { const v = comparar({ nome: 'João Silva' }, { nome: 'João Silva' }); expect(v.nivel).toBe('possivel'); expect(v.pontos).toBe(60); expect(v.contra.join()).toContain('Só o nome'); });
  it('separa homônimos', () => {
    const c = cruzar([r('a', { nome: 'José Lima', nascimento: '1850' }), r('b', { nome: 'José Lima', nascimento: '1910' }), r('c', { nome: 'Jose Lima', nascimento: '1851', obito: '1900' })], PESOS);
    expect(c.homonimos).toHaveLength(2); expect(c.mesmaPessoa).toHaveLength(1);
    expect(comparar({ nome: 'Ana Lima', mae: 'Rita Souza' }, { nome: 'Ana Lima', mae: 'Helga Braun' }).nivel).toBe('incompativel');
  });
  it('documento de catálogo não vira pessoa', () => { const v = avaliar({ nome: 'Julius Schmidt' }, { fonte: 'x', tipo: 'imigracao', natureza: 'nao_verificada', titulo: 'Schmidt, Julius Auswanderung', url: 'https://t', instituicao: 'x' }, PESOS, {}); expect(v.nivel).toBe('fraca'); expect(v.favor).toHaveLength(1); });
});

describe('busca em várias fontes', () => {
  const wd = (id: string, nasc: string, morte?: string) => ({ id, labels: { pt: { value: `Fulano ${id}` } }, claims: { P569: [{ mainsnak: { datavalue: { value: { time: `+${nasc}-01-17T00:00:00Z`, precision: 11 } } } }], ...(morte && { P570: [{ mainsnak: { datavalue: { value: { time: `+${morte}-01-01T00:00:00Z`, precision: 9 } } } }] }), P19: [{ mainsnak: { datavalue: { value: { id: 'Q9' } } } }] } });
  const urls: string[] = [];
  beforeEach(() => { urls.length = 0; vi.stubGlobal('fetch', async (u: string) => {
    urls.push(u);
    if (u.includes('ibge')) return u.includes('tipo=nome') ? new Response('', { status: 404 }) : Response.json({ nome: 'menezes', frequencia: 5, rank: 2, top_ufs: [{ nome: 'Acre', uf: 'AC', percent: .1, frequencia: 1 }, { nome: 'Sergipe', uf: 'SE', percent: .9, frequencia: 4 }] });
    if (u.includes('archive.org')) return new Response('', { status: 503 });
    if (u.includes('wikidata') && u.includes('list=search')) return Response.json({ query: { search: [{ title: 'Q1' }, { title: 'Q2' }, { title: 'Q3' }] } });
    if (u.includes('props=labels&')) return Response.json({ entities: { Q9: { labels: { pt: { value: 'Recife' } } } } });
    if (u.includes('wbgetentities')) return Response.json({ entities: { Q1: wd('Q1', '1850', '1900'), Q2: wd('Q2', '1980'), Q3: wd('Q3', '1700', '1760') } });
    if (u.includes('wikipedia')) return Response.json({ query: { pages: { 1: { index: 2, title: 'A', pageid: 1, extract: 'x "y"' }, 2: { index: 1, title: 'Fulano Vivo', pageid: 2, extract: 'z', categories: [{ title: 'Categoria:Pessoas vivas' }] } } } });
    if (u.includes('deutsche-digitale')) return Response.json({ response: { docs: [{ id: 'AB', label: ['Schmidt, Teste Auswanderung'], provider: ['Arquivo Teste'], view: ['Fundo >> Auswanderung', '1888'] }] } });
    if (u.includes('openarch')) return Response.json({ response: { docs: [{ personname: 'Jan Teste', eventtype: 'Overlijden', eventdate: { day: 2, month: 3, year: 1890 }, eventplace: ['Leiden'], archive: 'Arquivo', url: 'https://t/1' }] } });
    return new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
  }); });
  it('reúne o que responde, tolera queda, esconde vivos e mede cada fonte', async () => {
    const e = env(), l = await eventos(await pedir('buscar?nome=Zé&sobrenome=de%20Menezes&de=1800&ate=1900', e)), f = (id: string) => l.find(x => x.fonte === id)!;
    expect(l).toHaveLength(CONECTORES.length); expect(f('archive').estado).toBe('erro'); expect(f('suecia').estado).toBe('erro'); expect(f('nara').estado).toBe('sem_chave');
    expect(f('ibge').censo![0].ufs[0].uf).toBe('SE'); expect(f('wikidata').ocultos).toBe(1); expect(f('wikidata').registros!.map(r => r.titulo)).toEqual(['Fulano Q1']);
    expect(f('wikidata').registros![0].pessoa).toMatchObject({ nascimento: '17/01/1850', local: 'Recife' }); expect(f('wikipedia').registros!.map(x => x.resumo)).toEqual(['x "y"']); expect(f('wikipedia').ocultos).toBe(1);
    expect(f('ddb').registros![0]).toMatchObject({ tipo: 'imigracao', data: '1888' }); expect(f('openarch').registros![0].pessoa).toMatchObject({ obito: '02/03/1890' });
    expect(urls.some(u => u.includes('/nome/de?'))).toBe(false); expect(urls.filter(u => u.includes('archive.org'))).toHaveLength(2);
    await vi.waitFor(() => expect(e.DB.batch).toHaveBeenCalledOnce());
  });
  it('todas as fontes partem ao mesmo tempo', async () => {
    vi.stubGlobal('fetch', () => new Promise(ok => setTimeout(() => ok(new Response('', { status: 404 })), 120)));
    const t = Date.now(); await (await pedir('buscar?sobrenome=Lima')).text(); expect(Date.now() - t).toBeLessThan(900);
  });
  it('filtra por país, usa outras grafias e respeita fonte desligada', async () => {
    const l = await eventos(await pedir('buscar?sobrenome=Schmidt&pais=DE&grafias=1', env({ DB: banco([{ fonte: 'gnd', ativa: 0, prioridade: 0 }]) })));
    expect(l.find(x => x.fonte === 'ibge')!.estado).toBe('nao_se_aplica'); expect(l.find(x => x.fonte === 'gnd')!.estado).toBe('desligada');
    expect(decodeURIComponent(urls.find(u => u.includes('deutsche-digitale'))!)).toContain('(schmidt OR schmitt OR schmitz');
  });
  it('conector com chave só entra quando o segredo existe, e a chave não vaza', async () => {
    const r = await pedir('buscar?sobrenome=Lima&pais=US', env({ NARA_KEY: 'segredo-teste' })), t = await r.text();
    expect(t).toContain('"nara","nome":"National Archives Catalog","estado":"erro"'); expect(t).not.toContain('segredo-teste');
    expect(JSON.stringify(await (await pedir('fontes', env({ NARA_KEY: 'segredo-teste' }))).json())).not.toContain('segredo-teste');
  });
});

describe('limites, painel e IA', () => {
  const imagem = 'data:image/jpeg;base64,/9j/AAAA';
  it('recusa entrada inválida e excesso', async () => {
    expect((await pedir('buscar?lugar=Bahia')).status).toBe(400); expect((await pedir('buscar?sobrenome=Lima&de=abc')).status).toBe(400);
    expect((await pedir('buscar?sobrenome=Lima', env({ LIMITE_BUSCA: cheio }))).status).toBe(429); expect((await pedir('transcrever', env({ LIMITE_IA: cheio }), { imagem })).status).toBe(429);
    expect((await pedir('transcrever', env(), { imagem: 'https://malicioso/x.jpg' })).status).toBe(400); expect((await pedir('transcrever', env(), { imagem: 'A'.repeat(4_100_000) })).status).toBe(413); expect((await pedir('outra')).status).toBe(404);
  });
  const resposta = '```json\n{"tipo":"batismo","confianca":"talvez","data":"01/02/1890","pessoas":[{"nome":"Ana Teste","papel":"rainha"},{"nome":"José Teste","papel":"pai","idade":"não informada","profissao":"lavrador","nacionalidade":"vazio"},{"papel":"pai"}]}\n```';
  it('leitura do documento é organizada, com nova tentativa se a IA falhar', async () => {
    const AI = { run: vi.fn(async () => ({ choices: [{ message: { content: resposta } }] })) }, e = env({ AI, DB: bancoReal() });
    expect(await (await pedir('transcrever', e, { imagem })).json()).toMatchObject({ motor: 'workersai', confianca: 'baixa', evento: { data: '01/02/1890', lugar: '' }, pessoas: [{ nome: 'Ana Teste', papel: 'outro', idade: '' }, { nome: 'José Teste', papel: 'pai', idade: '', profissao: 'lavrador', nacionalidade: '' }] });
    AI.run.mockResolvedValueOnce({ choices: [{ message: { content: '{"tipo":"corta' } }] }); expect((await pedir('transcrever', e, { imagem })).status).toBe(200);
    AI.run.mockRejectedValue(new Error('cota')); expect((await pedir('transcrever', e, { imagem })).status).toBe(502);
  });
});

describe('proteção de pessoas vivas', () => {
  it('registros e fichas', () => {
    expect(registroVivo({ nome: 'A', nascimento: '1990' }, undefined, 2026)).toBe(true); expect(registroVivo({ nome: 'A' }, undefined, 2026)).toBe(true); expect(registroVivo({ nome: 'A', nascimento: '1990', obito: '2010' }, undefined, 2026)).toBe(false); expect(registroVivo({ nome: 'A' }, '1880', 2026)).toBe(false);
    const avo = pessoa({ nome: 'Avô' }), filho = pessoa({ nome: 'Filho', nascimento: '1900', pai: avo.id }), eu = pessoa({ nome: 'Eu', sobrenome: 'Teste', nascimento: '1990', notas: 'privado', pai: filho.id }), l = [avo, filho, eu];
    expect(podeEstarViva(avo, l, 2026)).toBe(false); expect(podeEstarViva(eu, l, 2026)).toBe(true); const g = paraGedcom(semVivos(l)); expect(g).toContain('Pessoa viva'); expect(g).not.toContain('privado'); expect(g).toContain('Filho');
  });
});

describe('árvore', () => {
  const [avo, ava, pai, tia, mae, eu, irma, meia, primo] = ['Avo', 'Ava', 'Pai', 'Tia', 'Mae', 'Eu', 'Irma', 'Meia', 'Primo'].map(nome => pessoa({ nome, sobrenome: 'Teste', sexo: ['Ava', 'Tia', 'Mae', 'Irma', 'Meia'].includes(nome) ? 'F' : 'M' }));
  Object.assign(pai, { pai: avo.id, mae: ava.id }); Object.assign(tia, { pai: avo.id, mae: ava.id }); Object.assign(eu, { pai: pai.id, mae: mae.id }); Object.assign(irma, { pai: pai.id, mae: mae.id }); Object.assign(meia, { pai: pai.id, mae: tia.id + 'x' }); Object.assign(primo, { mae: tia.id });
  const solto = pessoa({ nome: 'Outro', sobrenome: 'Teste' }), l = [avo, ava, pai, tia, mae, eu, irma, meia, primo, solto];
  it('parentesco só por vínculo registrado', () => {
    const q = (a: Pessoa, b: Pessoa) => parentesco(a, b, l);
    expect([q(pai, eu), q(eu, pai), q(ava, eu), q(eu, avo), q(irma, eu), q(meia, eu), q(tia, eu), q(eu, tia), q(primo, eu), q(pai, mae), q(solto, eu)]).toEqual(['pai', 'filho', 'avó', 'neto', 'irmã', 'meia-irmã', 'tia', 'sobrinho', 'primo de 1º grau', 'cônjuge ou companhia', null]);
    expect([...descendentes(avo.id, l)]).toContain(primo.id); expect(linhaDireta(avo.id, eu.id, new Map(l.map(p => [p.id, p])))!.map(p => p.nome)).toEqual(['Avo', 'Pai', 'Eu']);
  });
  const t = (pessoas: [string, string][]): Transcricao => ({ tipo: 'Assento de batismo', resumo: 'teste', literal: '', moderna: '', confianca: 'media', motor: 'x', evento: { data: '12/03/1890', lugar: 'Ilhéus' }, datas: [], lugares: [], duvidas: [], pessoas: pessoas.map(([nome, papel]) => ({ nome, papel: papel as any, idade: '', profissao: '', nacionalidade: '', origem: '' })) });
  it('grava só o aprovado e nunca troca vínculo existente', () => {
    const d = t([['Maria Teste', 'principal'], ['José Teste', 'pai'], ['Ana Teste', 'mae'], ['Rui Teste', 'padrinho']]), r = aplicar(d, d.pessoas.slice(0, 2).map(citada => ({ citada, alvo: '' })), [], false);
    expect(r.pessoas).toHaveLength(2); expect(r.pessoas[0]).toMatchObject({ nascimento: '12/03/1890', local: 'Ilhéus', pai: r.pessoas[1].id, mae: '' }); expect(r.pessoas[0].fontes[0]).toMatchObject({ tipo: 'nascimento', natureza: 'transcrita' });
    const s = aplicar(d, [{ citada: d.pessoas[0], alvo: eu.id }, { citada: d.pessoas[1], alvo: '' }], l, true); expect(s.pessoas.find(p => p.id === eu.id)!.pai).toBe(pai.id); expect(s.avisos[0]).toContain('mantido'); expect(eu.fontes).toHaveLength(0);
    const c = aplicar(d, [{ citada: d.pessoas[0], alvo: avo.id }, { citada: d.pessoas[1], alvo: eu.id }], l, true); expect(c.pessoas.find(p => p.id === avo.id)!.pai).toBe(''); expect(c.avisos.join()).toContain('ciclo');
  });
  it('GEDCOM 5.5.1, GEDCOM 7 e GEDCOM X vão e voltam', () => {
    const p = pessoa({ nome: 'José', sobrenome: 'Lima', sexo: 'M', nascimento: '12/03/1890', local: 'Ilhéus', sepultamento: 'Campo Santo', naturalizacao: '1920', notas: 'linha 1\nlinha 2', eventos: [{ data: '1908', lugar: 'Santos', texto: 'chegada' }], fontes: [{ tipo: 'outro', texto: 'Livro 3', url: 'https://t/1', natureza: 'documental' }] }), m = pessoa({ nome: 'Rosa', sobrenome: 'Dias', sexo: 'F', conjuges: [p.id], casamento: '1912' }); p.conjuges = [m.id]; p.casamento = '1912';
    const f = pessoa({ nome: 'Ana', sobrenome: 'Lima', nascimento: 'por volta de 1920', pai: p.id, mae: m.id });
    for (const v of ['5.5.1', '7.0'] as const) { const g = paraGedcom([p, m, f], v); expect(g).toContain('2 DATE 12 MAR 1890'); expect(g).toContain(`2 VERS ${v}`); expect(g.match(/ FAM$/gm)).toHaveLength(1);
      const [a, b, c] = deGedcom(g); expect(a).toMatchObject({ nome: 'José', sobrenome: 'Lima', sexo: 'M', nascimento: '12/03/1890', local: 'Ilhéus', sepultamento: 'Campo Santo', naturalizacao: '1920', casamento: '1912', notas: 'linha 1\nlinha 2', conjuges: [b.id], eventos: [{ data: '1908', lugar: 'Santos', texto: 'chegada' }] }); expect(a.fontes[0]).toMatchObject({ texto: 'Livro 3', url: 'https://t/1', natureza: 'documental' }); expect(c).toMatchObject({ nascimento: 'por volta de 1920', pai: a.id, mae: b.id }); }
    const [a, b, c] = deGedcomX(JSON.parse(JSON.stringify(paraGedcomX([p, m, f])))); expect(a).toMatchObject({ nome: 'José', nascimento: '12/03/1890', conjuges: [b.id] }); expect(c).toMatchObject({ pai: a.id, mae: b.id });
  });
});

describe('cidadania', () => {
  const linha = (...x: Partial<Pessoa>[]) => x.map(pessoa), txt = (a: ReturnType<typeof analisar>) => a.pontos.map(p => `${p.tipo}: ${p.texto}`).join('\n');
  it('naturalização antes do filho interrompe', () => {
    const a = analisar('IT', linha({ nome: 'Pietro', sexo: 'M', nascimento: '1870', naturalizacao: '10/02/1899' }, { nome: 'Carlo', sexo: 'M', nascimento: '05/05/1900' }, { nome: 'Eu', nascimento: '1980' })); expect(txt(a)).toContain('contra: Pietro se naturalizou'); expect(a.faltam.some(f => f.pessoa === 'Pietro' && f.documento.includes('naturalização'))).toBe(true); expect(a.cronologia.find(c => c.alerta)).toBeTruthy();
    expect(txt(analisar('IT', linha({ nome: 'Pietro', sexo: 'M', nascimento: '1870', naturalizacao: '1910' }, { nome: 'Carlo', nascimento: '1900' })))).toContain('favor: Carlo nasceu antes');
  });
  it('gerações e regras por país', () => {
    const q = (n: number) => linha(...Array.from({ length: n + 1 }, (_, i) => ({ nome: `P${i}`, sexo: 'M' as const, nascimento: String(1870 + i * 30) })));
    expect(analisar('PT', q(3)).via).toContain('bisneto'); expect(txt(analisar('IT', q(3)))).toContain('contra: Está além de duas gerações'); expect(txt(analisar('ES', q(2)))).toContain('outubro de 2025');
    const de = linha({ nome: 'Helga', sexo: 'F', nascimento: '1920' }, { nome: 'Rui', nascimento: '1945' }); expect(txt(analisar('DE', de, new Date(2026, 11, 26)))).toContain('verificar: Rui nasceu de mãe alemã antes de 24/05/1949'); expect(txt(analisar('DE', de, new Date(2027, 0, 2)))).toContain('contra: Rui nasceu de mãe alemã antes');
    for (const p of ['PT', 'IT', 'ES', 'DE', 'PL', 'FR', 'AT'] as const) expect(txt(analisar(p, q(2)))).not.toMatch(/tem direito|direito garantido/);
  });
});

it('acervos externos têm endereço válido e consulta preenchida', () => {
  const c = Object.fromEntries(['nome', 'sobrenome', 'lugar', 'de', 'ate', 'pai', 'mae', 'conjuge', 'casamento', 'obito', 'residencia', 'sepultamento', 'pais', 'grafias'].map(k => [k, ''])) as Consulta; c.nome = 'Ana'; c.sobrenome = 'Lima'; c.de = '1850';
  for (const a of ACERVOS) expect(() => new URL(typeof a.url === 'string' ? a.url : a.url(c))).not.toThrow();
  expect((ACERVOS[0].url as Function)(c)).toContain('q.surname=Lima&q.birthLikeDate.from=1850'); expect(new Set(CONECTORES.map(x => x.id)).size).toBe(CONECTORES.length);
});
it('datas do Wikidata seguem a precisão', () => { expect(dataWiki({ time: '+1850-00-00T00:00:00Z', precision: 9 })).toBe('1850'); expect(dataWiki({ time: '+1800-00-00T00:00:00Z', precision: 7 })).toBe('c. 1800'); expect(dataWiki(undefined)).toBeUndefined(); });

describe('prova da ligação', () => {
  const doc = (tipo: string, data: string, lugar: string, pessoas: [string, string, string?, string?][]): Transcricao => ({ tipo, resumo: 'documento fictício', literal: '', moderna: '', confianca: 'alta', motor: 'x', evento: { data, lugar }, datas: [], lugares: [], duvidas: [], pessoas: pessoas.map(([nome, papel, idade = '', origem = '']) => ({ nome, papel: papel as any, idade, profissao: '', nacionalidade: '', origem })) });
  const NASC = doc('Atto di nascita', '12/03/1862', 'Treviso', [['Giovanni Modello', 'principal'], ['Pietro Modello', 'pai'], ['Rosa Esempio', 'mae']]);
  const NAVIO = doc('Lista de passageiros', '05/11/1888', 'Santos', [['Giovanni Modello', 'principal', '26 anos', 'Treviso'], ['Maria Prova', 'conjuge', '22'], ['Luigi Modello', 'filho', '2 anos']]);
  const CASAM = doc('Assento de casamento', '10/02/1891', 'Campinas', [['João Modelo', 'principal', '', 'Treviso'], ['Pedro Modelo', 'pai'], ['Rosa Exemplo', 'mae'], ['Ana Teste', 'conjuge']]);
  const BATISMO = doc('Assento de batismo', '03/05/1893', 'Campinas', [['Antonio Modelo', 'principal'], ['João Modelo', 'pai'], ['Ana Teste', 'mae']]);
  const juntarDoc = (l: Pessoa[], t: Transcricao, alvos: Record<string, string>, conferida = true) => aplicar(t, t.pessoas.map(citada => ({ citada, alvo: alvos[citada.papel] ?? '' })), l, conferida).pessoas;
  const achar = (l: Pessoa[], nome: string) => l.find(p => `${p.nome} ${p.sobrenome}` === nome)!;
  function familia(conferida = true) { let l = juntarDoc([], NASC, {}, conferida); const g = achar(l, 'Giovanni Modello').id; l = juntarDoc(l, NAVIO, { principal: g }, conferida); l = juntarDoc(l, CASAM, { principal: g }, conferida); l = juntarDoc(l, BATISMO, { pai: g, mae: achar(l, 'Ana Teste').id }, conferida); return { l, g, filho: achar(l, 'Antonio Modelo').id }; }
  const cadeia = (l: Pessoa[], de: string, ate: string) => provar(linhaDireta(de, ate, new Map(l.map(p => [p.id, p])))!);

  it('liga nascimento italiano, navio, casamento no Brasil e filho, e explica cada elo', () => {
    const { l, g, filho } = familia(), c = cadeia(l, g, filho), t = c.elos.map(e => e.titulo).join('|');
    expect(c.estado).toBe('conferido'); expect(t).toContain('Chegada ao Brasil'); expect(t).toContain('Antonio Modelo é filho de Giovanni Modello');
    const id = c.elos.find(e => e.titulo.includes('mesma pessoa: Giovanni'))!; expect(id.provas.join()).toContain('outra língua'); expect(id.provas.join()).toContain('Nascimento compatível');
  });
  it('sem conferir com o original, nunca diz que está provado', () => { const { l, g, filho } = familia(false); expect(cadeia(l, g, filho).estado).toBe('transcrito'); });
  it('batismo do filho não conta como nascimento do pai, e a lacuna vira a próxima busca', () => {
    const l = juntarDoc([], BATISMO, {}), pai = achar(l, 'João Modelo'), c = cadeia(l, pai.id, achar(l, 'Antonio Modelo').id); expect(pai.fontes[0].tipo).toBe('outro'); expect(c.estado).toBe('falta');
    const chegada = c.elos.find(e => e.titulo.startsWith('Chegada'))!; expect(chegada.estado).toBe('falta'); expect(chegada.proximo!.busca).toMatchObject({ tipo: 'imigracao', consulta: { sobrenome: 'Modelo', pais: 'BR' } }); expect(chegada.proximo!.texto).toContain('1893');
  });
  it('homônimo com outros pais aparece como contradição', () => {
    const { l, g, filho } = familia(), outro = doc('Assento de óbito', '01/01/1920', 'Campinas', [['João Modelo', 'principal'], ['Karl Diferente', 'pai'], ['Helga Outra', 'mae']]), x = juntarDoc(l, outro, { principal: g, pai: achar(l, 'Pietro Modello').id, mae: achar(l, 'Rosa Esempio').id });
    expect(cadeia(x, g, filho).estado).toBe('conflito');
  });
  it('lista de passageiros liga os filhos e estima o nascimento pela idade', () => { const l = juntarDoc([], NAVIO, {}), f = achar(l, 'Luigi Modello'); expect(f.pai).toBe(achar(l, 'Giovanni Modello').id); expect(f.fontes[0].ficha).toMatchObject({ nascimento: 'c. 1886', pai: 'Giovanni Modello', mae: 'Maria Prova' }); });
  it('registro encontrado é juntado sem trocar o que já existe', () => {
    const p = pessoa({ nome: 'Ana', nascimento: '1850' }), r: Registro = { fonte: 'x', tipo: 'imigracao', natureza: 'nao_verificada', titulo: 'Ana Teste', url: 'https://t/1', instituicao: 'x', pessoa: { nome: 'Ana Teste', nascimento: '1851', local: 'Braga' } }, q = juntar(juntar(p, r), r);
    expect(q).toMatchObject({ nascimento: '1850', local: 'Braga' }); expect(q.fontes).toHaveLength(1); expect(q.fontes[0]).toMatchObject({ tipo: 'imigracao', ficha: { local: 'Braga' } });
  });
});

describe('quadro da família', () => {
  const eu = pessoa({ id: 'eu', nome: 'Ana', sobrenome: 'Modelo', nascimento: '1980', local: 'Campinas, SP', viva: 'sim' }), mapaDe = (l: Pessoa[]) => new Map(l.map(p => [p.id, p]));
  const com = (l: Pessoa[], alvo: string, laco: Laco, x: Partial<Pessoa>) => acrescentar(l, mapaDe(l).get(alvo)!, laco, pessoa(x));
  it('sobe de você aos avós e casa os pais entre si', () => {
    let l = com([eu], 'eu', 'pai', { id: 'p', nome: 'João', sexo: 'M' }); l = com(l, 'eu', 'mae', { id: 'm', nome: 'Rosa', sexo: 'F' }); l = com(l, 'p', 'pai', { id: 'a', nome: 'Giovanni', sexo: 'M' });
    const m = mapaDe(l); expect(m.get('p')!.conjuges).toEqual(['m']); expect(m.get('m')!.conjuges).toEqual(['p']); expect(parentesco(m.get('a')!, m.get('eu')!, l)).toBe('avô');
    const f = mapaDe(com(l, 'm', 'filho', { id: 'i', nome: 'Rui' })).get('i')!; expect([f.pai, f.mae]).toEqual(['p', 'm']);
  });
  it('reconhece o país só pelo que está escrito', () => {
    const de = (local: string, nacionalidade = '') => paisDe(pessoa({ local, nacionalidade }));
    expect([de('Treviso, Itália'), de('Vitória, ES'), de('Salvador - BA'), de('Porto, Portugal'), de('', 'Alemã'), de('Nova Itália'), de('Lisboa')]).toEqual(['IT', 'BR', 'BR', 'PT', 'DE', undefined, undefined]);
  });
  it('avisa do caminho de cidadania sem prometer direito, e não inventa por sobrenome', () => {
    let l = com([eu], 'eu', 'pai', { id: 'p', nome: 'João', sexo: 'M', nascimento: '1950', local: 'Campinas, SP' }); expect(caminhos(eu, com(l, 'p', 'pai', { id: 'x', nome: 'Giuseppe', sobrenome: 'Rossi' }))).toEqual([]);
    l = com(l, 'p', 'pai', { id: 'a', nome: 'Manuel', sexo: 'M', nascimento: '1920', local: 'Porto, Portugal' }); const [c] = caminhos(mapaDe(l).get('eu')!, l); expect([c.pais, c.origem.id, c.linha.length, c.temRegra]).toEqual(['PT', 'a', 3, true]); expect(c.via).toMatch(/neto/);
    l = com(l, 'a', 'pai', { id: 'b', nome: 'Taro', local: 'Osaka, Japão' }); expect(caminhos(mapaDe(l).get('eu')!, l).find(x => x.pais === 'JP')!.temRegra).toBe(false);
  });
  it('dá dica útil e aponta data impossível', () => {
    const t = (l: Pessoa[], id: string) => dicasDe(mapaDe(l).get(id)!, l).map(d => `${d.alerta ? '!' : ''}${d.texto}`).join('\n');
    expect(t([eu], 'eu')).toMatch(/quatro avós/); const l = com([eu], 'eu', 'mae', { id: 'm', nome: 'Rosa', sexo: 'F', nascimento: '1975' }); expect(t(l, 'eu')).toMatch(/!Rosa teria 5 anos/); expect(t(l, 'eu')).toMatch(/Falta o pai/);
    expect(t([pessoa({ id: 'v', nome: 'José', nascimento: '1870', local: 'Salvador, BA' })], 'v')).toMatch(/livros da igreja/);
  });
});

describe('sugestão de pai e mãe', () => {
  const s = (p: Partial<Pessoa>, k: 'pai' | 'mae', d: Documento[] = []) => sugerirGenitor(pessoa(p), k, d).map(x => `${x.nome}|${x.sobrenome}`);
  it('segue o costume dos sobrenomes, com partícula e Filho', () => {
    expect([s({ nome: 'Ana', sobrenome: 'Modelo da Silva' }, 'pai'), s({ nome: 'Ana', sobrenome: 'Modelo da Silva' }, 'mae'), s({ nome: 'José', sobrenome: 'Modelo Filho' }, 'pai'), s({ nome: 'Ana', sobrenome: 'Modelo' }, 'mae')]).toEqual([['|da Silva'], ['|Modelo'], ['José|Modelo'], []]);
  });
  it('põe na frente o que o documento diz, inclusive os avós, e ignora documento de outra pessoa', () => {
    const c = (nome: string, papel: string) => ({ nome, papel, idade: '', profissao: '', nacionalidade: '', origem: '' }), d = moldarDocumentos([{ id: '1', imagem: 'data:image/jpeg;base64,AA', t: { tipo: 'Certidão', pessoas: [c('Ana Exemplo Modelo', 'principal'), c('João Modelo', 'pai'), c('Rosa Exemplo', 'mae'), c('Manuel Modelo', 'avo_paterno')] } }]);
    expect(s({ nome: 'Ana', sobrenome: 'Exemplo Modelo' }, 'pai', d)[0]).toBe('João|Modelo'); expect(s({ nome: 'João', sobrenome: 'Modelo' }, 'pai', d)[0]).toBe('Manuel|Modelo'); expect(s({ nome: 'Carlos', sobrenome: 'Outro' }, 'pai', d)).toEqual(['|Outro']);
  });
  it('sugere quem já está na árvore, o avô de quem é Neto e o palpite do nome repetido', () => {
    const p = pessoa({ id: 'p', nome: 'Caio', sobrenome: 'Exemplo Lima', pai: 'a' }), neto = (x: Partial<Pessoa>) => pessoa({ id: 'n', nome: 'Beto', sobrenome: 'Teste Lima', pai: 'p', ...x });
    expect(sugerirGenitor(p, 'pai', [], [p, neto({ sobrenome: 'Lima Neto' })])[0]).toMatchObject({ nome: 'Beto', sobrenome: 'Lima' });
    const x = sugerirGenitor(p, 'pai', [], [p, neto({})]); expect(x.map(y => `${y.nome}|${y.sobrenome}`)).toEqual(['|Lima', 'Beto|Lima']); expect(x[1].motivo).toMatch(/^Palpite/);
    expect(sugerirGenitor(p, 'pai', [], [p, neto({ sobrenome: 'Lima Filho' })])).toHaveLength(1); expect(sugerirGenitor(p, 'mae', [], [p, neto({})])).toHaveLength(1);
    const a = pessoa({ id: 'a', nome: 'Davi', sexo: 'M', conjuges: ['e'] }), e = pessoa({ id: 'e', nome: 'Elza', sobrenome: 'Ramos', sexo: 'F', conjuges: ['a'] });
    expect(sugerirGenitor(p, 'mae', [], [p, a, e])[0]).toMatchObject({ id: 'e', nome: 'Elza' });
  });
  it('reúne os possíveis parentes dos quadros vazios, com o que os registros citam na frente do sobrenome', () => {
    const p = pessoa({ id: 'p', nome: 'Caio', sobrenome: 'Exemplo Lima', mae: 'm' }), m = pessoa({ id: 'm', nome: 'Elza', sobrenome: 'Ramos Teste', sexo: 'F' }), reg = { titulo: 'Assento', instituicao: 'Arquivo', url: 'https://x.com/1', pessoa: { nome: 'Caio Exemplo Lima', pai: 'Davi Lima', mae: 'Outra', conjuge: 'Flora Dias' } } as Registro;
    const r = possiveisParentes([p, m], [p, m], [], x => x.id === 'p' ? [reg] : []).map(x => `${x.laco} de ${x.alvo.id}: ${x.s.nome}|${x.s.sobrenome}`);
    expect(r).toEqual(['pai de p: Davi|Lima', 'conjuge de p: Flora|Dias', 'pai de m: Caio|Teste', 'mae de m: |Ramos']);
  });
  it('muda de lugar quem entrou errado e exclui sem deixar ligação solta', () => {
    const p = pessoa({ id: 'p', nome: 'Caio', pai: 'a' }), a = pessoa({ id: 'a', nome: 'Beto', sexo: 'M', mae: 'e' }), e = pessoa({ id: 'e', nome: 'Elza', sexo: 'F' }), l = [p, a, e];
    const vagas = lugaresPara(e, l).map(x => `${x.laco} ${x.alvo.id}`); expect(vagas).toEqual(['mae p']); expect(lugaresPara(p, l).map(x => x.alvo.id)).not.toContain('a');
    const m = ligar(l, p, 'mae', 'e', true), de = (id: string) => m.find(x => x.id === id)!; expect([de('p').mae, de('a').mae, de('a').conjuges, de('e').conjuges]).toEqual(['e', '', ['e'], ['a']]);
    const s = excluir(m, 'e'); expect(s).toHaveLength(2); expect(JSON.stringify(s)).not.toContain('"e"');
  });
  it('ao ligar, ocupa a vaga sem nome de todos os irmãos', () => {
    const l = [pessoa({ id: 'p', nome: 'Caio', pai: 'a', mae: 'v' }), pessoa({ id: 'i', nome: 'Davi', pai: 'a', mae: 'v' }), pessoa({ id: 'a', nome: 'Beto', conjuges: ['v'] }), pessoa({ id: 'v', conjuges: ['a'] }), pessoa({ id: 'e', nome: 'Elza' })];
    const r = ligar(l, l[0], 'mae', 'e'); expect(r.map(x => x.id)).toEqual(['p', 'i', 'a', 'e']); expect([r[0].mae, r[1].mae, r[2].conjuges, r[3].sexo]).toEqual(['e', 'e', ['e'], 'F']);
  });
  it('só aceita foto que é mesmo imagem', () => expect(moldarFotos({ a: 'data:image/jpeg;base64,AAAA', b: 'data:text/html,<script>', c: 3 })).toEqual({ a: 'data:image/jpeg;base64,AAAA' }));
});

describe('sobrenomes que mudam entre irmãos', () => {
  // Caso real relatado, com nomes fictícios: o pai levou um sobrenome da avó, os tios levaram o outro.
  const eu = pessoa({ id: 'eu', nome: 'Ana', sobrenome: 'Exemplo Lima', viva: 'sim' }), por = (l: Pessoa[], alvo: string, laco: Laco, x: Partial<Pessoa>) => acrescentar(l, l.find(p => p.id === alvo)!, laco, pessoa(x)), de = (l: Pessoa[], id: string) => l.find(p => p.id === id)!;
  const base = () => { let l = por([eu], 'eu', 'pai', { id: 'p', nome: 'Caio Antônio', sobrenome: 'Ferreira Lima', sexo: 'M', viva: 'sim' }); l = por(l, 'p', 'irmao', { id: 't1', nome: 'Davi', sobrenome: 'Ramos Lima', viva: 'sim' }); return por(l, 'p', 'irmao', { id: 't2', nome: 'Elza', sobrenome: 'Ramos Lima', viva: 'sim' }); };
  it('junta o que cada irmão levou e sugere a avó antes de ela ser cadastrada', () => {
    const l = base(), mae = sugerirGenitor(de(l, 'p'), 'mae', [], l)[0]; expect(mae.sobrenome).toBe('Ferreira Ramos'); expect(mae.motivo).toMatch(/Davi e Elza/);
    expect(sugerirGenitor(de(l, 'p'), 'pai', [], l)[0].sobrenome).toBe('Lima'); expect(analisarSobrenomes([eu, de(l, 'p')], l).map(x => x.texto).join()).toMatch(/irmãos com sobrenomes diferentes.*Ferreira Ramos/);
    expect(parentesco(de(l, 't1'), eu, l)).toMatch(/^tio/);
  });
  it('ao cadastrar a avó, ocupa o lugar que esperava e reconhece a ligação com todos os filhos', () => {
    const antes = base(), l = por(antes, 'p', 'mae', { nome: 'Flora', sobrenome: 'Ferreira Ramos', sexo: 'F' }), avo = de(l, de(l, 'p').mae); expect(l).toHaveLength(antes.length); expect(avo.nome).toBe('Flora'); expect(de(l, 't1').mae).toBe(avo.id);
    expect(analisarSobrenomes([de(l, 'p')], l).map(x => x.texto)).toContain('Ferreira, de Caio, vem de Flora Ferreira Ramos.');
  });
  it('pergunta quando o sobrenome não vem de ninguém, e acha o que pulou geração', () => {
    let l = por([eu], 'eu', 'pai', { id: 'p', nome: 'Caio', sobrenome: 'Ferreira Lima', sexo: 'M' }); l = por(l, 'p', 'pai', { id: 'a', nome: 'Beto', sobrenome: 'Lima', sexo: 'M' }); l = por(l, 'p', 'mae', { id: 'm', nome: 'Flora', sobrenome: 'Ramos', sexo: 'F' });
    const t = () => analisarSobrenomes([de(l, 'p')], l).map(x => `${x.tipo}:${x.texto}`).join(); expect(t()).toMatch(/pergunta:Ferreira, de Caio, não aparece/); l = por(l, 'm', 'pai', { nome: 'Gil', sobrenome: 'Ferreira', sexo: 'M' }); expect(t()).toMatch(/Ferreira, de Caio, pulou uma geração: vem de Gil Ferreira/);
  });
  it('lê o sobrenome escrito no campo do nome', () => expect(sobrenomesDe(pessoa({ nome: 'Caio Antônio Ferreira', sobrenome: 'Lima' }))).toEqual(['Ferreira', 'Lima']));
  it('não manda às IAs nome, data nem lugar de quem pode estar vivo', () => {
    let l = base(); l = por(l, 'p', 'mae', { nome: 'Flora', sobrenome: 'Ferreira Ramos', sexo: 'F', nascimento: '1900', local: 'Santos, SP', obito: '1980' }); const t = JSON.stringify(materialDeNomes(eu, l)); expect(t).not.toMatch(/Ana|Caio|Davi|Elza/); expect(t).toMatch(/Flora Ferreira Ramos/); expect(t).toMatch(/Pessoa viva, pai/); expect(materialDeNomes(eu, base())[1].texto).toMatch(/Ferreira \(registro 2\) e Ramos \(registro 3 e registro 4\)/);
  });
});
