import type { Consulta } from './tipos';

// Trocas comuns em assentos antigos; cada par vale nos dois sentidos.
const TROCAS: [string, string][] = [
  ['ç', 'ss'], ['z', 's'], ['ss', 'c'], ['y', 'i'], ['ph', 'f'], ['th', 't'], ['ll', 'l'], ['nn', 'n'], ['tt', 't'], ['ff', 'f'],
  ['ch', 'x'], ['ão', 'am'], ['ei', 'e']
];
const PARES: Record<string, string[]> = {
  souza: ['sousa'], cavalcanti: ['cavalcante'], luiz: ['luis'], correia: ['correa'], goncalves: ['gonsalves'], queiroz: ['queiros'],
  mello: ['melo'], menezes: ['meneses'], vaz: ['vas'], teixeira: ['texeira'], athayde: ['ataide'], moraes: ['morais'], paes: ['pais']
};
/** Sugere outras grafias de um sobrenome de uma palavra, das mais conhecidas às mais raras. */
export function grafias(sobrenome: string): string[] {
  const s = sobrenome.trim().toLowerCase();
  if (!/^\p{L}{3,}$/u.test(s)) return [];
  const limpo = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const conhecidas = Object.entries(PARES).flatMap(([a, bs]) => a === limpo ? bs : bs.includes(limpo) ? [a] : []);
  const geradas = TROCAS.flatMap(([a, b]) => s.includes(a) ? [s.replace(a, b)] : b.length > 1 && s.includes(b) ? [s.replace(b, a)] : []);
  if (s.endsWith('s')) geradas.push(s.slice(0, -1) + 'z');
  return [...new Set([...conhecidas, ...geradas])].filter(x => x !== s && x !== limpo).slice(0, 6);
}

/** Acervos sem API aberta: abrem no navegador da pessoa, já preenchidos quando o site permite. */
export function acervos(c: Consulta) {
  const u = (base: string, p: Record<string, string>) => `${base}?${new URLSearchParams(Object.entries(p).filter(([, v]) => v))}`;
  return [
    { nome: 'FamilySearch: registros', nota: 'Batismos, casamentos e óbitos indexados. Conta gratuita.', preenchido: true,
      url: u('https://www.familysearch.org/search/record/results', { 'q.givenName': c.nome, 'q.surname': c.sobrenome,
        'q.birthLikePlace': c.lugar || 'Brasil', 'q.birthLikeDate.from': c.de, 'q.birthLikeDate.to': c.ate }) },
    { nome: 'FamilySearch: texto integral', nota: 'Manuscritos lidos por IA, sem índice.', preenchido: false, url: 'https://www.familysearch.org/search/full-text' },
    { nome: 'Hemeroteca Digital', nota: 'Jornais brasileiros da Biblioteca Nacional.', preenchido: false, url: 'https://bndigital.bn.gov.br/hemeroteca-digital/' },
    { nome: 'Arquivo Nacional (SIAN)', nota: 'Imigração, naturalização e processos. Exige cadastro.', preenchido: false, url: 'https://sian.an.gov.br/sianex/consulta/login.asp' },
    { nome: 'Museu da Imigração', nota: 'Livros da Hospedaria do Brás, em São Paulo.', preenchido: false, url: 'https://acervodigital.museudaimigracao.org.br/' },
    { nome: 'Digitarq', nota: 'Arquivos públicos de Portugal.', preenchido: false, url: 'https://digitarq.arquivos.pt/' },
    { nome: 'Antenati', nota: 'Registros civis da Itália.', preenchido: false, url: 'https://antenati.cultura.gov.it/' },
    { nome: 'WikiTree', nota: 'Árvore mundial colaborativa.', preenchido: true,
      url: `https://www.wikitree.com/genealogy/${encodeURIComponent(c.sobrenome.trim().toUpperCase().replace(/\s+/g, '_'))}` }
  ];
}
