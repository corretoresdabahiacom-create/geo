import { DOCUMENTOS, type Fonte, fichaVazia, nomeDe, type Pessoa } from './familia';
import { compararNomes } from './nomes';
import type { Consulta, Tipo } from './tipos';
import { anoDe, comparar, type Vinculo } from './vinculo';

/**
 * Cadeia documental entre um antepassado e um descendente. Nada aqui é provado por sobrenome ou por palpite:
 * cada elo depende de um documento que diga o que se afirma, e só é "conferido" se a pessoa o marcou assim.
 */
export const ESTADOS_PROVA = { conferido: 'Provado por documento', transcrito: 'Documento lido, falta conferir', indicio: 'Só indício', falta: 'Falta documento', conflito: 'Documentos se contradizem' } as const;
export type EstadoProva = keyof typeof ESTADOS_PROVA;
export type Busca = { consulta: Partial<Consulta>; tipo: Tipo | '' };
export type Elo = { titulo: string; estado: EstadoProva; provas: string[]; contra: string[]; proximo?: { texto: string; busca: Busca } };
export type Cadeia = { estado: EstadoProva; elos: Elo[] };

const ORDEM: EstadoProva[] = ['conflito', 'falta', 'indicio', 'transcrito', 'conferido'];
const pior = (l: EstadoProva[]) => ORDEM.find(e => l.includes(e)) ?? 'falta';
const citar = (f: Fonte) => `${DOCUMENTOS[f.tipo] ?? 'documento'}${f.data ? `, ${f.data}` : ''}${f.lugar ? `, ${f.lugar}` : ''}${f.texto ? `: ${f.texto}` : ''}`;
const rotulo = (f: Fonte) => `${f.tipo === 'outro' ? f.texto.split(':')[0].toLowerCase() || 'outro documento' : DOCUMENTOS[f.tipo]}${anoDe(f.data) ? ` (${anoDe(f.data)})` : ''}`;
const forca = (f: Fonte): EstadoProva => f.natureza === 'documental' ? 'conferido' : f.natureza === 'transcrita' ? 'transcrito' : 'indicio';
/** Quem atravessou: tem documento de chegada, naturalização ou nacionalidade de fora. */
export const estrangeiro = (p: Pessoa) => p.fontes.some(f => f.tipo === 'imigracao' || f.tipo === 'naturalizacao') || !!p.naturalizacao || (!!p.nacionalidade && !/^brasil/i.test(p.nacionalidade));

function busca(p: Pessoa, tipo: Tipo | '', extra: Partial<Consulta> = {}): Busca {
  const n = anoDe(p.nascimento);
  return { tipo, consulta: { nome: p.nome, sobrenome: p.sobrenome, de: n ? String(n - 3) : '', ate: n ? String(n + 3) : '', grafias: '1', ...extra } };
}

/** O filho tem documento que nomeia este pai ou esta mãe? */
function filiacao(pai: Pessoa, filho: Pessoa): Elo {
  const k = filho.mae === pai.id ? 'mae' : 'pai', papel = k === 'mae' ? 'mãe' : 'pai', provas: string[] = [], contra: string[] = [], estados: EstadoProva[] = [];
  for (const f of filho.fontes) {
    const citado = f.ficha[k]; if (!citado) continue;
    const s = compararNomes(citado, nomeDe(pai)), t = compararNomes(nomeDe(pai), citado), v = Math.max(s.valor, t.valor);
    if (v >= .75) { provas.push(`${citar(f)}. Cita como ${papel} "${citado}" (${s.valor >= t.valor ? s.motivo : t.motivo}).`); estados.push(forca(f)); }
    else if (v < .45) contra.push(`${citar(f)}. Cita outro nome como ${papel}: "${citado}".`);
  }
  // Certidão anotada sem dizer quem são os pais é pista, não prova.
  if (!provas.length) for (const f of filho.fontes) if (!f.ficha[k] && ['nascimento', 'casamento', 'obito'].includes(f.tipo)) { provas.push(`${citar(f)}. Não está anotado quem o documento cita como ${papel}.`); estados.push('indicio'); }
  const estado = contra.length ? 'conflito' : estados.length ? ORDEM[Math.max(...estados.map(e => ORDEM.indexOf(e)))] : 'falta', nome = nomeDe(filho);
  const feito = estado === 'conferido' ? undefined : estado === 'transcrito' ? { texto: `Compare a transcrição com o original e marque como conferida.`, busca: busca(filho, 'civil') }
    : { texto: `Procure o batismo, nascimento ou casamento de ${nome}: é onde ${k === 'mae' ? 'a mãe' : 'o pai'} costuma ser citado.`, busca: busca(filho, 'civil', { [k]: pai.nome, lugar: filho.local.split(',')[0] }) };
  return { titulo: `${nome} é ${filho.sexo === 'F' ? 'filha' : 'filho'} de ${nomeDe(pai)}`, estado, provas, contra, proximo: feito };
}

