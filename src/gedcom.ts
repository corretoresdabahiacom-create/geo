import { fonteVazia, type Pessoa, pessoaVazia, nomeDe } from './familia';
import { NATUREZAS } from './tipos';

const MESES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** 12/03/1890 vira 12 MAR 1890. Devolve null quando não é uma data que o GEDCOM entenda. */
const dataPadrao = (d: string): string | null => {
  const m = /^(?:(\d{1,2})\/)?(\d{1,2})\/(\d{3,4})$/.exec(d.trim());
  if (m && MESES[+m[2] - 1]) return `${m[1] ? `${+m[1]} ` : ''}${MESES[+m[2] - 1]} ${m[3]}`;
  const c = /^c\. ?(\d{3,4})$/.exec(d.trim()); if (c) return `ABT ${c[1]}`;
  return /^((ABT|BEF|AFT|EST|CAL|BET|AND|FROM|TO|[A-Z]{3}|\d{1,4}) ?)+$/.test(d.trim()) ? d.trim() : null;
};
const dataBr = (d: string) => {
  const m = /^(?:(\d{1,2}) )?([A-Z]{3}) (\d{3,4})$/i.exec(d.trim()), mes = m ? MESES.indexOf(m[2].toUpperCase()) + 1 : 0;
  if (m && mes) return [m[1], mes, m[3]].filter(Boolean).map(x => String(x).padStart(2, '0')).join('/');
  return d.trim().replace(/^\((.*)\)$/, '$1');
};
const uma = (s: string) => s.replace(/[\r\n]+/g, ' ');

