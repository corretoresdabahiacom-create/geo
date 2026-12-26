import { semAcento } from './nomes';

export type Grafia = { grafia: string; motivo: string };
// Trocas comuns em assentos antigos e no registro de imigrantes: [de, para, motivo].
const TROCAS: [string, string, string][] = [
  ['ç', 'ss', 'grafia antiga'], ['z', 's', 'grafia antiga'], ['ss', 'c', 'grafia antiga'], ['y', 'i', 'grafia antiga'], ['ph', 'f', 'grafia antiga'], ['th', 't', 'grafia antiga'],
  ['ão', 'am', 'grafia antiga'], ['ei', 'e', 'fala regional'], ['ll', 'l', 'letra dobrada'], ['nn', 'n', 'letra dobrada'], ['tt', 't', 'letra dobrada'], ['ff', 'f', 'letra dobrada'],
  ['zz', 'z', 'letra dobrada'], ['cc', 'c', 'letra dobrada'], ['ch', 'x', 'pelo som'], ['cch', 'qu', 'italiano aportuguesado'], ['gli', 'lh', 'italiano aportuguesado'], ['gn', 'nh', 'italiano aportuguesado'],
  ['gi', 'j', 'italiano aportuguesado'], ['sch', 'ch', 'alemão aportuguesado'], ['ü', 'ue', 'alemão sem trema'], ['ö', 'oe', 'alemão sem trema'], ['ä', 'ae', 'alemão sem trema'],
  ['w', 'v', 'alemão ou polonês aportuguesado'], ['ck', 'c', 'alemão aportuguesado'], ['ñ', 'nh', 'espanhol aportuguesado'], ['ez', 'es', 'espanhol aportuguesado']
];
const PARES: Record<string, string[]> = {
  souza: ['sousa'], cavalcanti: ['cavalcante'], correia: ['correa'], queiroz: ['queiros'], mello: ['melo'], menezes: ['meneses'], vaz: ['vas'], teixeira: ['texeira'], athayde: ['ataide'],
  moraes: ['morais'], paes: ['pais'], schmidt: ['schmitt', 'schmitz', 'smith'], muller: ['mueller', 'miller'], meyer: ['meier', 'maier', 'mayer'], ferreira: ['ferreyra', 'herrera'],
  rodrigues: ['rodriguez'], gonsalves: ['goncalves', 'gonzalez'], fernandes: ['fernandez', 'hernandez'], kowalski: ['kovalski', 'covalski']
};
/** Outras grafias de um sobrenome de uma palavra, cada uma com o motivo. São hipóteses de pesquisa. */
export function grafias(sobrenome: string): Grafia[] {
  const s = sobrenome.trim().toLowerCase();
  if (!/^\p{L}{3,}$/u.test(s)) return [];
  const limpo = semAcento(s);
  const lista: Grafia[] = Object.entries(PARES).flatMap(([a, bs]) => a === limpo ? bs : bs.includes(limpo) ? [a] : []).map(grafia => ({ grafia, motivo: 'variante conhecida' }));
  for (const [a, b, motivo] of TROCAS) {
    if (s.includes(a)) lista.push({ grafia: s.replace(a, b), motivo });
    else if (b.length > 1 && s.includes(b)) lista.push({ grafia: s.replace(b, a), motivo });
  }
  if (/[^sz]s$/.test(s)) lista.push({ grafia: s.slice(0, -1) + 'z', motivo: 'grafia antiga' });
  const vistas = new Set([limpo]);
  return lista.filter(g => { const k = semAcento(g.grafia); return !vistas.has(k) && vistas.add(k); }).slice(0, 8);
}
