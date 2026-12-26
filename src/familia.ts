import { cacheGet, cacheSet } from './cache';
import type { Citada, Ficha, Natureza, Papel, Registro, Transcricao } from './tipos';
import { separar } from './nomes';
import { anoDe, comparar, type Vinculo } from './vinculo';

export const DOCUMENTOS = { nascimento: 'nascimento ou batismo', casamento: 'casamento', obito: 'óbito', naturalizacao: 'naturalização', imigracao: 'imigração', outro: 'outro' } as const;
export const fichaVazia = (): Required<Ficha> => ({ nome: '', nascimento: '', local: '', obito: '', localObito: '', sepultamento: '', casamento: '', pai: '', mae: '', conjuge: '', profissao: '', nacionalidade: '' });
/** `ficha` é o que o documento diz da pessoa, com a grafia dele: é o que permite ligar um registro a outro. */
export type Fonte = { tipo: keyof typeof DOCUMENTOS; texto: string; url: string; natureza: Natureza; data: string; lugar: string; ficha: Ficha };
export const fonteVazia = (): Fonte => ({ tipo: 'nascimento', texto: '', url: '', natureza: 'usuario', data: '', lugar: '', ficha: fichaVazia() });
export type Evento = { data: string; lugar: string; texto: string };
export type Pessoa = {
  id: string; nome: string; sobrenome: string; sexo: '' | 'M' | 'F'; nascimento: string; local: string; obito: string; localObito: string; sepultamento: string; casamento: string; profissao: string;
  nacionalidade: string; naturalizacao: string; pai: string; mae: string; conjuges: string[]; notas: string; viva: '' | 'sim' | 'nao'; eventos: Evento[]; fontes: Fonte[];
};
export const pessoaVazia = (): Pessoa => ({ id: crypto.randomUUID(), nome: '', sobrenome: '', sexo: '', nascimento: '', local: '', obito: '', localObito: '', sepultamento: '', casamento: '', profissao: '',
  nacionalidade: '', naturalizacao: '', pai: '', mae: '', conjuges: [], notas: '', viva: '', eventos: [], fontes: [] });
export const nomeDe = (p: Pessoa) => `${p.nome} ${p.sobrenome}`.trim() || 'Sem nome';

/** Dá a um valor de fora (cópia restaurada, versão antiga) a forma do modelo: campo que falta ou com tipo errado volta ao padrão. */
export function moldar<T>(m: T, v: any): T {
  if (Array.isArray(m)) return (Array.isArray(v) ? v.slice(0, 50000).map(x => moldar(m[0], x)) : []) as T;
  if (m && typeof m === 'object') return Object.fromEntries(Object.entries(m).map(([k, x]) => [k, moldar(x, v?.[k])])) as T;
  return typeof v === typeof m ? v : m;
}
const MOLDE_PESSOA: Pessoa = { ...pessoaVazia(), conjuges: [''], eventos: [{ data: '', lugar: '', texto: '' }], fontes: [fonteVazia()] };
export const moldarArvore = (v: unknown): Pessoa[] => moldar([MOLDE_PESSOA], v).map(p => p.id === MOLDE_PESSOA.id ? { ...p, id: crypto.randomUUID() } : p);
export const lerArvore = async () => moldarArvore(await cacheGet('arvore'));
export type Mudanca = { quando: string; acao: string; antes: Pessoa[] };
export const lerHistorico = async () => (await cacheGet<Mudanca[]>('historico')) ?? [];
export async function gravarArvore(l: Pessoa[], acao: string, antes: Pessoa[]) {
  await cacheSet('arvore', l);
  const historico = [{ quando: new Date().toISOString(), acao, antes }, ...await lerHistorico()].slice(0, 30);
  await cacheSet('historico', historico); return historico;
}

