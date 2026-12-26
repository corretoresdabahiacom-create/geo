import type { Consulta, Pais, Tipo } from './tipos';

type Acesso = 'livre' | 'cadastro gratuito' | 'pago';
type Acervo = { nome: string; paises: Pais[]; tipos: Tipo[]; nota: string; acesso?: Acesso; url: string | ((c: Consulta) => string) };
const u = (base: string, p: Record<string, string>) => `${base}?${new URLSearchParams(Object.entries(p).filter(([, v]) => v))}`;
const termo = (c: Consulta) => `${c.nome} ${c.sobrenome}`.trim();
const atom = (base: string) => (c: Consulta) => u(`${base}/index.php/informationobject/browse`, { topLod: '0', query: termo(c) });

/**
 * Acervos sem API aberta, com API paga ou que recusam robôs: abrem no navegador da pessoa,
 * já com a consulta quando o site aceita parâmetros (url como função).
 */
export const ACERVOS: Acervo[] = [
  { nome: 'FamilySearch: registros', paises: [], tipos: ['civil', 'imigracao', 'cemiterio', 'militar'], nota: 'Maior base gratuita de batismos, casamentos, óbitos e passageiros.', acesso: 'cadastro gratuito',
    url: c => u('https://www.familysearch.org/search/record/results', { 'q.givenName': c.nome, 'q.surname': c.sobrenome, 'q.birthLikePlace': c.lugar, 'q.birthLikeDate.from': c.de, 'q.birthLikeDate.to': c.ate,
      'q.fatherGivenName': c.pai, 'q.motherGivenName': c.mae, 'q.spouseGivenName': c.conjuge, 'q.deathLikeDate.from': c.obito, 'q.deathLikeDate.to': c.obito, 'q.marriageLikeDate.from': c.casamento, 'q.marriageLikeDate.to': c.casamento, 'q.residencePlace': c.residencia }) },
  { nome: 'FamilySearch: texto integral', paises: [], tipos: ['documento', 'civil'], nota: 'Manuscritos lidos por IA, ainda sem índice.', acesso: 'cadastro gratuito', url: 'https://www.familysearch.org/search/full-text' },
  { nome: 'WikiTree', paises: [], tipos: ['pessoa'], nota: 'Árvore mundial colaborativa.', url: c => `https://www.wikitree.com/genealogy/${encodeURIComponent((c.sobrenome || c.nome).trim().toUpperCase().replace(/\s+/g, '_'))}` },
  { nome: 'Geneanet', paises: [], tipos: ['pessoa', 'civil'], nota: 'Forte em França e Europa. Parte é paga.', acesso: 'cadastro gratuito', url: c => u('https://en.geneanet.org/fonds/individus/', { nom: c.sobrenome, prenom: c.nome }) },
  { nome: 'Find a Grave', paises: [], tipos: ['cemiterio'], nota: 'Lápides e memoriais.', url: c => u('https://www.findagrave.com/memorial/search', { firstname: c.nome, lastname: c.sobrenome, location: c.sepultamento, deathyear: c.obito }) },
  { nome: 'BillionGraves', paises: [], tipos: ['cemiterio'], nota: 'Lápides fotografadas com localização.', url: c => u('https://billiongraves.com/search/results', { given_names: c.nome, family_names: c.sobrenome, death_year: c.obito }) },
  { nome: 'Ancestry', paises: [], tipos: ['civil', 'imigracao', 'militar'], nota: 'Consulta de resultados exige assinatura.', acesso: 'pago', url: 'https://www.ancestry.com/search/' },
  { nome: 'MyHeritage', paises: [], tipos: ['civil', 'pessoa'], nota: 'Consulta completa exige assinatura.', acesso: 'pago', url: 'https://www.myheritage.com.br/research' },
  { nome: 'Portal Europeu de Arquivos', paises: ['PT', 'IT', 'ES', 'DE', 'FR', 'PL', 'AT', 'NL', 'BE', 'CH', 'SE', 'NO', 'GB', 'IE'], tipos: ['documento'], nota: 'Catálogo conjunto de arquivos europeus.', url: 'https://www.archivesportaleurope.net/' },
  { nome: 'Matricula', paises: ['DE', 'AT', 'PL', 'IT', 'CH'], tipos: ['civil'], nota: 'Livros paroquiais digitalizados, por paróquia.', url: 'https://data.matricula-online.eu/' },
  // Brasil
  { nome: 'Arquivo Nacional: SIAN', paises: ['BR'], tipos: ['imigracao', 'documento'], nota: 'Entrada de estrangeiros, naturalização, vapores e passaportes.', acesso: 'cadastro gratuito', url: 'https://sian.an.gov.br/' },
  { nome: 'Arquivo Nacional: Dibrarq', paises: ['BR'], tipos: ['documento'], nota: 'Diretório de arquivos e fundos do Brasil (AtoM).', url: atom('https://dibrarq.arquivonacional.gov.br') },
  { nome: 'Hemeroteca Digital', paises: ['BR'], tipos: ['jornal', 'imigracao'], nota: 'Jornais brasileiros: obituários, casamentos e chegadas de navios.', url: 'https://bndigital.bn.gov.br/hemeroteca-digital/' },
  { nome: 'Museu da Imigração', paises: ['BR'], tipos: ['imigracao'], nota: 'Livros da Hospedaria do Brás e listas de bordo.', url: 'https://acervodigital.museudaimigracao.org.br/' },
  { nome: 'Portal do Registro Civil', paises: ['BR'], tipos: ['civil'], nota: 'Pedido de certidões aos cartórios. A busca é gratuita; a certidão tem custo.', acesso: 'pago', url: 'https://registrocivil.org.br/' },
  { nome: 'Fundação Pedro Calmon e Arquivo Público da Bahia', paises: ['BR'], tipos: ['documento', 'imigracao', 'civil'], nota: 'Inventários, testamentos, terras e entrada de passageiros na Bahia.', url: 'http://www.fpc.ba.gov.br/' },
  { nome: 'Arquivo Público de São Paulo', paises: ['BR'], tipos: ['documento', 'imigracao'], nota: 'Imigração, inventários e jornais.', url: 'https://www.arquivoestado.sp.gov.br/' },
  { nome: 'Arquivo Público do Rio de Janeiro', paises: ['BR'], tipos: ['documento'], nota: 'Fundos do estado do Rio.', url: 'https://www.aperj.rj.gov.br/' },
  { nome: 'Arquivo Público Mineiro', paises: ['BR'], tipos: ['documento', 'imigracao'], nota: 'Mapas de população, imigrantes e inventários.', url: 'http://www.siaapm.cultura.mg.gov.br/' },
  { nome: 'Arquivo Público de Pernambuco', paises: ['BR'], tipos: ['documento'], nota: 'Arquivo Jordão Emerenciano.', url: 'https://www.arquivopublico.pe.gov.br/' },
  { nome: 'Arquivo Público do Paraná', paises: ['BR'], tipos: ['documento', 'imigracao'], nota: 'Livros de registro de imigrantes.', url: 'https://www.administracao.pr.gov.br/ArquivoPublico' },
  { nome: 'Arquivo Público do Rio Grande do Sul', paises: ['BR'], tipos: ['documento', 'civil'], nota: 'Inventários, testamentos e habilitações de casamento.', url: 'https://www.apers.rs.gov.br/' },
  { nome: 'Arquivo Público de Santa Catarina', paises: ['BR'], tipos: ['documento', 'imigracao'], nota: 'Colonização e imigração.', url: 'https://acervo.arquivopublico.sc.gov.br/' },
  { nome: 'Arquivo Público do Espírito Santo', paises: ['BR'], tipos: ['imigracao', 'documento'], nota: 'Projeto Imigrantes, com lista nominal.', url: 'https://ape.es.gov.br/' },
  { nome: 'Diário Oficial da União', paises: ['BR'], tipos: ['documento', 'imigracao'], nota: 'Naturalizações publicadas.', url: 'https://www.in.gov.br/consulta' },
  { nome: 'Marinha: patrimônio histórico', paises: ['BR'], tipos: ['militar', 'documento'], nota: 'Arquivo da Marinha, por pedido.', url: 'https://www.marinha.mil.br/dphdm/' },
  { nome: 'Museu da Imigração Japonesa', paises: ['BR', 'JP'], tipos: ['imigracao'], nota: 'Imigrantes japoneses no Brasil.', url: 'https://www.bunkyo.org.br/' },
  // Portugal
  { nome: 'Digitarq e Torre do Tombo', paises: ['PT'], tipos: ['civil', 'imigracao', 'militar', 'documento'], nota: 'Paroquiais, passaportes e militares dos arquivos distritais.', url: 'https://digitarq.arquivos.pt/' },
  { nome: 'Tombo.pt', paises: ['PT'], tipos: ['civil'], nota: 'Índice de livros paroquiais por freguesia.', url: 'https://tombo.pt/' },
  // Itália
  { nome: 'Antenati', paises: ['IT'], tipos: ['civil', 'militar'], nota: 'Atos civis e listas de recrutamento dos arquivos de Estado.', url: 'https://antenati.cultura.gov.it/' },
  { nome: 'CISEI: emigração por Gênova', paises: ['IT'], tipos: ['imigracao'], nota: 'Passageiros italianos para as Américas.', acesso: 'cadastro gratuito', url: 'https://www.ciseionline.it/' },
  // Espanha
  { nome: 'PARES', paises: ['ES'], tipos: ['documento', 'imigracao', 'militar'], nota: 'Portal dos arquivos espanhóis.', url: 'https://pares.mcu.es/ParesBusquedas20/catalogo/search' },
  // França
  { nome: 'FranceArchives', paises: ['FR'], tipos: ['documento', 'civil', 'militar', 'imigracao'], nota: 'Inclui agentes de emigração e consulados no Brasil.', url: c => u('https://francearchives.gouv.fr/fr/search', { q: `${termo(c)} ${c.lugar}`.trim() }) },
  { nome: 'Mémoire des hommes', paises: ['FR'], tipos: ['militar'], nota: 'Militares franceses.', url: 'https://www.memoiredeshommes.defense.gouv.fr/' },
  { nome: 'Gallica', paises: ['FR'], tipos: ['jornal', 'livro'], nota: 'Biblioteca Nacional da França.', url: 'https://gallica.bnf.fr/' },
  // Estados Unidos e Canadá
  { nome: 'National Archives (NARA)', paises: ['US'], tipos: ['imigracao', 'militar', 'documento'], nota: 'Censos, passageiros e naturalização.', url: c => u('https://catalog.archives.gov/search', { q: termo(c) }) },
  { nome: 'Ellis Island', paises: ['US'], tipos: ['imigracao'], nota: 'Passageiros por Nova York.', acesso: 'cadastro gratuito', url: 'https://heritage.statueofliberty.org/' },
  { nome: 'Chronicling America', paises: ['US'], tipos: ['jornal'], nota: 'Jornais, inclusive de comunidades imigrantes.', url: c => u('https://www.loc.gov/collections/chronicling-america/', { q: `"${termo(c)}"` }) },
  { nome: 'Library and Archives Canada', paises: ['CA'], tipos: ['imigracao', 'civil', 'militar'], nota: 'Censos e imigração.', url: 'https://library-archives.canada.ca/eng/collection/research-help/genealogy-family-history/Pages/genealogy-family-history.aspx' },
  // Europa central e do leste
  { nome: 'Arcinsys', paises: ['DE'], tipos: ['documento'], nota: 'Arquivos estaduais alemães, com emigração.', url: 'https://www.arcinsys.de/' },
  { nome: 'CompGen', paises: ['DE'], tipos: ['pessoa', 'civil'], nota: 'Maior associação genealógica alemã; bases gratuitas.', url: 'https://www.compgen.de/' },
  { nome: 'Arquivo do Estado da Áustria', paises: ['AT'], tipos: ['documento', 'militar'], nota: 'Catálogo do Staatsarchiv.', url: 'https://www.archivinformationssystem.at/' },
  { nome: 'Geneteka', paises: ['PL', 'UA'], tipos: ['civil'], nota: 'Índices de batismo, casamento e óbito.', url: 'https://geneteka.genealodzy.pl/index.php?op=gt&lang=eng' },
  { nome: 'Szukaj w Archiwach', paises: ['PL'], tipos: ['civil', 'documento'], nota: 'Arquivos do Estado polonês.', url: 'https://www.szukajwarchiwach.gov.pl/en/' },
  { nome: 'Arquivos da Ucrânia', paises: ['UA'], tipos: ['documento', 'civil'], nota: 'Serviço estatal de arquivos.', url: 'https://archives.gov.ua/' },
  { nome: 'Pamyat Naroda', paises: ['RU'], tipos: ['militar'], nota: 'Militares soviéticos.', url: 'https://pamyat-naroda.ru/' },
  // Europa do norte e ilhas
  { nome: 'The National Archives (Discovery)', paises: ['GB'], tipos: ['documento', 'militar', 'imigracao'], nota: 'Catálogo nacional britânico.', url: c => u('https://discovery.nationalarchives.gov.uk/results/r', { _q: termo(c) }) },
  { nome: 'FreeBMD', paises: ['GB'], tipos: ['civil'], nota: 'Nascimentos, casamentos e óbitos da Inglaterra e Gales.', url: 'https://www.freebmd.org.uk/' },
  { nome: 'Irish Genealogy', paises: ['IE'], tipos: ['civil'], nota: 'Registros civis e paroquiais do governo irlandês.', url: 'https://www.irishgenealogy.ie/' },
  { nome: 'Open Archives', paises: ['NL', 'BE'], tipos: ['civil', 'imigracao'], nota: 'Registros civis e paroquiais holandeses e belgas.', url: c => u('https://www.openarchieven.nl/search.php', { name: termo(c) }) },
  { nome: 'Arquivos do Estado da Bélgica', paises: ['BE'], tipos: ['civil', 'documento'], nota: 'Portal Agatha.', acesso: 'cadastro gratuito', url: 'https://agatha.arch.be/' },
  { nome: 'Arquivo Federal Suíço', paises: ['CH'], tipos: ['documento', 'imigracao'], nota: 'Recherche, com emigração suíça.', url: 'https://www.recherche.bar.admin.ch/' },
  { nome: 'Digitalarkivet', paises: ['NO'], tipos: ['civil', 'imigracao'], nota: 'Censos, igrejas e emigrantes noruegueses.', url: 'https://www.digitalarkivet.no/en/' },
  // América do Sul e Ásia
  { nome: 'CEMLA', paises: ['AR'], tipos: ['imigracao'], nota: 'Chegadas ao porto de Buenos Aires.', url: 'https://cemla.com/buscador/' },
  { nome: 'Archivo General de la Nación (Uruguai)', paises: ['UY'], tipos: ['documento', 'imigracao'], nota: 'Passageiros e registros civis antigos.', url: 'https://www.gub.uy/ministerio-educacion-cultura/archivo-general-nacion' },
  { nome: 'Archivo Nacional de Asunción', paises: ['PY'], tipos: ['documento'], nota: 'Fundos coloniais e testamentos.', url: 'https://archivonacional.gov.py/' },
  { nome: 'Archivo Nacional de Chile', paises: ['CL'], tipos: ['documento', 'civil'], nota: 'Notariais, judiciais e registro civil antigo.', url: 'https://www.archivonacional.gob.cl/' },
  { nome: 'Arquivos Nacionais do Japão', paises: ['JP'], tipos: ['documento'], nota: 'O koseki é pedido ao município de origem.', url: 'https://www.archives.go.jp/english/' }
];
