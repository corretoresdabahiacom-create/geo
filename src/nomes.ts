export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'del', 'della', 'von', 'van', 'der', 'den', 'du', 'la', 'le', 'y']);
export const palavras = (s: string) => semAcento(s).split(/[^a-z]+/).filter(p => p.length > 1 && !PARTICULAS.has(p));

/** Distância de Levenshtein: quantas letras trocar, pôr ou tirar. */
export function levenshtein(a: string, b: string): number {
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const lin = [i];
    for (let j = 1; j <= b.length; j++) lin[j] = Math.min(ant[j] + 1, lin[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = lin;
  }
  return ant[b.length];
}

/** Jaro-Winkler: 0 a 1, com bônus para começo igual. */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return a ? 1 : 0;
  const alcance = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const usados = new Array(b.length).fill(false); const deA: string[] = [];
  for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - alcance); j < Math.min(b.length, i + alcance + 1); j++)
    if (!usados[j] && a[i] === b[j]) { usados[j] = true; deA.push(a[i]); break; }
  if (!deA.length) return 0;
  const deB = [...b].filter((_, j) => usados[j]);
  const t = deA.filter((c, i) => c !== deB[i]).length / 2, m = deA.length;
  const jaro = (m / a.length + m / b.length + (m - t) / m) / 3;
  let p = 0; while (p < 4 && a[p] && a[p] === b[p]) p++;
  return jaro + p * .1 * (1 - jaro);
}

export function soundex(s: string): string {
  const c = (l: string) => 'bfpv'.includes(l) ? '1' : 'cgjkqsxz'.includes(l) ? '2' : 'dt'.includes(l) ? '3' : l === 'l' ? '4' : 'mn'.includes(l) ? '5' : l === 'r' ? '6' : '';
  const n = semAcento(s).replace(/[^a-z]/g, ''); if (!n) return '';
  let r = n[0].toUpperCase(), ult = c(n[0]);
  for (const l of n.slice(1)) { const k = c(l); if (k && k !== ult) r += k; if (!'hw'.includes(l)) ult = k; }
  return (r + '000').slice(0, 4);
}

/** Metaphone simplificado para português, italiano, espanhol e alemão: grafias que soam igual dão a mesma chave. */
export function metafone(s: string): string {
  return semAcento(s.toLowerCase().replace(/ç/g, 'ss').replace(/ñ/g, 'nh').replace(/ü/g, 'u').replace(/ß/g, 'ss')).replace(/[^a-z]/g, '')
    .replace(/tsch|tch/g, 'x').replace(/sch|sh/g, 'x').replace(/ph/g, 'f').replace(/th/g, 't').replace(/gli/g, 'li').replace(/lh/g, 'li').replace(/gn|nh/g, 'ni')
    .replace(/cch|ck|ch(?=[ei])/g, 'k').replace(/ch/g, 'x').replace(/qu(?=[ei])/g, 'k').replace(/q/g, 'k').replace(/gu(?=[ei])/g, 'G').replace(/g(?=[eiy])/g, 'j')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/w/g, 'v').replace(/y/g, 'i').replace(/z/g, 's').replace(/h/g, '').replace(/mm|m$/g, 'n')
    .replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiou]/g, '').toUpperCase();
}