/** Quem não pode ser pai ou mãe de alguém: a própria pessoa e seus descendentes. */
export function descendentes(id: string, l: Pessoa[], vistos = new Set([id])): Set<string> {
  for (const p of l) if ((p.pai === id || p.mae === id) && !vistos.has(p.id)) { vistos.add(p.id); descendentes(p.id, l, vistos); }
  return vistos;
}
export function ancestrais(id: string, mapa: Map<string, Pessoa>): Map<string, number> {
  const d = new Map([[id, 0]]), fila = [id];
  for (let x = fila.shift(); x; x = fila.shift()) { const p = mapa.get(x); for (const g of [p?.pai, p?.mae]) if (g && mapa.has(g) && !d.has(g)) { d.set(g, d.get(x)! + 1); fila.push(g); } }
  return d;
}
/** Linha direta do antepassado (primeiro) até a pessoa (último), seguindo pai e mãe. */
export function linhaDireta(de: string, ate: string, mapa: Map<string, Pessoa>, vistos = new Set<string>()): Pessoa[] | null {
  const p = mapa.get(ate); if (!p || vistos.has(ate)) return null;
  if (de === ate) return [p];
  vistos.add(ate);
  for (const g of [p.pai, p.mae]) { const c = g && linhaDireta(de, g, mapa, vistos); if (c) return [...c, p]; }
  return null;
}

const G = (p: Pessoa, m: string, f: string) => p.sexo === 'M' ? m : p.sexo === 'F' ? f : `${m} ou ${f}`;
const GRAU = ['', '', '', 'bis', 'tris', 'tetra'];
/** O que `a` é de `b`, só por relações registradas na árvore. Sobrenome igual não conta. */
export function parentesco(a: Pessoa, b: Pessoa, l: Pessoa[]): string | null {
  if (a.id === b.id) return 'a mesma pessoa';
  const mapa = new Map(l.map(p => [p.id, p])), A = ancestrais(a.id, mapa), B = ancestrais(b.id, mapa);
  const comum = [...A].filter(([id]) => B.has(id)).map(([id, da]) => [da, B.get(id)!] as const).sort((x, y) => x[0] + x[1] - y[0] - y[1])[0];
  if (comum) {
    const [da, db] = comum, longe = (n: number, m: string, f: string) => n <= 5 ? `${GRAU[n]}${G(a, m, f)}` : `${n - 1}º ${G(a, m, f)}`;
    if (da === 0) return db === 1 ? G(a, 'pai', 'mãe') : longe(db, 'avô', 'avó');
    if (db === 0) return da === 1 ? G(a, 'filho', 'filha') : longe(da, 'neto', 'neta');
    if (da === 1 && db === 1) {
      const igual = (k: 'pai' | 'mae') => a[k] && a[k] === b[k], difere = (k: 'pai' | 'mae') => a[k] && b[k] && a[k] !== b[k];
      return igual('pai') && igual('mae') ? G(a, 'irmão', 'irmã') : difere('pai') || difere('mae') ? G(a, 'meio-irmão', 'meia-irmã') : `${G(a, 'irmão', 'irmã')} por um dos pais (falta registrar o outro)`;
    }
    if (da === 1) return db === 2 ? G(a, 'tio', 'tia') : db === 3 ? G(a, 'tio-avô', 'tia-avó') : `${G(a, 'tio', 'tia')} de ${db - 1}ª geração`;
    if (db === 1) return da === 2 ? G(a, 'sobrinho', 'sobrinha') : da === 3 ? G(a, 'sobrinho-neto', 'sobrinha-neta') : `${G(a, 'sobrinho', 'sobrinha')} de ${da - 1}ª geração`;
    return da === db ? `${G(a, 'primo', 'prima')} de ${da - 1}º grau` : `${G(a, 'primo', 'prima')} (${da} e ${db} gerações até o antepassado comum)`;
  }
  if (a.conjuges.includes(b.id) || b.conjuges.includes(a.id) || l.some(p => (p.pai === a.id && p.mae === b.id) || (p.pai === b.id && p.mae === a.id))) return 'cônjuge ou companhia';
  return null;
}