export function paraGedcom(l: Pessoa[], versao: '5.5.1' | '7.0' = '5.5.1'): string {
  const v7 = versao === '7.0', ref = new Map(l.map((p, i) => [p.id, `@I${i + 1}@`])), fams = new Map<string, { pai: string; mae: string; filhos: Pessoa[]; casamento: string }>();
  const fam = (pai: string, mae: string) => { const k = `${pai}|${mae}`; if (!fams.has(k)) fams.set(k, { pai, mae, filhos: [], casamento: '' }); return fams.get(k)!; };
  for (const p of l) if (ref.has(p.pai) || ref.has(p.mae)) fam(ref.has(p.pai) ? p.pai : '', ref.has(p.mae) ? p.mae : '').filhos.push(p);
  for (const p of l) for (const c of p.conjuges) { const q = l.find(x => x.id === c); if (!q) continue; const [h, w] = p.sexo === 'F' || q.sexo === 'M' ? [q, p] : [p, q]; const f = fams.get(`${w.id}|${h.id}`) ?? fam(h.id, w.id); f.casamento ||= p.casamento || q.casamento; }
  const linhas = ['0 HEAD', ...(v7 ? ['1 GEDC', '2 VERS 7.0', '1 SOUR GeneaBrasil'] : ['1 SOUR GeneaBrasil', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8'])];
  const texto = (n: number, tag: string, s: string) => s.split(/\r?\n/).forEach((x, i) => linhas.push(i ? `${n + 1} CONT ${x}` : `${n} ${tag} ${x}`));
  const data = (d: string) => { if (!d) return; const x = dataPadrao(d); if (x) linhas.push(`2 DATE ${x}`); else if (v7) linhas.push('2 DATE', `3 PHRASE ${uma(d)}`); else linhas.push(`2 DATE (${uma(d).replace(/[()]/g, '')})`); };
  const fato = (tag: string, d: string, lugar = '', nota = '') => { if (!d && !lugar && !nota) return; linhas.push(`1 ${tag}`); if (nota) linhas.push(`2 TYPE ${uma(nota)}`); data(d); if (lugar) linhas.push(`2 PLAC ${uma(lugar)}`); };
  const fontes: Pessoa['fontes'] = [], idFonte = (f: Pessoa['fontes'][number]) => { let i = fontes.findIndex(x => x.texto === f.texto && x.url === f.url); if (i < 0) i = fontes.push(f) - 1; return `@S${i + 1}@`; };
  for (const p of l) {
    linhas.push(`0 ${ref.get(p.id)} INDI`, `1 NAME ${uma(p.nome)} /${uma(p.sobrenome)}/`); if (p.sexo) linhas.push(`1 SEX ${p.sexo}`);
    fato('BIRT', p.nascimento, p.local); fato('DEAT', p.obito, p.localObito); fato('BURI', '', p.sepultamento); fato('NATU', p.naturalizacao);
    if (p.profissao) linhas.push(`1 OCCU ${uma(p.profissao)}`); if (p.nacionalidade) linhas.push(`1 NATI ${uma(p.nacionalidade)}`);
    for (const e of p.eventos) fato('EVEN', e.data, e.lugar, e.texto || 'evento');
    if (p.notas) texto(1, 'NOTE', p.notas);
    for (const f of p.fontes) linhas.push(`1 SOUR ${idFonte(f)}`);
    [...fams.values()].forEach((f, i) => { if (f.filhos.includes(p)) linhas.push(`1 FAMC @F${i + 1}@`); if (f.pai === p.id || f.mae === p.id) linhas.push(`1 FAMS @F${i + 1}@`); });
  }
  [...fams.values()].forEach((f, i) => {
    linhas.push(`0 @F${i + 1}@ FAM`); if (f.pai) linhas.push(`1 HUSB ${ref.get(f.pai)}`); if (f.mae) linhas.push(`1 WIFE ${ref.get(f.mae)}`);
    fato('MARR', f.casamento); f.filhos.forEach(x => linhas.push(`1 CHIL ${ref.get(x.id)}`));
  });
  fontes.forEach((f, i) => { linhas.push(`0 @S${i + 1}@ SOUR`); texto(1, 'TITL', f.texto || f.url); texto(1, 'NOTE', [NATUREZAS[f.natureza], f.url].filter(Boolean).join(' | ')); });
  return [...linhas, '0 TRLR', ''].join('\n');
}

export function deGedcom(textoGed: string): Pessoa[] {
  const pessoas = new Map<string, Pessoa>(), fontes = new Map<string, { texto: string; nota: string }>(), usos: [Pessoa, string][] = [], familias: { HUSB?: string; WIFE?: string; CHIL: string[]; casamento: string }[] = [];
  let p: Pessoa | null = null, f: typeof familias[number] | null = null, s: { texto: string; nota: string } | null = null, n1 = '';
  for (const linha of textoGed.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(@[^@]+@)?\s*(\S+) ?(.*)$/.exec(linha); if (!m) continue;
    const [, n, id, tag, v] = m;
    if (n === '0') {
      p = f = s = null; n1 = '';
      if (tag === 'INDI' && id) pessoas.set(id, p = pessoaVazia()); if (tag === 'FAM') familias.push(f = { CHIL: [], casamento: '' }); if (tag === 'SOUR' && id) fontes.set(id, s = { texto: '', nota: '' });
      continue;
    }
    if (n === '1') n1 = tag;
    if (s) { if (n1 === 'TITL' && (n === '1' || tag === 'CONT' || tag === 'CONC')) s.texto += (tag === 'CONT' ? '\n' : '') + v; if (n === '1' && tag === 'NOTE') s.nota = v; }
    if (f) { if (n === '1' && tag === 'CHIL') f.CHIL.push(v.trim()); else if (n === '1' && (tag === 'HUSB' || tag === 'WIFE')) f[tag] = v.trim(); else if (n1 === 'MARR' && n === '2' && tag === 'DATE') f.casamento ||= dataBr(v); }
    if (!p) continue;
    if (n === '1') {
      // Só o primeiro NAME vale: os seguintes são nomes alternativos.
      if (tag === 'NAME' && !p.nome && !p.sobrenome) { const [a, b = '', c = ''] = v.split('/'); p.nome = `${a.trim()} ${c.trim()}`.trim(); p.sobrenome = b.trim(); }
      if (tag === 'SEX' && (v === 'M' || v === 'F')) p.sexo = v; if (tag === 'OCCU') p.profissao ||= v; if (tag === 'NATI') p.nacionalidade ||= v;
      if (tag === 'NOTE' && !v.startsWith('@')) p.notas += (p.notas && '\n') + v; if (tag === 'SOUR') usos.push([p, v.trim()]);
      if (['EVEN', 'IMMI', 'EMIG', 'RESI', 'CENS'].includes(tag)) p.eventos.push({ data: '', lugar: '', texto: { IMMI: 'imigração', EMIG: 'emigração', RESI: 'residência', CENS: 'censo' }[tag] ?? 'evento' });
      if (tag === 'DEAT') p.viva = 'nao';
    }
    if (n1 === 'NOTE' && n === '2' && (tag === 'CONT' || tag === 'CONC')) p.notas += (tag === 'CONT' ? '\n' : '') + v;
    const D = tag === 'DATE' && n === '2' || tag === 'PHRASE' && n === '3', L = tag === 'PLAC' && n === '2', ev = p.eventos[p.eventos.length - 1];
    if (n1 === 'BIRT') { if (D) p.nascimento ||= dataBr(v); if (L) p.local ||= v; }
    if (n1 === 'DEAT') { if (D) p.obito ||= dataBr(v); if (L) p.localObito ||= v; }
    if (n1 === 'BURI' && L) p.sepultamento ||= v; if (n1 === 'NATU' && D) p.naturalizacao ||= dataBr(v);
    if (ev && ['EVEN', 'IMMI', 'EMIG', 'RESI', 'CENS'].includes(n1)) { if (D) ev.data ||= dataBr(v); if (L) ev.lugar ||= v; if (tag === 'TYPE') ev.texto = v; }
  }
  for (const { HUSB, WIFE, CHIL, casamento } of familias) {
    const h = pessoas.get(HUSB ?? ''), w = pessoas.get(WIFE ?? '');
    if (h && w) { h.conjuges.push(w.id); w.conjuges.push(h.id); } for (const x of [h, w]) if (x) x.casamento ||= casamento;
    for (const c of CHIL) { const x = pessoas.get(c); if (x) { x.pai ||= h?.id ?? ''; x.mae ||= w?.id ?? ''; } }
  }
  const porNome = Object.fromEntries(Object.entries(NATUREZAS).map(([k, v]) => [v, k as keyof typeof NATUREZAS]));
  for (const [x, id] of usos) { const g = fontes.get(id), [nat, url = ''] = (g?.nota ?? '').split(' | '); x.fontes.push({ ...fonteVazia(), tipo: 'outro', texto: g?.texto || id, url: url.startsWith('http') ? url : '', natureza: porNome[nat] ?? 'nao_verificada' }); }
  return [...pessoas.values()];
}

/** GEDCOM X em JSON, o modelo usado pelo FamilySearch. */
export function paraGedcomX(l: Pessoa[]) {
  const ids = new Set(l.map(p => p.id)), g = (t: string) => `http://gedcomx.org/${t}`, vistos = new Set<string>();
  const fato = (t: string, d: string, lugar = '') => d || lugar ? [{ type: g(t), ...(d && { date: { original: d } }), ...(lugar && { place: { original: lugar } }) }] : [];
  return {
    persons: l.map(p => ({ id: p.id, living: p.viva === 'sim', gender: { type: g(p.sexo === 'M' ? 'Male' : p.sexo === 'F' ? 'Female' : 'Unknown') },
      names: [{ nameForms: [{ fullText: nomeDe(p), parts: [{ type: g('Given'), value: p.nome }, { type: g('Surname'), value: p.sobrenome }].filter(x => x.value) }] }],
      facts: [...fato('Birth', p.nascimento, p.local), ...fato('Death', p.obito, p.localObito), ...fato('Burial', '', p.sepultamento), ...fato('Naturalization', p.naturalizacao), ...(p.profissao ? [{ type: g('Occupation'), value: p.profissao }] : [])],
      ...(p.fontes.length && { sources: p.fontes.map((_, i) => ({ description: `#${p.id}-f${i}` })) }) })),
    relationships: [...l.flatMap(p => [p.pai, p.mae].filter(x => ids.has(x)).map(x => ({ type: g('ParentChild'), person1: { resource: `#${x}` }, person2: { resource: `#${p.id}` } }))),
      ...l.flatMap(p => p.conjuges.filter(c => ids.has(c) && !vistos.has([c, p.id].sort().join()) && vistos.add([c, p.id].sort().join())).map(c => ({ type: g('Couple'), person1: { resource: `#${p.id}` }, person2: { resource: `#${c}` }, facts: fato('Marriage', p.casamento) })))],
    sourceDescriptions: l.flatMap(p => p.fontes.map((f, i) => ({ id: `${p.id}-f${i}`, ...(f.url && { about: f.url }), titles: [{ value: f.texto || f.url }] })))
  };
}
export function deGedcomX(d: any): Pessoa[] {
  const m = new Map<string, Pessoa>(); if (!Array.isArray(d?.persons)) return [];
  const g = (t: unknown) => String(t ?? '').split('/').pop(), alvo = (r: any) => m.get(String(r?.resource ?? '').replace(/^.*#/, ''));
  for (const o of d.persons) {
    const p = pessoaVazia(), f = o.names?.[0]?.nameForms?.[0], parte = (t: string) => f?.parts?.filter((x: any) => g(x.type) === t).map((x: any) => x.value).join(' ') ?? '';
    p.nome = parte('Given') || (parte('Surname') ? '' : f?.fullText ?? ''); p.sobrenome = parte('Surname'); p.sexo = g(o.gender?.type) === 'Male' ? 'M' : g(o.gender?.type) === 'Female' ? 'F' : ''; if (o.living === true) p.viva = 'sim';
    for (const x of o.facts ?? []) { const data = x.date?.original ?? '', lugar = x.place?.original ?? ''; switch (g(x.type)) { case 'Birth': p.nascimento ||= data; p.local ||= lugar; break; case 'Death': p.obito ||= data; p.localObito ||= lugar; break; case 'Burial': p.sepultamento ||= lugar; break; case 'Naturalization': p.naturalizacao ||= data; break; case 'Occupation': p.profissao ||= x.value ?? ''; } }
    m.set(String(o.id), p);
  }
  for (const r of d.relationships ?? []) { const a = alvo(r.person1), b = alvo(r.person2); if (!a || !b) continue;
    if (g(r.type) === 'ParentChild') { const k = a.sexo === 'F' || (a.sexo !== 'M' && b.pai) ? 'mae' : 'pai'; b[k] ||= a.id; } else if (g(r.type) === 'Couple') { a.conjuges.push(b.id); b.conjuges.push(a.id); } }
  return [...m.values()];
}
