import type { Registro } from '../../src/tipos';
import { type Conector, curto, json, nomeCompleto } from './base';

// Prontos conforme a documentação de cada instituição; só entram na busca quando a chave existe no Cloudflare.
const europeana: Conector = {
  id: 'europeana', nome: 'Europeana', instituicao: 'União Europeia', paises: ['PT', 'IT', 'ES', 'DE', 'FR', 'PL', 'AT', 'NL', 'BE', 'SE', 'NO', 'IE', 'GB', 'CH'], natureza: 'nao_verificada', segredo: 'EUROPEANA_KEY',
  dados: 'Acervos de museus, arquivos e bibliotecas da Europa', limite: 'Conforme a chave gratuita', docs: 'https://apis.europeana.eu/', prova: { sobrenome: 'Pereira' },
  async buscar(p, s) {
    const d = await json(`https://api.europeana.eu/record/v2/search.json?rows=10&query=${encodeURIComponent(`"${nomeCompleto(p)}" ${p.lugar}`.trim())}`, { headers: { 'X-Api-Key': s.EUROPEANA_KEY! } });
    return { registros: (d?.items ?? []).map((o: any): Registro => ({ fonte: 'europeana', tipo: 'documento', natureza: 'nao_verificada', titulo: curto(o.title), url: o.guid, instituicao: curto(o.dataProvider, 90), resumo: curto(o.dcDescription ?? o.dcCreator, 220), data: curto(o.year, 40), imagem: o.edmPreview?.[0] })) };
  }
};
const dpla: Conector = {
  id: 'dpla', nome: 'DPLA', instituicao: 'Digital Public Library of America', paises: ['US'], natureza: 'nao_verificada', segredo: 'DPLA_KEY',
  dados: 'Bibliotecas e arquivos dos Estados Unidos', limite: 'Conforme a chave gratuita', docs: 'https://pro.dp.la/developers', prova: { sobrenome: 'Pereira' },
  async buscar(p, s) {
    const d = await json(`https://api.dp.la/v2/items?page_size=10&q=${encodeURIComponent(`"${nomeCompleto(p)}"`)}&api_key=${encodeURIComponent(s.DPLA_KEY!)}`);
    return { registros: (d?.docs ?? []).map((o: any): Registro => ({ fonte: 'dpla', tipo: 'documento', natureza: 'nao_verificada', pais: 'US', titulo: curto(o.sourceResource?.title), url: o.isShownAt, instituicao: curto(o.dataProvider?.name ?? o.dataProvider, 90), resumo: curto(o.sourceResource?.description, 220),
      data: curto([o.sourceResource?.date].flat()[0]?.displayDate, 40), local: curto([o.sourceResource?.spatial].flat()[0]?.name, 60) })) };
  }
};
const nara: Conector = {
  id: 'nara', nome: 'National Archives Catalog', instituicao: 'NARA, Estados Unidos', paises: ['US'], natureza: 'nao_verificada', segredo: 'NARA_KEY',
  dados: 'Imigração, naturalização, censos e militares', limite: '10.000 pedidos por mês', docs: 'https://www.archives.gov/research/catalog/help/api', prova: { sobrenome: 'Pereira' },
  async buscar(p, s) {
    const d = await json(`https://catalog.archives.gov/api/v2/records/search?limit=10&q=${encodeURIComponent(`"${nomeCompleto(p)}"`)}`, { headers: { 'x-api-key': s.NARA_KEY! } });
    return { registros: (d?.body?.hits?.hits ?? []).map((h: any): Registro => { const o = h._source?.record ?? {}; return { fonte: 'nara', tipo: /naturali|passenger|immigra/i.test(o.title ?? '') ? 'imigracao' : 'documento', natureza: 'nao_verificada', pais: 'US', titulo: curto(o.title), url: `https://catalog.archives.gov/id/${o.naId}`, instituicao: 'National Archives', resumo: curto(o.scopeAndContentNote, 220), data: curto(o.coverageStartDate?.year ?? o.productionDates?.[0]?.year, 40) }; }) };
  }
};
const familysearch: Conector = {
  id: 'familysearch', nome: 'FamilySearch, árvore', instituicao: 'FamilySearch International', paises: [], natureza: 'colaborativa', segredo: 'FAMILYSEARCH_KEY',
  dados: 'Árvore familiar mundial', limite: 'Conforme o contrato', docs: 'https://developers.familysearch.org/main/docs/getting-started', prova: { nome: 'Joaquim', sobrenome: 'Cavalcanti' }, aceita: c => !!c.sobrenome,
  async buscar(p, s) {
    const t = await json('https://ident.familysearch.org/cis-web/oauth2/v3/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'unauthenticated_session', ip_address: p.ip, client_id: s.FAMILYSEARCH_KEY! }) });
    const q = new URLSearchParams({ 'q.surname': p.sobrenome, ...(p.nome && { 'q.givenName': p.nome }), ...(p.lugar && { 'q.birthLikePlace': p.lugar }), ...(p.de && { 'q.birthLikeDate.from': `+${p.de}` }), ...(p.ate && { 'q.birthLikeDate.to': `+${p.ate}` }), ...(p.pai && { 'q.fatherGivenName': p.pai }), ...(p.mae && { 'q.motherGivenName': p.mae }), ...(p.conjuge && { 'q.spouseGivenName': p.conjuge }), count: '10' });
    const d = await json(`https://api.familysearch.org/platform/tree/search?${q}`, { headers: { Authorization: `Bearer ${t?.access_token}`, Accept: 'application/x-gedcomx-atom+json' } });
    return { registros: (d?.entries ?? []).flatMap((x: any): Registro[] => { const o = x.content?.gedcomx?.persons?.[0]; if (!o) return []; const v = o.display ?? {}; return [{ fonte: 'familysearch', tipo: 'pessoa', natureza: 'colaborativa', titulo: curto(v.name), url: `https://www.familysearch.org/tree/person/details/${o.id}`, instituicao: 'FamilySearch',
      pessoa: { nome: curto(v.name), nascimento: v.birthDate, local: v.birthPlace, obito: v.deathDate, localObito: v.deathPlace } }]; }) };
  }
};
export const COM_CHAVE = [familysearch, nara, europeana, dpla];
