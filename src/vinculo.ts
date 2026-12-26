import { compararNomes } from './nomes';
import type { Ficha, Registro } from './tipos';

/** Peso de cada elemento na comparação. A pessoa pode ajustar na tela. */
export const PESOS = { nome: 35, nascimento: 20, pais: 20, conjuge: 10, local: 8, obito: 5, profissao: 2 };
export type Pesos = typeof PESOS;
export type Nivel = 'forte' | 'possivel' | 'fraca' | 'incompativel';
export const NIVEIS: Record<Nivel, string> = { forte: 'Correspondência forte', possivel: 'Correspondência possível', fraca: 'Correspondência fraca', incompativel: 'Incompatível' };
/** `pontos` ordena resultados: não é probabilidade de parentesco. */
export type Vinculo = { pontos: number; nivel: Nivel; favor: string[]; contra: string[]; comparados: number };

/** Primeiro ano de quatro algarismos em "17/01/1850", "c. 1850" ou "ABT 1850". */
export const anoDe = (d?: string) => { const m = /(?<!\d)(\d{4})(?!\d)/.exec(d ?? ''); return m ? +m[1] : undefined; };
type Faixa = { de?: number; ate?: number };

export function comparar(a: Ficha, b: Ficha, pesos: Pesos = PESOS, faixa: Faixa = {}): Vinculo {
  const favor: string[] = [], contra: string[] = []; let ganho = 0, total = 0, comparados = 0, grave = false;
  const somar = (peso: number, valor: number) => { total += peso; ganho += peso * valor; comparados++; };

  const n = compararNomes(a.nome, b.nome); somar(pesos.nome, n.valor);
  (n.valor >= .75 ? favor : contra).push(`Nome: ${n.motivo || 'diferente'}`);

  const na = anoDe(a.nascimento), nb = anoDe(b.nascimento), oa = anoDe(a.obito), ob = anoDe(b.obito);
  const de = faixa.de ?? na, ate = faixa.ate ?? na;
  if (nb && (de || ate)) {
    const fora = Math.max(0, (de ?? nb) - nb, nb - (ate ?? nb));
    somar(pesos.nascimento, Math.max(0, 1 - fora / 10));
    if (fora <= 2) favor.push(fora ? `Nascimento com ${fora} ano(s) de diferença` : `Nascimento compatível (${nb})`); else contra.push(`Nascimento: diferença de ${fora} anos`);
    if (fora > 15) grave = true;
  }
  if (oa && ob) { const d = Math.abs(oa - ob); somar(pesos.obito, Math.max(0, 1 - d / 5)); (d <= 1 ? favor : contra).push(d ? `Falecimento: diferença de ${d} ano(s)` : `Mesmo ano de falecimento (${oa})`); if (d > 5) grave = true; }
  if ((oa && nb && oa < nb) || (ob && na && ob < na)) { grave = true; contra.push('Um faleceu antes de o outro nascer'); }

  for (const [k, rotulo, peso] of [['pai', 'Pai', pesos.pais / 2], ['mae', 'Mãe', pesos.pais / 2], ['conjuge', 'Cônjuge', pesos.conjuge]] as const) if (a[k] && b[k]) {
    const s = compararNomes(a[k]!, b[k]!); somar(peso, s.valor); (s.valor >= .75 ? favor : contra).push(`${rotulo}: ${s.valor >= .75 ? s.motivo : `${a[k]} e ${b[k]}`}`);
    // Outra mãe ou outro pai separa homônimos; outro cônjuge pode ser segundo casamento.
    if (s.valor < .4 && k !== 'conjuge') grave = true;
  }
  if (a.local && b.local) { const s = compararNomes(a.local, b.local).valor, igual = s >= .5; somar(pesos.local, igual ? 1 : 0); (igual ? favor : contra).push(igual ? `Mesmo lugar: ${b.local}` : `Lugares diferentes: ${a.local} e ${b.local} (pode ser migração)`); }
  if (a.profissao && b.profissao) { const s = compararNomes(a.profissao, b.profissao).valor; somar(pesos.profissao, s); if (s > .75) favor.push(`Mesma profissão: ${b.profissao}`); }

  // Só o nome nunca basta para "forte" nem passa de 60 pontos: homônimos são comuns.
  const pontos = Math.min(comparados > 1 ? 100 : 60, total ? Math.round(100 * ganho / total) : 0);
  const nivel: Nivel = grave || n.valor < .45 ? 'incompativel' : pontos >= 80 && comparados >= 3 ? 'forte' : pontos >= 60 && (comparados >= 2 || n.valor >= .9) ? 'possivel' : 'fraca';
  if (comparados === 1) contra.push('Só o nome pôde ser comparado');
  return { pontos, nivel, favor, contra, comparados };
}

/** Catálogos trazem documentos, não pessoas: aí só se verifica se o nome aparece na descrição. */
export function avaliar(alvo: Ficha, r: Registro, pesos: Pesos, faixa: Faixa): Vinculo {
  if (r.pessoa) return comparar(alvo, r.pessoa, pesos, faixa);
  const s = compararNomes(alvo.nome, `${r.titulo} ${r.resumo ?? ''}`), pontos = Math.round(s.valor * 55);
  return { pontos, nivel: 'fraca', comparados: 1, favor: s.valor >= .75 ? [`O nome aparece na descrição (${s.motivo})`] : [], contra: [s.valor >= .75 ? 'É um documento: leia para confirmar de quem trata' : 'O nome completo não aparece na descrição'] };
}

export type Par = { a: Registro; b: Registro; v: Vinculo };
/** Cruza registros de fontes diferentes. Mesmo nome com dados que se contradizem vira homônimo. */
export function cruzar(registros: Registro[], pesos: Pesos): { mesmaPessoa: Par[]; homonimos: Par[] } {
  const p = registros.filter(r => r.pessoa).slice(0, 60), mesmaPessoa: Par[] = [], homonimos: Par[] = [];
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
    const a = p[i], b = p[j]; if (a.url === b.url || compararNomes(a.pessoa!.nome, b.pessoa!.nome).valor < .8 || compararNomes(b.pessoa!.nome, a.pessoa!.nome).valor < .8) continue;
    const v = comparar(a.pessoa!, b.pessoa!, pesos);
    if (v.nivel === 'incompativel') homonimos.push({ a, b, v });
    else if (a.fonte !== b.fonte && v.comparados > 1 && v.nivel !== 'fraca') mesmaPessoa.push({ a, b, v });
  }
  return { mesmaPessoa: mesmaPessoa.sort((x, y) => y.v.pontos - x.v.pontos).slice(0, 10), homonimos: homonimos.slice(0, 10) };
}
