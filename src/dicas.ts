import { ancestrais, descendentes, type Documento, linhaDireta, nomeDe, PARENTES, type Pessoa, podeEstarViva, semNome } from './familia';
import { analisar, type PaisCidadania, REGRAS } from './nacionalidade';
import { compararNomes, palavras, semAcento, separar } from './nomes';
import { irmaosDe, linhagem, partesDoSobrenome } from './sobrenomes';
import { type Pais, PAISES, type Registro } from './tipos';
import { anoDe } from './vinculo';

export type Acao = 'pai' | 'mae' | 'ficha' | 'procurar';
export type Dica = { texto: string; acao?: Acao; alerta?: boolean };
/** Como as pessoas e os documentos escrevem o país ou a nacionalidade, sem acento. */
const FALADO: Partial<Record<Pais, string[]>> = {
  BR: ['brasileiro', 'brasileira', 'brazil'], PT: ['portugues', 'portuguesa'], IT: ['italiano', 'italiana', 'italia'], ES: ['espanhol', 'espanhola', 'espana'], DE: ['alemao', 'alema', 'deutschland', 'prussia'], FR: ['frances', 'francesa', 'france'],
  PL: ['polones', 'polonesa', 'polaco', 'polaca', 'polska'], AT: ['austriaco', 'austriaca', 'osterreich'], JP: ['japones', 'japonesa'], UA: ['ucraniano', 'ucraniana'], RU: ['russo', 'russa'], NL: ['holandes', 'holandesa', 'paises baixos'], CH: ['suico', 'suica']
};
/** País de origem declarado na ficha: a nacionalidade ou o fim do lugar de nascimento. Sobrenome e nome de cidade não contam. */
export function paisDe(p: Pessoa): Pais | undefined {
  const achar = (t: string) => { const s = semAcento(t).trim(); return s ? (Object.keys(PAISES) as Pais[]).find(k => s === semAcento(PAISES[k]) || FALADO[k]?.includes(s)) : undefined; };
  const partes = p.local.split(/[,()/-]/).filter(x => x.trim());
  const fim = (partes.at(-1) ?? '').trim();
  return achar(p.nacionalidade) ?? (ESTADOS.has(semAcento(fim)) ? 'BR' : achar(fim));
}
// Estado brasileiro no fim do lugar já diz o país. ES é Espírito Santo, não Espanha.
const ESTADOS = new Set('ac al ap am ba ce df es go ma mt ms mg pa pb pr pe pi rj rn rs ro rr sc sp se to|acre|alagoas|amapa|amazonas|bahia|ceara|distrito federal|espirito santo|goias|maranhao|mato grosso|mato grosso do sul|minas gerais|para|paraiba|parana|pernambuco|piaui|rio de janeiro|rio grande do norte|rio grande do sul|rondonia|roraima|santa catarina|sao paulo|sergipe|tocantins'.split('|').flatMap((x, i) => i ? [x] : x.split(' ')));

