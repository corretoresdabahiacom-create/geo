// Todos os cenários abaixo usam pessoas FICTÍCIAS, criadas para teste.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/cache', () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() })); // IndexedDB não existe no Node
import worker, { type Env } from '../../worker/index';
import { dataWiki } from '../../worker/conectores/abertos';
import { CONECTORES } from '../../worker/conectores';
import { podeEstarViva as registroVivo } from '../../worker/conectores/base';
import { ACERVOS } from '../../src/acervos';
import { analisar } from '../../src/nacionalidade';
import { aplicar, descendentes, linhaDireta, parentesco, type Pessoa, pessoaVazia, podeEstarViva, semVivos } from '../../src/familia';
import { deGedcom, deGedcomX, paraGedcom, paraGedcomX } from '../../src/gedcom';
import { grafias } from '../../src/grafias';
import { compararNomes, equivalentes, jaroWinkler, levenshtein, metafone, soundex } from '../../src/nomes';
import type { Consulta, Evento, Registro, Transcricao } from '../../src/tipos';
import { avaliar, comparar, cruzar, PESOS } from '../../src/vinculo';

const livre = { limit: async () => ({ success: true }) }, cheio = { limit: async () => ({ success: false }) };
const banco = (linhas: any[] = []) => { const s: any = { bind: () => s, all: async () => ({ results: linhas }), first: async () => null, run: async () => ({}) }; return { prepare: vi.fn(() => s), batch: vi.fn(async () => {}) }; };
const env = (extra: Partial<Env> = {}): Env => ({ AI: { run: vi.fn() }, DB: banco(), LIMITE_BUSCA: livre, LIMITE_IA: livre, LIMITE_FONTE: livre, ...extra });
const ctx = { waitUntil: (p: Promise<unknown>) => { p.catch(() => {}); } };
const pedir = (rota: string, e = env(), corpo?: unknown, headers: Record<string, string> = {}) => worker.fetch(new Request(`https://x/api/${rota}`, { headers, ...(corpo ? { method: 'POST', body: JSON.stringify(corpo) } : {}) }), e, ctx);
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
    if (u.includes('wikipedia')) return Response.json({ query: { search: [{ title: 'A', pageid: 1, snippet: '<b>x</b> &quot;y&quot;' }] } });
    if (u.includes('deutsche-digitale')) return Response.json({ response: { docs: [{ id: 'AB', label: ['Schmidt, Teste Auswanderung'], provider: ['Arquivo Teste'], view: ['Fundo >> Auswanderung', '1888'] }] } });
    if (u.includes('openarch')) return Response.json({ response: { docs: [{ personname: 'Jan Teste', eventtype: 'Overlijden', eventdate: { day: 2, month: 3, year: 1890 }, eventplace: ['Leiden'], archive: 'Arquivo', url: 'https://t/1' }] } });
    return new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
  }); });
  it('reúne o que responde, tolera queda, esconde vivos e mede cada fonte', async () => {
    const e = env(), l = await eventos(await pedir('buscar?nome=Zé&sobrenome=de%20Menezes&de=1800&ate=1900', e)), f = (id: string) => l.find(x => x.fonte === id)!;
    expect(l).toHaveLength(CONECTORES.length); expect(f('archive').estado).toBe('erro'); expect(f('suecia').estado).toBe('erro'); expect(f('nara').estado).toBe('sem_chave');
    expect(f('ibge').censo![0].ufs[0].uf).toBe('SE'); expect(f('wikidata').ocultos).toBe(1); expect(f('wikidata').registros!.map(r => r.titulo)).toEqual(['Fulano Q1']);
    expect(f('wikidata').registros![0].pessoa).toMatchObject({ nascimento: '17/01/1850', local: 'Recife' }); expect(f('wikipedia').registros![0].resumo).toBe('x "y"');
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
  const imagem = 'data:image/jpeg;base64,AAAA';
  it('recusa entrada inválida e excesso', async () => {
    expect((await pedir('buscar?lugar=Bahia')).status).toBe(400); expect((await pedir('buscar?sobrenome=Lima&de=abc')).status).toBe(400);
    expect((await pedir('buscar?sobrenome=Lima', env({ LIMITE_BUSCA: cheio }))).status).toBe(429); expect((await pedir('transcrever', env({ LIMITE_IA: cheio }), { imagem })).status).toBe(429);
    expect((await pedir('transcrever', env(), { imagem: 'https://malicioso/x.jpg' })).status).toBe(400); expect((await pedir('transcrever', env(), { imagem: 'A'.repeat(4_100_000) })).status).toBe(413); expect((await pedir('outra')).status).toBe(404);
  });
  it('painel exige a senha certa', async () => {
    const e = env({ ADMIN_TOKEN: 'certa' }), a = { acao: 'ajustar', fonte: 'gnd', ativa: false };
    expect((await pedir('admin', e, a)).status).toBe(401); expect((await pedir('admin', e, a, { 'X-Admin': 'errada' })).status).toBe(401); expect((await pedir('admin', env(), a, { 'X-Admin': '' })).status).toBe(401);
    expect((await pedir('admin', e, a, { 'X-Admin': 'certa' })).status).toBe(200); expect((await pedir('admin', env({ ADMIN_TOKEN: 'certa', LIMITE_BUSCA: cheio }), a, { 'X-Admin': 'certa' })).status).toBe(429);
  });
  const resposta = '```json\n{"tipo":"batismo","confianca":"talvez","data":"01/02/1890","pessoas":[{"nome":"Ana Teste","papel":"rainha"},{"nome":"José Teste","papel":"pai","idade":"não informada","profissao":"lavrador","nacionalidade":"vazio"},{"papel":"pai"}]}\n```';
  it('visitante nunca usa o Claude; quem administra usa, com queda para a IA gratuita', async () => {
    const chamadas = vi.fn(async () => Response.json({ content: [{ type: 'text', text: resposta }], usage: { input_tokens: 9, output_tokens: 5 } })); vi.stubGlobal('fetch', chamadas);
    const AI = { run: vi.fn(async () => ({ choices: [{ message: { content: resposta } }] })) }, e = env({ AI, ANTHROPIC_API_KEY: 'k', ADMIN_TOKEN: 'certa' });
    expect(await (await pedir('transcrever', e, { imagem })).json()).toMatchObject({ motor: 'workersai', confianca: 'baixa', evento: { data: '01/02/1890', lugar: '' }, pessoas: [{ nome: 'Ana Teste', papel: 'outro', idade: '' }, { nome: 'José Teste', papel: 'pai', idade: '', profissao: 'lavrador', nacionalidade: '' }] }); expect(chamadas).not.toHaveBeenCalled();
    expect(await (await pedir('transcrever', e, { imagem }, { 'X-Admin': 'certa' })).json()).toMatchObject({ motor: 'claude' });
    chamadas.mockResolvedValueOnce(Response.json({ error: { type: 'overloaded_error' } }, { status: 529 })); expect(await (await pedir('transcrever', e, { imagem }, { 'X-Admin': 'certa' })).json()).toMatchObject({ motor: 'workersai' });
    AI.run.mockResolvedValueOnce({ choices: [{ message: { content: '{"tipo":"corta' } }] }); expect((await pedir('transcrever', e, { imagem })).status).toBe(200);
    AI.run.mockRejectedValue(new Error('cota')); expect((await pedir('transcrever', e, { imagem })).status).toBe(502);
  });
  it('teto diário do Claude', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f); const DB = banco(); (DB.prepare() as any).first = async () => ({ chamadas: 50 });
    await pedir('orientar', env({ DB, ANTHROPIC_API_KEY: 'k', ADMIN_TOKEN: 'c', AI: { run: async () => ({ response: 'ok' }) } }), { pergunta: 'oi' }, { 'X-Admin': 'c' }); expect(f).not.toHaveBeenCalled();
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
