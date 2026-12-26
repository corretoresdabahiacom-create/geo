import { cacheGet, cacheSet } from './cache';

export type Pessoa = { id: string; nome: string; sobrenome: string; nascimento: string; local: string; obito: string; pai: string; mae: string; notas: string };
export const pessoaVazia = (): Pessoa => ({ id: crypto.randomUUID(), nome: '', sobrenome: '', nascimento: '', local: '', obito: '', pai: '', mae: '', notas: '' });
export const nomeDe = (p: Pessoa) => `${p.nome} ${p.sobrenome}`.trim() || 'Sem nome';
export const lerArvore = async () => (await cacheGet<Pessoa[]>('arvore')) ?? [];
export const gravarArvore = (l: Pessoa[]) => cacheSet('arvore', l);

/** Quem não pode ser pai ou mãe de alguém: a própria pessoa e seus descendentes. */
export function descendentes(id: string, l: Pessoa[], vistos = new Set([id])): Set<string> {
  for (const p of l) if ((p.pai === id || p.mae === id) && !vistos.has(p.id)) { vistos.add(p.id); descendentes(p.id, l, vistos); }
  return vistos;
}

const MESES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** 12/03/1890 vira 12 MAR 1890; o que não é data GEDCOM vai entre parênteses, como manda o padrão. */
const dataGedcom = (d: string) => {
  const m = /^(?:(\d{1,2})\/)?(\d{1,2})\/(\d{3,4})$/.exec(d.trim());
  if (m && MESES[+m[2] - 1]) return `${m[1] ? `${+m[1]} ` : ''}${MESES[+m[2] - 1]} ${m[3]}`;
  return /^[A-Z0-9 ]+$/.test(d.trim()) ? d.trim() : `(${d.replace(/[\r\n()]+/g, ' ').trim()})`;
};
const dataBr = (d: string) => {
  const m = /^(?:(\d{1,2}) )?([A-Z]{3}) (\d{3,4})$/i.exec(d.trim()); const mes = m ? MESES.indexOf(m[2].toUpperCase()) + 1 : 0;
  if (m && mes) return [m[1], mes, m[3]].filter(Boolean).map(x => String(x).padStart(2, '0')).join('/');
  return d.trim().replace(/^\((.*)\)$/, '$1');
};

export function paraGedcom(l: Pessoa[]): string {
  const ref = new Map(l.map((p, i) => [p.id, `@I${i + 1}@`]));
  const familias = new Map<string, Pessoa[]>();
  for (const p of l) if (ref.has(p.pai) || ref.has(p.mae)) { const k = `${p.pai}|${p.mae}`; familias.set(k, [...(familias.get(k) ?? []), p]); }
  const linhas = ['0 HEAD', '1 SOUR GeneaBrasil', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8'];
  const limpa = (s: string) => s.replace(/[\r\n]+/g, ' ');
  for (const p of l) {
    linhas.push(`0 ${ref.get(p.id)} INDI`, `1 NAME ${limpa(p.nome)} /${limpa(p.sobrenome)}/`);
    if (p.nascimento || p.local) linhas.push('1 BIRT', ...(p.nascimento ? [`2 DATE ${dataGedcom(p.nascimento)}`] : []), ...(p.local ? [`2 PLAC ${limpa(p.local)}`] : []));
    if (p.obito) linhas.push('1 DEAT', `2 DATE ${dataGedcom(p.obito)}`);
    if (p.notas) p.notas.split(/\r?\n/).forEach((n, i) => linhas.push(i ? `2 CONT ${n}` : `1 NOTE ${n}`));
  }
  [...familias.values()].forEach((filhos, i) => {
    const { pai, mae } = filhos[0];
    linhas.push(`0 @F${i + 1}@ FAM`, ...(ref.has(pai) ? [`1 HUSB ${ref.get(pai)}`] : []), ...(ref.has(mae) ? [`1 WIFE ${ref.get(mae)}`] : []), ...filhos.map(f => `1 CHIL ${ref.get(f.id)}`));
  });
  return [...linhas, '0 TRLR', ''].join('\n');
}

export function deGedcom(texto: string): Pessoa[] {
  const pessoas = new Map<string, Pessoa>(); const familias: { HUSB?: string; WIFE?: string; CHIL: string[] }[] = [];
  let p: Pessoa | null = null; let f: typeof familias[number] | null = null; let nivel1 = '';
  for (const linha of texto.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(@[^@]+@)?\s*(\S+) ?(.*)$/.exec(linha); if (!m) continue;
    const [, n, id, tag, v] = m;
    if (n === '0') {
      p = null; f = null; nivel1 = '';
      if (tag === 'INDI' && id) pessoas.set(id, p = pessoaVazia());
      if (tag === 'FAM') familias.push(f = { CHIL: [] });
      continue;
    }
    if (n === '1') nivel1 = tag;
    if (f && n === '1') { if (tag === 'CHIL') f.CHIL.push(v.trim()); else if (tag === 'HUSB' || tag === 'WIFE') f[tag] = v.trim(); }
    if (!p) continue;
    // Só o primeiro NAME/data vale: os seguintes são nomes e datas alternativos.
    if (n === '1' && tag === 'NAME' && !p.nome && !p.sobrenome) { const [a, b = '', c = ''] = v.split('/'); p.nome = `${a.trim()} ${c.trim()}`.trim(); p.sobrenome = b.trim(); }
    if (n === '1' && tag === 'NOTE') p.notas += (p.notas && '\n') + v;
    if (n === '2' && nivel1 === 'NOTE' && (tag === 'CONT' || tag === 'CONC')) p.notas += (tag === 'CONT' ? '\n' : '') + v;
    if (n === '2' && nivel1 === 'BIRT' && tag === 'DATE') p.nascimento ||= dataBr(v);
    if (n === '2' && nivel1 === 'BIRT' && tag === 'PLAC') p.local ||= v;
    if (n === '2' && nivel1 === 'DEAT' && tag === 'DATE') p.obito ||= dataBr(v);
  }
  for (const { HUSB, WIFE, CHIL } of familias) for (const c of CHIL) {
    const filho = pessoas.get(c); if (!filho) continue;
    filho.pai ||= pessoas.get(HUSB ?? '')?.id ?? ''; filho.mae ||= pessoas.get(WIFE ?? '')?.id ?? '';
  }
  return [...pessoas.values()];
}