/** Sem óbito, nascimento há mais de 110 anos nem filhos antigos, a ficha é tratada como de pessoa viva. */
export function podeEstarViva(p: Pessoa, l: Pessoa[], hoje = new Date().getFullYear()): boolean {
  if (p.viva) return p.viva === 'sim';
  if (p.obito || p.sepultamento) return false;
  const n = anoDe(p.nascimento) ?? Math.min(...l.filter(f => f.pai === p.id || f.mae === p.id).map(f => (anoDe(f.nascimento) ?? Infinity) - 18), (anoDe(p.casamento) ?? Infinity) - 16);
  return n > hoje - 110 || !Number.isFinite(n);
}
/** Cópia para compartilhar: de quem pode estar vivo ficam só os vínculos. */
export const semVivos = (l: Pessoa[]) => l.map(p => podeEstarViva(p, l) ? { ...pessoaVazia(), id: p.id, nome: 'Pessoa viva', sexo: p.sexo, pai: p.pai, mae: p.mae, conjuges: p.conjuges, viva: 'sim' as const } : p);

export function fichaDe(p: Pessoa, mapa: Map<string, Pessoa>): Ficha {
  const n = (id?: string) => { const x = id && mapa.get(id); return x ? nomeDe(x) : undefined; };
  return { nome: nomeDe(p), nascimento: p.nascimento, local: p.local, obito: p.obito, pai: n(p.pai), mae: n(p.mae), conjuge: n(p.conjuges[0]), profissao: p.profissao };
}
export type Parecida = { p: Pessoa; v: Vinculo };
export const parecidas = (f: Ficha, l: Pessoa[]): Parecida[] => { const mapa = new Map(l.map(p => [p.id, p])); return l.map(p => ({ p, v: comparar(f, fichaDe(p, mapa)) })).filter(x => x.v.nivel === 'forte' || x.v.nivel === 'possivel').sort((a, b) => b.v.pontos - a.v.pontos).slice(0, 3); };

const tipoFonte = (t: string): Fonte['tipo'] => /batis|nasc/i.test(t) ? 'nascimento' : /casam|matrim/i.test(t) ? 'casamento' : /[óo]bito|sepult|falec/i.test(t) ? 'obito' : /natural/i.test(t) ? 'naturalizacao' : /passag|imigr|bordo/i.test(t) ? 'imigracao' : 'outro';
export function deRegistro(r: Registro): Partial<Pessoa> {
  const f = r.pessoa;
  return { ...separar(f?.nome ?? r.titulo), nascimento: f?.nascimento ?? '', local: f?.local ?? '', obito: f?.obito ?? '', localObito: f?.localObito ?? '', sepultamento: f?.sepultamento ?? '', casamento: f?.casamento ?? '', profissao: f?.profissao ?? '', nacionalidade: f?.nacionalidade ?? '',
    notas: [f?.pai && `Pai citado: ${f.pai}`, f?.mae && `Mãe citada: ${f.mae}`, f?.conjuge && `Cônjuge citado: ${f.conjuge}`].filter(Boolean).join('\n'), fontes: [{ ...fonteVazia(), tipo: r.tipo === 'imigracao' ? 'imigracao' : tipoFonte(r.titulo), texto: `${r.titulo}. ${r.instituicao}`, url: r.url, natureza: r.natureza, data: r.data ?? '', lugar: r.local ?? '', ficha: { ...fichaVazia(), ...f } }] };
}
/** Junta um registro a quem já está na árvore: acrescenta a fonte e só preenche o que estava vazio. */
export function juntar(p: Pessoa, r: Registro): Pessoa {
  const x = deRegistro(r), vazios = Object.fromEntries((['nascimento', 'local', 'obito', 'localObito', 'sepultamento', 'casamento', 'profissao', 'nacionalidade'] as const).filter(k => !p[k] && x[k]).map(k => [k, x[k]]));
  return { ...p, ...vazios, fontes: p.fontes.some(f => f.url === r.url) ? p.fontes : [...p.fontes, ...x.fontes!] };
}