/** O que falta e o que não bate na ficha, do mais útil ao menos. Só regras simples sobre o que a pessoa escreveu. */
export function dicasDe(p: Pessoa, l: Pessoa[]): Dica[] {
  const mapa = new Map(l.map(x => [x.id, x])), quem = (id: string) => { const x = mapa.get(id); return semNome(x) ? undefined : x; }, pai = quem(p.pai), mae = quem(p.mae), n = anoDe(p.nascimento), o = anoDe(p.obito), nome = p.nome.split(' ')[0] || nomeDe(p), viva = podeEstarViva(p, l), pais = paisDe(p), d: Dica[] = [];
  if (n && o && o < n) d.push({ texto: `O falecimento (${o}) está antes do nascimento (${n}). Confira as datas.`, acao: 'ficha', alerta: true });
  for (const [g, quem] of [[pai, 'pai'], [mae, 'mãe']] as const) { const a = g && anoDe(g.nascimento); if (a && n && (n - a < 13 || n - a > (quem === 'pai' ? 80 : 55))) d.push({ texto: `${n <= a ? `Pelas datas, ${nomeDe(g!)} nasceu depois de ${nome}` : `${nomeDe(g!)} teria ${n - a} anos quando ${nome} nasceu`}. Pode ser erro de data ou outra pessoa de mesmo nome.`, acao: 'ficha', alerta: true }); }
  if (!pai && !mae) d.push({ texto: viva ? `A certidão de nascimento de ${nome} traz os nomes dos pais e também dos quatro avós. É o melhor começo.` : `A certidão de óbito ou de casamento de ${nome} costuma trazer os nomes dos pais.`, acao: 'pai' });
  else if (!pai) d.push({ texto: `Falta o pai de ${nome}. O nome dele costuma estar na certidão de nascimento ou de casamento.`, acao: 'pai' });
  else if (!mae) d.push({ texto: `Falta a mãe de ${nome}. Use o nome de solteira: é com ele que os registros antigos aparecem.`, acao: 'mae' });
  if (!n) d.push({ texto: `Quando ${nome} nasceu? Um ano aproximado já ajuda a separar pessoas de mesmo nome.`, acao: 'ficha' });
  if (!p.local) d.push({ texto: `Em que cidade ${nome} nasceu? É o que diz em qual cartório ou paróquia procurar.`, acao: 'ficha' });
  else if (!pais && !viva) d.push({ texto: `Escreva também o país, como em "${p.local.split(',')[0]}, Itália". Assim o site percebe se há caminho para cidadania.`, acao: 'ficha' });
  const marido = p.sexo === 'F' ? p.conjuges.map(c => mapa.get(c)).find(c => c?.sobrenome && palavras(c.sobrenome).at(-1) === palavras(p.sobrenome).at(-1)) : undefined;
  if (marido && (!pai || palavras(pai.sobrenome).at(-1) !== palavras(p.sobrenome).at(-1))) d.push({ texto: `${nome} está com o mesmo sobrenome de ${nomeDe(marido)}. Se for o nome de casada, anote o de solteira.`, acao: 'ficha' });
  if (!viva && pais === 'BR' && n && n < 1889) d.push({ texto: `Antes de 1889 não havia registro civil obrigatório no Brasil. Procure o batismo de ${nome} nos livros da igreja.`, acao: 'procurar' });
  else if (!viva && pais && pais !== 'BR') d.push({ texto: `Procure a chegada de ${nome} nas listas de passageiros e o registro de nascimento em ${PAISES[pais]}, com a grafia original do nome.`, acao: 'procurar' });
  if (!viva && !p.fontes.some(f => f.natureza === 'documental')) d.push({ texto: `Nenhum documento de ${nome} foi conferido ainda. Procure registros e anexe o que achar.`, acao: 'procurar' });
  return d;
}

export type Caminho = { pais: Pais; origem: Pessoa; linha: Pessoa[]; temRegra: boolean; via: string; obstaculo?: string };
/** Antepassados nascidos ou nacionais de outro país. Indica o que examinar; não diz que há direito. Um por país: o mais próximo de quem pede. */
export function caminhos(eu: Pessoa, l: Pessoa[]): Caminho[] {
  const mapa = new Map(l.map(p => [p.id, p])), vistos = new Set<Pais>(), r: Caminho[] = [];
  for (const [id, n] of [...ancestrais(eu.id, mapa)].sort((a, b) => a[1] - b[1])) {
    const origem = mapa.get(id)!, pais = paisDe(origem); if (!n || !pais || pais === 'BR' || vistos.has(pais)) continue;
    const linha = linhaDireta(id, eu.id, mapa); if (!linha) continue; vistos.add(pais);
    const temRegra = Object.hasOwn(REGRAS, pais), a = temRegra ? analisar(pais as PaisCidadania, linha) : undefined;
    r.push({ pais, origem, linha, temRegra, via: a?.via ?? '', obstaculo: a?.pontos.find(p => p.tipo === 'contra')?.texto });
  }
  return r;
}

/** Com id, é alguém que já está na árvore: basta ligar. */
export type Sugestao = { nome: string; sobrenome: string; motivo: string; id?: string };
export type Possivel = { alvo: Pessoa; laco: 'pai' | 'mae' | 'conjuge'; s: Sugestao };
/** Parentes que podem preencher os quadros vazios em volta destas pessoas. Primeiro o que a árvore, um documento ou um registro cita; depois os palpites; por fim, quem só tem sobrenome provável. */
export function possiveisParentes(alvos: Pessoa[], l: Pessoa[], documentos: Documento[], registros: (p: Pessoa) => Registro[], porQuadro = 3): Possivel[] {
  const mapa = new Map(l.map(p => [p.id, p])), r: Possivel[] = [], ordem = (s: Sugestao) => !s.nome ? 2 : s.motivo.startsWith('Palpite') ? 1 : 0, vazio = (id: string) => semNome(mapa.get(id));
  for (const alvo of alvos) for (const laco of ['pai', 'mae', 'conjuge'] as const) {
    if (semNome(alvo) || (laco === 'conjuge' ? alvo.conjuges.some(c => !vazio(c)) : !vazio(alvo[laco]))) continue;
    const s = laco === 'conjuge' ? [] : sugerirGenitor(alvo, laco, documentos, l);
    for (const x of registros(alvo)) { const n = x.pessoa?.[laco]?.trim(); if (n && palavras(n).length && !s.some(y => semAcento(`${y.nome} ${y.sobrenome}`.trim()) === semAcento(n))) s.push({ ...separar(n), motivo: `Citado em: ${x.titulo}, ${x.instituicao}. Pode ser homônimo: confira` }); }
    const comNome = s.filter(x => x.nome).sort((a, b) => ordem(a) - ordem(b)); r.push(...(comNome.length ? comNome : s).slice(0, porQuadro).map(s => ({ alvo, laco, s })));
  }
  return r.sort((a, b) => ordem(a.s) - ordem(b.s));
}

