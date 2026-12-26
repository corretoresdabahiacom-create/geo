import { nomeDe, type Pessoa } from './familia';
import { palavras, semAcento } from './nomes';

/** Sobrenomes comuns: servem só para achar o sobrenome de quem o escreveu junto do nome. */
const COMUNS = new Set('silva santos oliveira souza sousa rodrigues ferreira alves pereira lima gomes costa ribeiro martins carvalho almeida lopes soares fernandes vieira barbosa rocha dias nascimento andrade moreira nunes marques machado mendes freitas cardoso ramos goncalves santana teixeira araujo pinto peixoto paiva moura cavalcanti cavalcante campos correia correa castro azevedo pires batista reis cunha monteiro melo mello barros borges coelho duarte fonseca guimaraes leite macedo magalhaes medeiros miranda morais moraes nogueira pacheco queiroz rezende sales sampaio tavares xavier bezerra brito farias matos menezes neves siqueira toledo viana'.split(' '));
const igual = (a: string, b: string) => palavras(a).join(' ') === palavras(b).join(' ');
const tem = (l: string[], x: string) => l.some(y => igual(x, y));
const juntarSem = (l: string[], novos: string[]) => novos.reduce((r, x) => tem(r, x) ? r : [...r, x], l);

/** Sobrenomes na ordem em que aparecem, com a partícula junto: "Pinto da Silva Filho" vira ["Pinto", "da Silva"] e final "Filho". */
export function partesDoSobrenome(s: string): { partes: string[]; final: string } {
  const t = s.trim().split(/\s+/).filter(Boolean), final = t.length > 1 && /^(filho|j[uú]nior|jr\.?|neto|sobrinho|segundo)$/i.test(t.at(-1)!) ? t.pop()! : '', partes: string[] = []; let junto = '';
  for (const p of t) if (/^(d[aeo]s?|di|del|della|e|von|van|der)$/i.test(p)) junto += `${p} `; else { partes.push(junto + p); junto = ''; }
  return { partes, final };
}
/** Inclui o sobrenome que ficou no campo do nome, como em nome "João Ferreira" e sobrenome "Lima". */
export function sobrenomesDe(p: Pessoa): string[] {
  const [, ...resto] = partesDoSobrenome(p.nome).partes, i = resto.findIndex(x => COMUNS.has(palavras(x).at(-1) ?? ''));
  return juntarSem(i < 0 ? [] : resto.slice(i), partesDoSobrenome(p.sobrenome).partes);
}
export const irmaosDe = (p: Pessoa, l: Pessoa[]) => l.filter(x => x.id !== p.id && ((!!p.pai && x.pai === p.pai) || (!!p.mae && x.mae === p.mae)));

export type Linhagem = { paterno: string[]; materno: { sobrenome: string; de: Pessoa[] }[] };
/** Separa o que os filhos de um casal herdaram do pai e da mãe, juntando o que cada irmão levou. */
export function linhagem(p: Pessoa, l: Pessoa[]): Linhagem {
  const mapa = new Map(l.map(x => [x.id, x])), pai = mapa.get(p.pai), grupo = [p, ...irmaosDe(p, l).filter(x => !p.mae || !x.mae || x.mae === p.mae)], doPai = pai ? sobrenomesDe(pai) : [];
  if (!doPai.length) {
    // Sem o pai registrado, vale o último sobrenome mais repetido entre os irmãos; no empate, o de quem se pesquisa.
    const n = new Map<string, number>(); for (const x of grupo) { const u = semAcento(sobrenomesDe(x).at(-1) ?? ''); if (u) n.set(u, (n.get(u) ?? 0) + 1); }
    const meu = sobrenomesDe(p).at(-1), maior = Math.max(0, ...n.values()), u = meu && n.get(semAcento(meu)) === maior ? meu : grupo.map(x => sobrenomesDe(x).at(-1) ?? '').find(x => n.get(semAcento(x)) === maior); if (u) doPai.push(u);
  }
  const materno: Linhagem['materno'] = [];
  for (const x of grupo) for (const s of sobrenomesDe(x)) if (!tem(doPai, s)) { const m = materno.find(y => igual(y.sobrenome, s)); if (m) m.de.push(x); else materno.push({ sobrenome: s, de: [x] }); }
  return { paterno: doPai, materno };
}

export type AchadoNome = { tipo: 'ligacao' | 'pergunta'; texto: string; pessoas: string[] };
const lista = (l: string[]) => l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] ?? '', curto = (p: Pessoa) => p.nome.split(' ')[0] || nomeDe(p);
/** O que os sobrenomes da linha direta contam: de onde veio cada um, irmãos diferentes e o nome provável de quem falta. É costume, não prova. */
export function analisarSobrenomes(linha: Pessoa[], l: Pessoa[]): AchadoNome[] {
  const mapa = new Map(l.map(x => [x.id, x])), r: AchadoNome[] = [];
  for (const p of linha) {
    if (!p.nome) continue; const conhecido = (id: string) => { const x = mapa.get(id); return x?.nome || x?.sobrenome ? x : undefined; }, pai = conhecido(p.pai), mae = conhecido(p.mae), { materno } = linhagem(p, l), irmaos = irmaosDe(p, l);
    if (irmaos.length && materno.length > 1 && materno.some(m => !m.de.includes(p)) && materno.some(m => m.de.includes(p)))
      r.push({ tipo: 'ligacao', pessoas: [p.id, ...irmaos.map(x => x.id)], texto: `${materno.map(m => `${lista(m.de.map(curto))} ${m.de.length > 1 ? 'levaram' : 'levou'} ${m.sobrenome}`).join('; ')}. São irmãos com sobrenomes diferentes, o que era comum: cada filho ficava com uma parte do nome da mãe.${mae ? '' : ` Por isso a mãe pode se chamar "… ${materno.map(m => m.sobrenome).join(' ')}", com os sobrenomes nesta ou em outra ordem.`}` });
    for (const s of sobrenomesDe(p)) {
      const de = pai && tem(sobrenomesDe(pai), s) ? pai : mae && tem(sobrenomesDe(mae), s) ? mae : undefined;
      if (de) { r.push({ tipo: 'ligacao', pessoas: [p.id, de.id], texto: `${s}, de ${curto(p)}, vem de ${nomeDe(de)}.` }); continue; }
      if (!pai || !mae) continue;
      const avo = [pai.pai, pai.mae, mae.pai, mae.mae].map(conhecido).find(x => x && tem(sobrenomesDe(x), s)), casado = p.conjuges.map(conhecido).find(x => x && tem(sobrenomesDe(x), s));
      r.push(avo ? { tipo: 'ligacao', pessoas: [p.id, avo.id], texto: `${s}, de ${curto(p)}, pulou uma geração: vem de ${nomeDe(avo)}.` }
        : casado ? { tipo: 'pergunta', pessoas: [p.id, casado.id], texto: `${s} parece ser o sobrenome de casamento de ${curto(p)}, vindo de ${nomeDe(casado)}. Procure o nome de solteira.` }
        : { tipo: 'pergunta', pessoas: [p.id], texto: `${s}, de ${curto(p)}, não aparece no nome de ${nomeDe(pai)} nem de ${nomeDe(mae)}. Pode ser outro sobrenome da mãe que ficou de fora, sobrenome de um dos avós, homenagem a padrinho ou erro do cartório. Compare com os irmãos e com a certidão de casamento dos pais.` });
    }
  }
  return r;
}
