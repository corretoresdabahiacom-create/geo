import { afterEach, expect, it, vi } from 'vitest';
import worker, { type Env } from '../../worker/index';
import { dataWiki } from '../../worker/fontes';
import { deGedcom, descendentes, paraGedcom, pessoaVazia } from '../../src/familia';
import { acervos, grafias } from '../../src/grafias';

vi.mock('../../src/cache', () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() })); // IndexedDB não existe no Node
const livre = { limit: async () => ({ success: true }) };
const env = (extra: Partial<Env> = {}): Env => ({ AI: { run: vi.fn() }, LIMITE_BUSCA: livre, LIMITE_IA: livre, ...extra });
const pedir = (rota: string, e = env(), corpo?: unknown) =>
  worker.fetch(new Request(`https://x/api/${rota}`, corpo ? { method: 'POST', body: JSON.stringify(corpo) } : undefined), e);
afterEach(() => vi.unstubAllGlobals());

it('busca reúne as fontes e sobrevive à queda de uma', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(u);
    if (u.includes('ibge')) return u.includes('tipo=nome') ? new Response('', { status: 404 }) : Response.json({ nome: 'menezes', frequencia: 5, rank: 2,
      top_ufs: [{ nome: 'Acre', uf: 'AC', percent: .1, frequencia: 1 }, { nome: 'Sergipe', uf: 'SE', percent: .9, frequencia: 4 }], top_munics: [], decadas: [] });
    if (u.includes('archive.org')) return new Response('', { status: 503 });
    if (u.includes('list=search') && u.includes('wikidata')) return Response.json({ query: { search: [{ title: 'Q1' }, { title: 'Q2' }] } });
    if (u.includes('props=labels&')) return Response.json({ entities: { Q9: { labels: { pt: { value: 'Recife' } } } } });
    if (u.includes('wbgetentities')) return Response.json({ entities: Object.fromEntries([['Q1', '1850'], ['Q2', '1950']].map(([id, a]) => [id, { id, labels: { pt: { value: id } }, claims: {
      P569: [{ mainsnak: { datavalue: { value: { time: `+${a}-01-17T00:00:00Z`, precision: 11 } } } }], P19: [{ mainsnak: { datavalue: { value: { id: 'Q9' } } } }] } }])) });
    return Response.json({ query: { search: [{ title: 'A', pageid: 1, snippet: '<b>x</b> &quot;y&quot;' }] } });
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const r: any = await (await pedir('buscar?nome=Zé&sobrenome=de%20Menezes&de=1800&ate=1900')).json();
  expect(r.falhas).toEqual(['Internet Archive']);
  expect(r.censo[0].ufs[0].uf).toBe('SE');
  expect(r.pessoas).toHaveLength(1);
  expect(r.pessoas[0]).toMatchObject({ titulo: 'Q1', nascimento: '17/01/1850', local: 'Recife' });
  expect(r.artigos[0].resumo).toBe('x "y"');
  expect(urls.some(u => u.includes('/nome/de?'))).toBe(false);
});

it('recusa entrada inválida e excesso', async () => {
  expect((await pedir('buscar?sobrenome=')).status).toBe(400);
  expect((await pedir('buscar?sobrenome=Lima&de=abc')).status).toBe(400);
  const cheio = { limit: async () => ({ success: false }) };
  expect((await pedir('buscar?sobrenome=Lima', env({ LIMITE_BUSCA: cheio }))).status).toBe(429);
  expect((await pedir('transcrever', env({ LIMITE_IA: cheio }), { imagem: 'x' })).status).toBe(429);
  expect((await pedir('transcrever', env(), { imagem: 'https://malicioso/x.jpg' })).status).toBe(400);
  expect((await pedir('transcrever', env(), { imagem: 'A'.repeat(4_100_000) })).status).toBe(413);
  expect((await pedir('outra')).status).toBe(404);
});

it('transcrição tolera campos ausentes e falha da IA', async () => {
  const imagem = 'data:image/jpeg;base64,AAAA';
  const AI = { run: async () => ({ choices: [{ message: { content: '```json\n{"tipo":"batismo","pessoas":[{"nome":"Ana"}]}\n```' } }] }) };
  expect(await (await pedir('transcrever', env({ AI }), { imagem })).json()).toMatchObject({ tipo: 'batismo', pessoas: [{ nome: 'Ana', papel: '' }], datas: [] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect((await pedir('transcrever', env({ AI: { run: async () => { throw new Error('cota'); } } }), { imagem })).status).toBe(502);
});

it('datas do Wikidata seguem a precisão', () => {
  expect(dataWiki({ time: '+1850-00-00T00:00:00Z', precision: 9 })).toBe('1850');
  expect(dataWiki({ time: '+1800-00-00T00:00:00Z', precision: 7 })).toBe('c. 1800');
  expect(dataWiki(undefined)).toBeUndefined();
});

it('grafias e links', () => {
  expect(grafias('Souza')).toContain('sousa');
  expect(grafias('Cavalcante')).toContain('cavalcanti');
  expect(grafias('Bezerra de Menezes')).toEqual([]);
  expect(acervos({ nome: 'Ana', sobrenome: 'Lima', lugar: '', de: '1850', ate: '' })[0].url).toContain('q.surname=Lima&q.birthLikePlace=Brasil&q.birthLikeDate.from=1850');
});

it('GEDCOM vai e volta sem perder parentesco', () => {
  const pai = { ...pessoaVazia(), nome: 'José', sobrenome: 'Lima', nascimento: '12/03/1890', local: 'Ilhéus', notas: 'linha 1\nlinha 2' };
  const filha = { ...pessoaVazia(), nome: 'Ana', sobrenome: 'Lima', nascimento: 'por volta de 1920', pai: pai.id };
  const ged = paraGedcom([pai, filha]);
  expect(ged).toContain('2 DATE 12 MAR 1890');
  const [p, f] = deGedcom(ged);
  expect(p).toMatchObject({ nome: 'José', sobrenome: 'Lima', nascimento: '12/03/1890', local: 'Ilhéus', notas: 'linha 1\nlinha 2' });
  expect(f).toMatchObject({ nascimento: 'por volta de 1920', pai: p.id, mae: '' });
  expect([...descendentes(pai.id, [pai, filha])]).toEqual([pai.id, filha.id]);
});