/** Dois documentos bastam um ao outro se combinam em três pontos, ou em nome e parente sem nada contra. */
const basta = (v: Vinculo) => v.nivel === 'forte' || (v.nivel === 'possivel' && !v.contra.length && v.favor.some(x => /^(Pai|Mãe|Cônjuge):/.test(x)));
/** Os documentos de uma pessoa falam da mesma pessoa? Cada um precisa se apoiar em outro já aceito. */
function identidade(p: Pessoa): Elo | null {
  const docs = p.fontes.filter(f => f.ficha.nome).sort((a, b) => (anoDe(a.data) ?? 9999) - (anoDe(b.data) ?? 9999)).slice(0, 30); if (docs.length < 2) return null;
  const provas: string[] = [], contra: string[] = [], estados: EstadoProva[] = [];
  docs.slice(1).forEach((b, i) => {
    const pares = docs.slice(0, i + 1).map(a => ({ a, v: comparar({ ...fichaVazia(), ...a.ficha }, { ...fichaVazia(), ...b.ficha }) })).sort((x, y) => +basta(y.v) - +basta(x.v) || y.v.comparados - x.v.comparados || y.v.pontos - x.v.pontos), { a, v } = pares[0];
    provas.push(`${rotulo(a)} e ${rotulo(b)}: ${v.favor.join('; ') || 'nada em comum'}.`);
    // Pais, cônjuge ou idade que não batem em qualquer par ficam à vista, mesmo quando outro par sustenta o elo.
    for (const x of pares) { const c = x.v.contra.filter(t => x.v.nivel === 'incompativel' || /^(Pai|Mãe|Cônjuge|Nascimento):/.test(t)); if (c.length) contra.push(`${rotulo(x.a)} e ${rotulo(b)}: ${c.join('; ')}.`); }
    estados.push(pares.some(x => x.v.nivel === 'incompativel') ? 'conflito' : basta(v) ? pior([forca(a), forca(b)]) : 'indicio');
  });
  const estado = pior(estados);
  return { titulo: `Os ${docs.length} documentos tratam da mesma pessoa: ${nomeDe(p)}`, estado, provas, contra,
    proximo: estado === 'indicio' ? { texto: 'Falta um dado em comum entre os documentos. Procure um que cite os pais, a idade ou a cidade de origem, como casamento, óbito ou naturalização.', busca: busca(p, 'civil') } : undefined };
}

/** Do nascimento no exterior à vida no Brasil: os três documentos que sustentam a travessia. */
function travessia(p: Pessoa, filho?: Pessoa): Elo[] {
  const tem = (t: Fonte['tipo']) => p.fontes.filter(f => f.tipo === t), n = anoDe(p.nascimento), noBrasil = anoDe(p.casamento) ?? (filho && anoDe(filho.nascimento)), lugar = p.local.split(',')[0], janela = n && noBrasil ? ` entre ${n} e ${noBrasil}` : noBrasil ? ` até ${noBrasil}` : '';
  const passos: [string, Fonte[], string, Busca][] = [
    ['Nascimento no lugar de origem', tem('nascimento'), lugar ? `Procure o nascimento ou batismo em ${lugar}.` : 'Descubra a cidade de origem: ela costuma aparecer no casamento, no óbito, na naturalização ou no registro de estrangeiros.', busca(p, 'civil', { lugar })],
    ['Chegada ao Brasil', [...tem('imigracao'), ...tem('naturalizacao')], `Procure a lista de passageiros, a hospedaria ou o registro de estrangeiros${janela}.`, busca(p, 'imigracao', { pais: 'BR' })],
    ['Vida no Brasil', [...tem('casamento'), ...tem('obito')], `Procure o casamento ou o óbito no Brasil${janela && filho ? `, perto de ${filho.local || 'onde nasceram os filhos'}` : ''}.`, busca(p, 'civil', { pais: 'BR', lugar: filho?.local.split(',')[0] ?? '' })]
  ];
  return passos.map(([titulo, l, texto, b]) => { const estado = l.length ? ORDEM[Math.max(...l.map(f => ORDEM.indexOf(forca(f))))] : 'falta'; return { titulo: `${titulo}: ${nomeDe(p)}`, estado, provas: l.map(f => `${citar(f)}.`), contra: [], proximo: l.length ? undefined : { texto, busca: b } }; });
}

/** `linha` vai do antepassado (primeiro) ao descendente (último), como em linhaDireta. */
export function provar(linha: Pessoa[]): Cadeia {
  const quemVeio = linha.find(estrangeiro) ?? linha[0];
  const elos = linha.flatMap((p, i) => [...(p === quemVeio ? travessia(p, linha[i + 1]) : []), identidade(p), linha[i + 1] ? filiacao(p, linha[i + 1]) : null]).filter((e): e is Elo => !!e);
  return { estado: pior(elos.map(e => e.estado)), elos };
}