/** Quem pode ser o pai ou a mãe, pelo que já está neste navegador. Vem primeiro o que um documento diz; o sobrenome é só costume. */
export function sugerirGenitor(p: Pessoa, k: 'pai' | 'mae', documentos: Documento[], l: Pessoa[] = [p]): Sugestao[] {
  const r: Sugestao[] = [], por = (nome: string, motivo: string) => { const n = nome.trim(); if (palavras(n).length && !r.some(x => semAcento(`${x.nome} ${x.sobrenome}`.trim()) === semAcento(n))) r.push({ ...separar(n), motivo }); };
  const mapa = new Map(l.map(x => [x.id, x])), outro = mapa.get(p[k === 'pai' ? 'mae' : 'pai']), abaixo = descendentes(p.id, l), sexo = k === 'pai' ? 'M' : 'F';
  for (const [id, motivo] of [...irmaosDe(p, l).map(i => [i[k], `Já está na árvore como ${k === 'pai' ? 'pai' : 'mãe'} de ${nomeDe(i)}`]), ...(outro?.conjuges ?? []).map(c => [c, `Já está na árvore, casad${k === 'pai' ? 'o' : 'a'} com ${nomeDe(outro!)}`])]) { const x = mapa.get(id); if (x && !semNome(x) && !abaixo.has(id) && (!x.sexo || x.sexo === sexo) && !r.some(y => y.id === id)) r.push({ id, nome: x.nome, sobrenome: x.sobrenome, motivo }); }
  for (const f of p.fontes) { const n = f.ficha[k]; if (n) por(n, `Citado em: ${f.texto || 'documento da ficha'}`); }
  for (const d of documentos) for (const c of d.t.pessoas) {
    const papel = PARENTES[c.papel]?.[k === 'pai' ? 0 : 1]; if (!papel || compararNomes(nomeDe(p), c.nome).valor < .85) continue;
    const g = d.t.pessoas.find(x => x.papel === papel); if (g) por(g.nome, `Lido em: ${d.t.tipo || 'documento'}`);
  }
  const { final } = partesDoSobrenome(p.sobrenome), { paterno, materno } = linhagem(p, l), outros = materno.filter(m => !m.de.includes(p));
  if (k === 'pai' && /^(filho|j)/i.test(final)) r.push({ nome: p.nome, sobrenome: paterno.join(' '), motivo: `Quem termina em ${final} costuma ter o nome do pai` });
  else if (k === 'pai' && paterno.length) r.push({ nome: '', sobrenome: paterno.join(' '), motivo: 'O último sobrenome costuma vir do pai' });
  else if (k === 'mae' && materno.length) r.push({ nome: '', sobrenome: materno.map(m => m.sobrenome).join(' '), motivo: outros.length ? `${outros.map(m => `${m.sobrenome} vem de ${m.de.map(x => x.nome.split(' ')[0]).join(' e ')}`).join('; ')}, da mesma mãe. A ordem pode ser outra` : 'O primeiro sobrenome costuma vir da mãe' });
  // Neto com o nome do avô: é palpite, e o motivo diz isso. Sem o sexo na ficha, vale o fim do nome.
  const costume = r.at(-1)?.id ? '' : r.at(-1)?.sobrenome ?? '', jaTem = new Set([p, ...l.filter(x => !abaixo.has(x.id))].map(x => palavras(x.nome)[0]));
  for (const c of l) {
    const n = palavras(c.nome)[0], fim = partesDoSobrenome(c.sobrenome).final; if (!n || (c.pai !== p.id && c.mae !== p.id) || jaTem.has(n) || /^(filho|j)/i.test(fim) || (c.sexo || (/o$/.test(n) ? 'M' : /a$/.test(n) ? 'F' : '')) !== sexo) continue;
    if (/^neto$/i.test(fim)) r.unshift({ nome: c.nome, sobrenome: costume, motivo: `${c.nome} termina em Neto: costuma ser o nome de um dos avôs` });
    else if (r.length < 6) r.push({ nome: c.nome.split(' ')[0], sobrenome: costume, motivo: `Palpite: era costume dar ao neto o nome ${k === 'pai' ? 'do avô' : 'da avó'}, e há ${nomeDe(c)}. Confirme com a família` });
  }
  return r;
}