/** O que a transcrição diz de cada pessoa citada, com os parentes pela posição no documento. */
export const PARENTES: Partial<Record<Papel, [pai: Papel | '', mae: Papel | '', conjuge: Papel | '']>> = { principal: ['pai', 'mae', 'conjuge'], pai: ['avo_paterno', 'avo_paterna', 'mae'], mae: ['avo_materno', 'avo_materna', 'pai'], conjuge: ['', '', 'principal'], filho: ['principal', 'conjuge', ''] };
export function fichaCitada(t: Transcricao, c: Citada, chefeMulher = false): Ficha {
  const nome = (k: Papel | '') => (k && t.pessoas.find(p => p.papel === k)?.nome) || '', [a, b, cj] = PARENTES[c.papel] ?? ['', '', ''], [pai, mae] = c.papel === 'filho' && chefeMulher ? [b, a] : [a, b];
  const tipo = tipoFonte(t.tipo), eu = c.papel === 'principal', ano = anoDe(t.evento.data), idade = +(/^\D*(\d{1,3})(?!\d)(?!\s*(m[eê]s|dia))/i.exec(c.idade)?.[1] ?? NaN);
  return { ...fichaVazia(), nome: c.nome, pai: nome(pai), mae: nome(mae), conjuge: nome(cj), profissao: c.profissao, nacionalidade: c.nacionalidade, local: c.origem || (eu && tipo === 'nascimento' ? t.evento.lugar : ''),
    nascimento: eu && tipo === 'nascimento' ? t.evento.data : ano && idade ? `c. ${ano - idade}` : '', casamento: tipo === 'casamento' && (eu || c.papel === 'conjuge') ? t.evento.data : '', obito: eu && tipo === 'obito' ? t.evento.data : '' };
}

export type Escolha = { citada: Citada; alvo: string }; // alvo: '' = nova pessoa, ou o id de uma ficha existente
const FAMILIA: Papel[] = ['principal', 'pai', 'mae', 'conjuge', 'avo_paterno', 'avo_paterna', 'avo_materno', 'avo_materna', 'filho'];
export const daFamilia = (c: Citada) => FAMILIA.includes(c.papel);
/** Aplica à árvore só o que a pessoa aprovou. Vínculo já registrado nunca é trocado: vira aviso. */
export function aplicar(t: Transcricao, escolhas: Escolha[], l: Pessoa[], conferida: boolean): { pessoas: Pessoa[]; avisos: string[] } {
  const lista = l.map(p => ({ ...p })), avisos: string[] = [], porPapel = new Map<Papel, Pessoa>(), filhos: Pessoa[] = [];
  const chefeMulher = lista.find(x => x.id === escolhas.find(e => e.citada.papel === 'principal')?.alvo)?.sexo === 'F';
  const fonte: Fonte = { ...fonteVazia(), data: t.evento.data, lugar: t.evento.lugar, tipo: tipoFonte(t.tipo), texto: `${t.tipo}: ${t.resumo}`, url: '', natureza: conferida ? 'documental' : 'transcrita' };
  for (const { citada: c, alvo } of escolhas) {
    let p = lista.find(x => x.id === alvo); const S: Record<string, Pessoa['sexo']> = { pai: 'M', mae: 'F', avo_paterno: 'M', avo_paterna: 'F', avo_materno: 'M', avo_materna: 'F' };
    if (!p) { p = { ...pessoaVazia(), ...separar(c.nome) }; lista.push(p); }
    p.sexo ||= S[c.papel] ?? ''; p.profissao ||= c.profissao; p.nacionalidade ||= c.nacionalidade; // O batismo do filho cita o pai, mas não é o batismo do pai: para ele o documento conta só como citação.
    const dele = c.papel === 'principal' || fonte.tipo === 'imigracao' || (fonte.tipo === 'casamento' && c.papel === 'conjuge');
    p.fontes = [...p.fontes, { ...fonte, tipo: dele ? fonte.tipo : 'outro', ficha: fichaCitada(t, c, chefeMulher) }];
    if (c.origem && c.papel !== 'principal') p.local ||= c.origem;
    if (c.papel === 'filho') filhos.push(p); else porPapel.set(c.papel, p);
  }
  const P = (k: Papel) => porPapel.get(k), eu = P('principal');
  const por = (p: Pessoa | undefined, k: 'pai' | 'mae' | 'nascimento' | 'obito' | 'casamento' | 'local', v?: string) => {
    if (!p || !v || p[k] === v) return;
    if (p[k]) avisos.push(`${nomeDe(p)}: ${k === 'mae' ? 'mãe' : k} já registrado(a) e mantido(a).`);
    else if ((k === 'pai' || k === 'mae') && descendentes(p.id, lista).has(v)) avisos.push(`${nomeDe(p)}: vínculo ignorado, criaria um ciclo.`);
    else p[k] = v;
  };
  por(eu, 'pai', P('pai')?.id); por(eu, 'mae', P('mae')?.id);
  por(P('pai'), 'pai', P('avo_paterno')?.id); por(P('pai'), 'mae', P('avo_paterna')?.id); por(P('mae'), 'pai', P('avo_materno')?.id); por(P('mae'), 'mae', P('avo_materna')?.id);
  for (const f of filhos) { por(f, chefeMulher ? 'mae' : 'pai', eu?.id); por(f, chefeMulher ? 'pai' : 'mae', P('conjuge')?.id); }
  const c = P('conjuge'); if (eu && c && !eu.conjuges.includes(c.id)) { eu.conjuges = [...eu.conjuges, c.id]; if (!c.conjuges.includes(eu.id)) c.conjuges = [...c.conjuges, eu.id]; }
  const { data, lugar } = t.evento;
  if (fonte.tipo === 'nascimento') { por(eu, 'nascimento', data); por(eu, 'local', lugar); }
  if (fonte.tipo === 'casamento') { por(eu, 'casamento', data); por(c, 'casamento', data); }
  if (fonte.tipo === 'obito') { por(eu, 'obito', data); if (eu && lugar) eu.localObito ||= lugar; }
  if (fonte.tipo === 'imigracao') for (const p of [eu, c, ...filhos]) if (p) p.eventos = [...p.eventos, { data, lugar, texto: t.tipo }];
  if (fonte.tipo === 'naturalizacao' && eu) eu.naturalizacao ||= data;
  return { pessoas: lista, avisos };
}