/** Mesmo nome próprio em outras línguas. A equivalência é hipótese, nunca prova. */
const EQUIVALENTES = `joao juan giovanni gianni johann johannes hans jean john jan ivan joan
jose giuseppe josef joseph jozef pepe
antonio antoine anton anthony antoni antonino
maria marie mary mariana marija
francisco francesco franz francois francis franciszek
francisca francesca franziska francoise frances
pedro pietro peter pierre piotr petrus piero
paulo paolo pablo paul pawel
manoel manuel emanuele emmanuel emanuel immanuel
luiz luis luigi ludwig louis lewis ludwik lodovico
carlos carlo karl charles karol carolus
henrique enrico enrique heinrich henri henry henryk
guilherme guglielmo guillermo wilhelm guillaume william willem
jorge giorgio georg georges george jerzy
tiago jaime giacomo santiago jakob jacob jacques james jacopo
ana anna anne hanna ann anita
izabel isabel elisabetta elisabeth elizabeth elzbieta isabella
catarina caterina catalina katharina catherine katarzyna
margarida margherita margarita margarethe marguerite margaret
joana giovanna juana johanna jeanne jane joanna
tereza teresa theresia therese theresa
miguel michele michael michel michal
domingos domenico domingo dominik dominique dominic
vicente vincenzo vincent vinzenz wincenty
lourenco lorenzo laurent lorenz lawrence wawrzyniec
estevao estevam stefano esteban stephan etienne stefan stephen
andre andrea andres andreas andrzej andrew
agostinho agostino agustin august augustin augusto
frederico federico friedrich frederic frederick fryderyk fritz
fernando ferdinando ferdinand
salvador salvatore salvator
nicolau nicola nicolas nikolaus nicholas mikolaj nicolo
bento benedito benedetto benito benedikt benoit
helena elena helene helen
clara chiara klara claire
bernardo bernhard bernard bernardino
sebastiao sebastiano sebastian sebastien
rafael raffaele raphael
alexandre alessandro alejandro alexander aleksander
cristovao cristoforo cristobal christoph christophe christopher
filipe felipe filippo philipp philippe philip
matheus mateus matteo mateo matthias mathieu matthew mateusz
marcos marco marcus marc mark marek
simao simone simon szymon
rosa rose roza
lucia luzia lucie lucy
adao adamo adan adam
goncalo gonzalo gundisalvo`.split('\n').map(l => new Set(l.split(' ')));
export const equivalentes = (nome: string): string[] => { const n = palavras(nome)[0] ?? ''; return [...(EQUIVALENTES.find(g => g.has(n)) ?? [])].filter(x => x !== n); };

export type Semelhanca = { valor: number; motivo: string };
function palavraParecida(a: string, b: string): Semelhanca {
  if (a === b) return { valor: 1, motivo: 'igual' };
  if (EQUIVALENTES.some(g => g.has(a) && g.has(b))) return { valor: .92, motivo: `${a} e ${b} são o mesmo nome em outra língua` };
  if (a.length > 3 && metafone(a) === metafone(b) && soundex(a).slice(1) === soundex(b).slice(1)) return { valor: .9, motivo: `${a} e ${b} soam igual` };
  const jw = jaroWinkler(a, b), d = levenshtein(a, b);
  if (d <= Math.max(1, Math.floor(Math.max(a.length, b.length) / 5)) && Math.min(a.length, b.length) > 3) return { valor: Math.max(.8, jw * .92), motivo: `${a} e ${b} diferem em ${d} letra${d > 1 ? 's' : ''}` };
  return { valor: jw > .9 ? .7 : 0, motivo: '' };
}
/** Compara nomes completos: cada palavra procurada busca o melhor par no nome encontrado. */
export function compararNomes(procurado: string, achado: string): Semelhanca {
  const a = palavras(procurado), livres = palavras(achado); if (!a.length || !livres.length) return { valor: 0, motivo: '' };
  const motivos: string[] = []; let soma = 0;
  for (const p of a) {
    let melhor: Semelhanca = { valor: 0, motivo: '' }, i = -1;
    livres.forEach((q, j) => { const s = palavraParecida(p, q); if (s.valor > melhor.valor) { melhor = s; i = j; } });
    if (i >= 0) livres.splice(i, 1);
    soma += melhor.valor; if (melhor.valor < 1) motivos.push(melhor.motivo || `falta ${p}`);
  }
  return { valor: soma / a.length, motivo: motivos.join('; ') || 'nome igual' };
}
/** Separa "João Bezerra Cavalcanti" em nome e último sobrenome. */
export function separar(completo: string) {
  const p = completo.trim().split(/\s+/);
  return p.length > 1 ? { nome: p.slice(0, -1).join(' '), sobrenome: p[p.length - 1] } : { nome: completo.trim(), sobrenome: '' };
}