export type Marco = { ano?: number; data: string; lugar: string; texto: string; p: Pessoa };
export const marcos = (l: Pessoa[]): Marco[] => l.flatMap(p => [
  { data: p.nascimento, lugar: p.local, texto: 'nascimento' }, { data: p.casamento, lugar: '', texto: 'casamento' }, { data: p.naturalizacao, lugar: '', texto: 'naturalização' }, ...p.eventos, { data: p.obito, lugar: p.localObito, texto: 'falecimento' }
].filter(m => m.data || m.lugar).map(m => ({ ...m, ano: anoDe(m.data), p }))).sort((a, b) => (a.ano ?? 9999) - (b.ano ?? 9999));

export type Documento = { id: string; quando: string; imagem: string; t: Transcricao; conferida: boolean; pessoas: string[] };
const MOLDE_DOC: Documento = { id: '', quando: '', imagem: '', conferida: false, pessoas: [''], t: { tipo: '', resumo: '', literal: '', moderna: '', confianca: 'baixa', motor: '', evento: { data: '', lugar: '' }, datas: [''], lugares: [''], duvidas: [''],
  pessoas: [{ nome: '', papel: 'outro', idade: '', profissao: '', nacionalidade: '', origem: '' }] } };
export const moldarDocumentos = (v: unknown): Documento[] => moldar([MOLDE_DOC], v).filter(d => d.id && /^data:image\//.test(d.imagem));
export const lerDocumentos = async () => moldarDocumentos(await cacheGet('documentos'));
export const gravarDocumentos = (l: Documento[]) => cacheSet('documentos', l);

export const baixar = (nome: string, texto: string, tipo = 'text/plain') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

export type Laco = 'pai' | 'mae' | 'conjuge' | 'filho' | 'irmao';
/** Quadro aberto só para ligar irmãos, à espera do nome. */
export const semNome = (p?: Pessoa) => !p || !(p.nome || p.sobrenome);
const casar = (l: Pessoa[], a: string, b: string) => l.map(p => p.id === a && !p.conjuges.includes(b) ? { ...p, conjuges: [...p.conjuges, b] } : p.id === b && !p.conjuges.includes(a) ? { ...p, conjuges: [...p.conjuges, a] } : p);
/** Desfaz as ligações com filhos e cônjuges. Os pais da própria pessoa continuam com ela. */
const soltar = (l: Pessoa[], id: string) => l.map(p => ({ ...p, pai: p.pai === id ? '' : p.pai, mae: p.mae === id ? '' : p.mae, conjuges: p.id === id ? [] : p.conjuges.filter(c => c !== id) }));
export const excluir = (l: Pessoa[], id: string) => soltar(l, id).filter(p => p.id !== id);
/** Põe quem já está na árvore como pai ou mãe de alguém. Ao mudar de lugar, sai antes de onde estava. */
export function ligar(l: Pessoa[], alvo: Pessoa, laco: 'pai' | 'mae', id: string, mudar = false): Pessoa[] {
  const vaga = alvo[laco], outro = alvo[laco === 'pai' ? 'mae' : 'pai'], x = (vaga ? excluir(l, vaga) : l), y = (mudar ? soltar(x, id) : x), irmaos = new Set([alvo.id, ...l.filter(p => vaga && p[laco] === vaga).map(p => p.id)]);
  const z = y.map(p => irmaos.has(p.id) ? { ...p, [laco]: id } : p.id === id && !p.sexo ? { ...p, sexo: laco === 'pai' ? 'M' as const : 'F' as const } : p); return outro && outro !== id ? casar(z, outro, id) : z;
}
/** Quadros vazios em que a pessoa caberia, sem virar antepassada de si mesma. */
export function lugaresPara(p: Pessoa, l: Pessoa[]): { alvo: Pessoa; laco: 'pai' | 'mae' }[] {
  const mapa = new Map(l.map(x => [x.id, x])), acima = ancestrais(p.id, mapa);
  return l.filter(x => !semNome(x) && !acima.has(x.id)).flatMap(alvo => (['pai', 'mae'] as const).filter(k => p.sexo !== (k === 'pai' ? 'F' : 'M') && semNome(mapa.get(alvo[k]))).map(laco => ({ alvo, laco })));
}
/** Liga uma pessoa nova a quem já está na árvore. Pai e mãe da mesma pessoa viram casal, e o filho recebe também o cônjuge único. */
export function acrescentar(l: Pessoa[], alvo: Pessoa, laco: Laco, nova: Pessoa): Pessoa[] {
  if (laco === 'conjuge') return casar([...l, nova], alvo.id, nova.id);
  if (laco === 'filho') { const eMae = alvo.sexo === 'F', outro = alvo.conjuges.length === 1 ? alvo.conjuges[0] : ''; return [...l, { ...nova, pai: eMae ? outro : alvo.id, mae: eMae ? alvo.id : outro }]; }
  if (laco === 'irmao') {
    if (alvo.pai || alvo.mae) return [...l, { ...nova, pai: alvo.pai, mae: alvo.mae }];
    const pai = { ...pessoaVazia(), sexo: 'M' as const }, mae = { ...pessoaVazia(), sexo: 'F' as const };
    return casar([...l.map(p => p.id === alvo.id ? { ...p, pai: pai.id, mae: mae.id } : p), pai, mae, { ...nova, pai: pai.id, mae: mae.id }], pai.id, mae.id);
  }
  const vaga = l.find(p => p.id === alvo[laco]); if (vaga && semNome(vaga)) return l.map(p => p === vaga ? { ...nova, id: p.id, pai: p.pai, mae: p.mae, conjuges: p.conjuges } : p);
  const outro = laco === 'pai' ? alvo.mae : alvo.pai, x = [...l.map(p => p.id === alvo.id ? { ...p, [laco]: nova.id } : p), nova];
  return outro ? casar(x, outro, nova.id) : x;
}
