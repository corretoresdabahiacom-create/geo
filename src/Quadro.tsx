import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ACERVOS } from './acervos';
import type { Guardar, Procurar } from './App';
import { Analise } from './Analise';
import { fluxo } from './api';
import { cacheGet, cacheSet } from './cache';
import { type Acao, caminhos, type Dica, dicasDe, type Possivel, possiveisParentes, type Sugestao, sugerirGenitor } from './dicas';
import { acrescentar, ancestrais, type Documento, fichaDe, type Laco, juntar, ligar, lugaresPara, nomeDe, parentesco, type Pessoa, pessoaVazia, podeEstarViva, semNome } from './familia';
import { type Fotos, gravarFotos, lerFotos, reduzirFoto } from './fotos';
import { Icone } from './Icone';
import { Janela } from './Janela';
import { palavras, semAcento, separar } from './nomes';
import { analisarSobrenomes, irmaosDe, linhagem, partesDoSobrenome, sobrenomesDe } from './sobrenomes';
import { type Consulta, PAISES, type Pais, type Registro } from './tipos';
import { anoDe, comparar, NIVEIS as GRAUS } from './vinculo';

type Props = { documentos: Documento[]; lerDocumento: () => void; pessoas: Pessoa[]; guardar: Guardar; procurar: Procurar; eu?: Pessoa; souEu: (id: string) => void; foco: Pessoa; focar: (id: string) => void; ficha: (p: Pessoa) => void; apagar: (p: Pessoa) => void; cidadania: (pais: Pais, eu: string, origem: string) => void };
type Novo = { alvo: Pessoa; laco: Laco; s?: Sugestao };
const NIVEIS = 4, TAMANHOS = [.5, .65, .8, 1, 1.2];
const LACO: Record<Laco, string> = { pai: 'Pai', mae: 'Mãe', conjuge: 'Cônjuge', filho: 'Filho ou filha', irmao: 'Irmão ou irmã' };
const primeiro = (p: Pessoa) => p.nome.split(' ')[0] || nomeDe(p);
const iniciais = (p: Pessoa) => [p.nome, p.sobrenome].map(x => (palavras(x)[0] ?? x.trim())[0] ?? '').join('').toUpperCase() || '?';
const datas = (p: Pessoa, l: Pessoa[]) => { const n = anoDe(p.nascimento), o = anoDe(p.obito), g = (r: string) => r + (p.sexo === 'M' ? 'o' : p.sexo === 'F' ? 'a' : 'o(a)'); return o ? `${n ?? '?'}–${o}` : podeEstarViva(p, l) ? n ? `${n}` : g('viv') : n ? `${n}–?` : g('falecid'); };
export const consultaDe = (p: Pessoa, mapa: Map<string, Pessoa>) => { const n = anoDe(p.nascimento); return { nome: p.nome, sobrenome: p.sobrenome, lugar: p.local.split(',')[0], de: n ? String(n - 3) : '', ate: n ? String(n + 3) : '', pai: mapa.get(p.pai)?.nome ?? '', mae: mapa.get(p.mae)?.nome ?? '' }; };

/** O FamilySearch não libera a consulta por aqui sem contrato: o link abre lá com os campos já preenchidos. */
const NoFamilySearch = ({ p, mapa }: { p: Pessoa; mapa: Map<string, Pessoa> }) => <p><a href={(ACERVOS[0].url as (c: Consulta) => string)({ ...consultaDe(p, mapa), conjuge: mapa.get(p.conjuges[0])?.nome ?? '' } as Consulta)} target="_blank" rel="noreferrer">Procurar {nomeDe(p)} no FamilySearch</a><small className="nota"> É grátis, com cadastro, e os registros de lá costumam citar pais e cônjuge.</small></p>;

/** Enquanto a pessoa preenche, mostra registros que podem ser de quem está sendo cadastrado. Só de falecidos. */
function Semelhantes({ p, usar }: { p: Pessoa; usar: (r: Registro) => void }) {
  const [l, setL] = useState<Registro[]>([]), [estado, setEstado] = useState(''), completo = p.nome.trim().length > 1 && p.sobrenome.trim().length > 1, viva = podeEstarViva(p, []);
  useEffect(() => {
    setL([]); setEstado(''); if (!completo || viva) return; let vivo = true; const mapa = new Map<string, Pessoa>(), minha = fichaDe(p, mapa);
    const t = setTimeout(() => { setEstado('Procurando nas fontes públicas…');
      fluxo(`buscar?${new URLSearchParams(Object.entries(consultaDe(p, mapa)).filter(([, v]) => v))}`, e => { const bons = (e.registros ?? []).filter(x => x.pessoa && ['forte', 'possivel'].includes(comparar(minha, x.pessoa).nivel)); if (vivo && bons.length) setL(a => [...a, ...bons].slice(0, 5)); })
        .then(() => vivo && setEstado('ok'), () => vivo && setEstado('As fontes públicas não responderam agora.')); }, 1200);
    return () => { vivo = false; clearTimeout(t); };
  }, [p.nome, p.sobrenome, p.nascimento, viva]);
  if (!completo || p.viva === 'sim') return null;
  return (<div className="sugestoes">{l.length > 0 && <><p role="status"><b>Encontramos possíveis parentes.</b> Se for a mesma pessoa, toque para completar a ficha:</p>{l.map(x => <button type="button" key={x.url} onClick={() => usar(x)}><b>{x.pessoa!.nome}</b><small>{[x.pessoa!.nascimento, x.pessoa!.local, x.pessoa!.pai && `pai: ${x.pessoa!.pai}`, x.pessoa!.mae && `mãe: ${x.pessoa!.mae}`, x.pessoa!.conjuge && `cônjuge: ${x.pessoa!.conjuge}`, x.instituicao].filter(Boolean).join(' · ')}. Pode ser homônimo: confira</small></button>)}</>}
    <p className="nota" role="status">{viva ? 'Esta pessoa já faleceu? Escolha "não" em Está viva? e o site procura registros dela enquanto você preenche.' : estado === 'ok' ? l.length ? '' : 'As fontes públicas gratuitas não trouxeram registro com este nome.' : estado}</p>{!viva && <NoFamilySearch p={p} mapa={new Map()} />}</div>);
}

/** Nomes prováveis para tocar e usar. De quem já faleceu, pergunta também às fontes públicas; de quem vive, não: esse dado não é público. */
function Sugestoes({ alvo, laco, pessoas, documentos, usar, lerDocumento }: { alvo: Pessoa; laco: 'pai' | 'mae'; pessoas: Pessoa[]; documentos: Documento[]; usar: (s: Sugestao) => void; lerDocumento: () => void }) {
  const mapa = new Map(pessoas.map(p => [p.id, p])), viva = podeEstarViva(alvo, pessoas), outro = mapa.get(alvo[laco === 'pai' ? 'mae' : 'pai']);
  // O mesmo nome pode aparecer no registro da pessoa, no do cônjuge de quem se procura e no dos irmãos.
  const buscas = ([[alvo, laco], [outro, 'conjuge'], ...irmaosDe(alvo, pessoas).map(i => [i, laco])] as [Pessoa | undefined, 'pai' | 'mae' | 'conjuge'][]).filter((x): x is [Pessoa, 'pai' | 'mae' | 'conjuge'] => !!x[0]?.sobrenome && !podeEstarViva(x[0], pessoas)).slice(0, 3);
  const [fora, setFora] = useState<Sugestao[]>([]), [estado, setEstado] = useState(buscas.length ? 'Procurando nas fontes públicas…' : '');
  useEffect(() => {
    if (!buscas.length) return; let vivo = true, falhas = 0;
    (async () => {
      for (const [p, campo] of buscas) { if (!vivo) return; const minha = fichaDe(p, mapa);
        await fluxo(`buscar?${new URLSearchParams(Object.entries(consultaDe(p, mapa)).filter(([, v]) => v))}`, e => { for (const x of e.registros ?? []) { const n = x.pessoa?.[campo]; if (!vivo || !n || !['forte', 'possivel'].includes(comparar(minha, x.pessoa!).nivel)) continue; setFora(l => l.some(y => semAcento(`${y.nome} ${y.sobrenome}`) === semAcento(n)) || l.length > 5 ? l : [...l, { ...separar(n), motivo: `Registro de ${nomeDe(p)}: ${x.titulo}, ${x.instituicao}. Pode ser homônimo: confira` }]); } }).catch(() => { falhas++; }); }
      if (vivo) setEstado(falhas === buscas.length ? 'As fontes públicas não responderam agora.' : 'ok');
    })();
    return () => { vivo = false; };
  }, []);
  const l = [...sugerirGenitor(alvo, laco, documentos, pessoas), ...fora];
  return (<div className="sugestoes">{l.length > 0 && <><p role="status"><b>Encontramos possíveis parentes.</b> Toque para usar:</p>{l.map((s, i) => <button type="button" key={i} onClick={() => usar(s)}><b>{`${s.nome || '…'} ${s.sobrenome}`.trim()}</b><small>{s.motivo}</small></button>)}</>}
    <p className="nota" role="status">{estado === 'ok' ? fora.length ? '' : 'As fontes públicas não trouxeram este nome.' : estado}{viva && `Esta pessoa pode estar viva, e a filiação de pessoas vivas não é pública. Com uma foto da certidão, o site lê os nomes dos pais e dos avós.`}</p>
    {(viva || estado === 'ok' && !fora.length) && <button type="button" className="link" onClick={lerDocumento}>Ler uma certidão</button>}</div>);
}

/** Poucas perguntas por vez: o resto fica na ficha completa. */
export function Rapida({ titulo, sugestao, botao, dica, enviar, apoio }: { apoio?: (usar: (s: Sugestao) => void) => React.ReactNode; titulo?: string; sugestao: Partial<Pessoa>; botao: string; dica?: string; enviar: (p: Pessoa) => void }) {
  const [p, setP] = useState<Pessoa>({ ...pessoaVazia(), ...sugestao }), [cidade, setCidade] = useState(''), [pais, setPais] = useState('');
  const m = (x: Partial<Pessoa>) => setP({ ...p, ...x });
  return (<form className="rapida" onSubmit={(e: FormEvent) => { e.preventDefault(); enviar({ ...p, nome: p.nome.trim(), sobrenome: p.sobrenome.trim(), local: [cidade.trim(), pais].filter(Boolean).join(', ') }); }}>
    {titulo && <h3>{titulo}</h3>}{dica && <p className="nota">{dica}</p>}{apoio?.(s => m({ sobrenome: s.sobrenome, ...(s.nome && { nome: s.nome }) }))}
    <label>Nome<input value={p.nome} onChange={e => m({ nome: e.target.value })} required autoComplete="off" autoFocus={!titulo} /></label>
    <label>Sobrenome{p.sexo === 'F' && ' de solteira'}<input value={p.sobrenome} placeholder="todos os sobrenomes, na ordem" onChange={e => m({ sobrenome: e.target.value })} autoComplete="off" /></label>
    {!sugestao.sexo && <label>Sexo<select value={p.sexo} onChange={e => m({ sexo: e.target.value as Pessoa['sexo'] })}><option value="">não informar</option><option value="F">feminino</option><option value="M">masculino</option></select></label>}
    <label>Nascimento<input value={p.nascimento} placeholder="ano ou dia/mês/ano" onChange={e => m({ nascimento: e.target.value })} autoComplete="off" /></label>
    <label>Cidade onde nasceu<input value={cidade} onChange={e => setCidade(e.target.value)} autoComplete="off" /></label>
    <label>País onde nasceu<select value={pais} onChange={e => setPais(e.target.value)}><option value="">não sei</option>{Object.values(PAISES).map(x => <option key={x}>{x}</option>)}</select></label>
    {!sugestao.viva && <label>Está viva?<select value={p.viva} onChange={e => m({ viva: e.target.value as Pessoa['viva'] })}><option value="">não sei</option><option value="sim">sim</option><option value="nao">não</option></select></label>}
    <Semelhantes p={p} usar={r => { const x = juntar(p, r); setP(x); const l = x.local.split(','); if (!cidade && !pais && x.local) { setCidade(l[0].trim()); setPais(Object.values(PAISES).find(y => y === l.at(-1)?.trim()) ?? ''); } }} />
    <button>{botao}</button></form>);
}

/** Registros achados para cada falecido. A chave muda quando a ficha muda, e aí a busca se repete. */
type Achados = Record<string, { chave: string; registros: Registro[]; fora: string[] }>;
const chaveDe = (p: Pessoa) => [p.nome, p.sobrenome, p.nascimento, p.local, p.pai, p.mae].join('|');
/** Procura sozinho nas fontes públicas, um falecido por vez e com pausa. Pessoa que pode estar viva nunca é pesquisada. */
function useAchados(pessoas: Pessoa[]) {
  const [achados, setAchados] = useState<Achados | null>(null), [agora, setAgora] = useState(''), feitas = useRef(0), assunto = pessoas.map(p => `${chaveDe(p)}|${podeEstarViva(p, pessoas)}`).join();
  useEffect(() => { cacheGet<Achados>('achados').then(x => setAchados(x ?? {}), () => setAchados({})); }, []);
  useEffect(() => {
    // shortcut: 12 pessoas por visita, aumentar se as fontes derem conta e a árvore for grande.
    if (!achados || feitas.current >= 12) return; const p = [...pessoas].reverse().find(x => x.nome && x.sobrenome && !podeEstarViva(x, pessoas) && achados[x.id]?.chave !== chaveDe(x)); if (!p) return;
    let vivo = true; const mapa = new Map(pessoas.map(x => [x.id, x])), minha = fichaDe(p, mapa), l: Registro[] = [];
    const t = setTimeout(() => { feitas.current++; setAgora(nomeDe(p));
      fluxo(`buscar?${new URLSearchParams(Object.entries(consultaDe(p, mapa)).filter(([, v]) => v))}`, e => { l.push(...(e.registros ?? []).filter(x => x.pessoa)); }).catch(() => null).then(x => {
        if (!vivo) return; setAgora(''); if (x === null) { feitas.current = 99; return; } // sem conexão ou limite: tenta na próxima visita
        const bons = l.map(x => ({ x, v: comparar(minha, x.pessoa!) })).filter(y => y.v.nivel === 'forte' || y.v.nivel === 'possivel').sort((a, b) => b.v.pontos - a.v.pontos).slice(0, 5).map(y => y.x), novo = { ...achados, [p.id]: { chave: chaveDe(p), registros: bons, fora: achados[p.id]?.fora ?? [] } };
        setAchados(novo); cacheSet('achados', novo).catch(() => {}); }); }, feitas.current ? 3000 : 600);
    return () => { vivo = false; clearTimeout(t); setAgora(''); };
  }, [achados, assunto]);
  const de = (p: Pessoa) => (achados?.[p.id]?.registros ?? []).filter(x => !achados![p.id].fora.includes(x.url) && !p.fontes.some(f => f.url === x.url));
  const recusar = (p: Pessoa, url: string) => { const a = achados?.[p.id]; if (!a) return; const novo = { ...achados, [p.id]: { ...a, fora: [...a.fora, url] } }; setAchados(novo); cacheSet('achados', novo).catch(() => {}); };
  const nada = (p: Pessoa) => achados?.[p.id]?.chave === chaveDe(p) && !achados[p.id].registros.length;
  return { de, nada, recusar, agora };
}

export const PERGUNTA_NOMES = 'De onde vem cada sobrenome desta família, e que sobrenomes devem ter os antepassados que faltam? No Brasil, o sobrenome da mãe vem antes e o do pai por último, e irmãos podiam ser registrados cada um com uma parte diferente do nome da mesma mãe. No resumo, diga o nome provável de quem falta e por quê. Só sugira busca por pessoa falecida, com nome e sobrenome';
/** O que se manda às IAs sobre a família. De quem pode estar vivo vão só o parentesco e os sobrenomes, sem nome, data nem lugar. */
export function materialDeNomes(base: Pessoa, pessoas: Pessoa[]) {
  const mapa = new Map(pessoas.map(p => [p.id, p])), linha = [...ancestrais(base.id, mapa).keys()].map(id => mapa.get(id)!), gente = [...new Set([...linha, ...linha.flatMap(p => irmaosDe(p, pessoas))])].filter(p => !semNome(p)).slice(0, 24), n = (id: string) => { const i = gente.findIndex(p => p.id === id); return i < 0 ? '' : `registro ${i + 1}`; };
  const ns = (l: Pessoa[]) => l.map(x => n(x.id)).filter(Boolean).join(' e ');
  return gente.map(p => { const { paterno, materno } = linhagem(p, pessoas); const viva = podeEstarViva(p, pessoas), grau = p.id === base.id ? 'quem pesquisa' : parentesco(p, base, pessoas) ?? 'parente';
    return { titulo: viva ? `Pessoa viva, ${grau}` : `${nomeDe(p)}, ${grau}`, data: viva ? '' : [p.nascimento, p.obito].filter(Boolean).join(' a '), local: viva ? '' : p.local, fonte: 'árvore da pessoa',
      texto: [`Sobrenomes, na ordem: ${sobrenomesDe(p).join(', ') || 'não informados'}`, n(p.pai) && `pai: ${n(p.pai)}`, n(p.mae) && `mãe: ${n(p.mae)}`, irmaosDe(p, pessoas).map(x => n(x.id)).filter(Boolean).length && `irmãos: ${irmaosDe(p, pessoas).map(x => n(x.id)).filter(Boolean).join(', ')}`,
        !semNome(mapa.get(p.mae)) || !materno.length ? '' : `mãe ainda não cadastrada. ${paterno.join(' ')} é do lado do pai. ${materno.map(m => `${m.sobrenome} (${ns(m.de)})`).join(' e ')} ${materno.length > 1 ? 'não são do pai e devem vir da mesma mãe' : 'não é do pai e deve vir da mãe'}, que se chamaria algo como "${materno.map(m => m.sobrenome).join(' ')}"`].filter(Boolean).join('. ') }; });
}

export function Quadro({ documentos, lerDocumento, pessoas, guardar, procurar, eu, souEu, foco, focar, ficha, apagar, cidadania }: Props) {
  const mapa = new Map(pessoas.map(p => [p.id, p])), [novo, setNovo] = useState<Novo | null>(null), [achou, setAchou] = useState<string[]>([]), [aberta, setAberta] = useState(''), [tam, setTam] = useState(2), quadro = useRef<HTMLDivElement>(null), base = eu ?? foco;
  const [fotos, setFotos] = useState<Fotos>({}), [erroFoto, setErroFoto] = useState('');
  useEffect(() => { lerFotos().then(setFotos).catch(() => {}); }, []);
  async function porFoto(id: string, f?: File) {
    setErroFoto('');
    try { const { [id]: _, ...resto } = await lerFotos(), novas = f ? { ...resto, [id]: await reduzirFoto(f) } : resto; await gravarFotos(novas); setFotos(novas); } catch (e) { setErroFoto((e as Error).message || 'Sem espaço para guardar a foto neste navegador.'); }
  }
  const medalha = (x: Pessoa) => <span className="medalha">{fotos[x.id] ? <img src={fotos[x.id]} alt="" /> : iniciais(x)}</span>;
  useLayoutEffect(() => { const q = quadro.current, c = q?.querySelector<HTMLElement>('[data-foco]'); if (q && c) q.scrollLeft += c.getBoundingClientRect().left + c.offsetWidth / 2 - q.getBoundingClientRect().left - q.clientWidth / 2; }, [foco.id, tam, pessoas.length]);
  const graus = ancestrais(base.id, mapa), sabido = (id: string) => !semNome(mapa.get(id)), conta = (n: number) => [...graus].filter(([id, x]) => x === n && sabido(id)).length, p = mapa.get(aberta);
  // O próximo passo é a primeira lacuna da geração mais próxima; na mesma geração, vai do pai para a mãe.
  const falta = [...graus].sort((a, b) => a[1] - b[1]).map(([id]) => mapa.get(id)!).find(x => !semNome(x) && (!sabido(x.pai) || !sabido(x.mae)));
  const rumos = caminhos(base, pessoas), linha = [...graus.keys()].map(id => mapa.get(id)!), nomes = analisarSobrenomes(linha, pessoas), registros = useAchados(pessoas);
  const [auto, setAuto] = useState(false), material = materialDeNomes(base, pessoas), assunto = JSON.stringify(material);
  useEffect(() => { cacheGet<boolean>('iaSozinha').then(x => setAuto(x === true)).catch(() => {}); }, []);

  function executar(a: Acao, x: Pessoa) { setAberta(''); if (a === 'pai' || a === 'mae') setNovo({ alvo: x, laco: a }); else if (a === 'ficha') ficha(x); else procurar(consultaDe(x, mapa)); }
  // Funções, não componentes: assim a animação só toca em quem acabou de entrar.
  const dicas = (l: Dica[], x: Pessoa) => <ul className="dicas">{l.map(d => <li key={d.texto} className={d.alerta ? 'alerta' : ''}><Icone nome="dica" /><span>{d.texto} {d.acao && <button className="link" onClick={() => executar(d.acao!, x)}>{d.acao === 'pai' ? 'Acrescentar o pai' : d.acao === 'mae' ? 'Acrescentar a mãe' : d.acao === 'ficha' ? 'Abrir a ficha' : 'Procurar registros'}</button>}</span></li>)}</ul>;
  const cartao = (x: Pessoa, papel: string) => <button key={x.id} className={`quem ${x.sexo}`} data-foco={x.id === foco.id || undefined} onClick={() => setAberta(x.id)}>{medalha(x)}<b>{nomeDe(x)}</b><small>{papel}</small><small>{datas(x, pessoas)}</small>{dicasDe(x, pessoas).some(d => d.alerta) && <em>conferir</em>}{registros.de(x).length > 0 && <em className="achou">{registros.de(x).length} {registros.de(x).length > 1 ? 'registros' : 'registro'}</em>}</button>;
  function galho(x: Pessoa, nivel: number, caminho: string[]) {
    // O caminho impede laço infinito em árvore importada com erro.
    const lado = (k: 'pai' | 'mae') => { const g = mapa.get(x[k]); return g && !semNome(g) && !caminho.includes(g.id) ? galho(g, nivel + 1, [...caminho, g.id]) : <div className="galho"><button className="quem vago" onClick={() => setNovo({ alvo: x, laco: k })}><span className="medalha"><Icone nome="mais" /></span><b>{k === 'pai' ? 'Pai' : 'Mãe'}</b><small>de {primeiro(x)}</small>{(q => q && <small>talvez {`${q.nome} ${q.sobrenome}`.trim()}</small>)(sugerirGenitor(x, k, documentos, pessoas)[0])}</button></div>; };
    const tem = sabido(x.pai) || sabido(x.mae);
    return (<div className="galho" key={x.id}>{nivel < NIVEIS ? <div className="pais">{lado('pai')}{lado('mae')}</div> : tem && <button className="subir" aria-label={`Ver os antepassados de ${nomeDe(x)}`} onClick={() => focar(x.id)}><Icone nome="subir" /></button>}
      {cartao(x, x.id === base.id && eu ? 'você' : parentesco(x, base, pessoas) ?? '')}</div>);
  }
  const usar = ({ alvo, laco, s }: Possivel) => { setAchou([]); if (s.id) guardar(ligar(pessoas, alvo, laco as 'pai' | 'mae', s.id), `Ligou ${nomeDe(mapa.get(s.id)!)} a ${nomeDe(alvo)}`); else setNovo({ alvo, laco, s }); };
  const opcoes = (l: Possivel[]) => <div className="sugestoes">{l.map(x => <button type="button" key={x.alvo.id + x.laco + x.s.nome + x.s.sobrenome} onClick={() => usar(x)}><b>{x.s.nome ? `${x.s.nome} ${x.s.sobrenome}`.trim() : `Sobrenome provável: ${x.s.sobrenome}`}</b><small>{LACO[x.laco]} de {nomeDe(x.alvo)}. {x.s.motivo}</small></button>)}</div>;
  const possiveis = possiveisParentes(linha, pessoas, documentos, registros.de, 1).slice(0, 6), recentes = achou.map(id => mapa.get(id)).filter(x => !!x), perto = possiveisParentes(recentes, pessoas, documentos, registros.de), comRegistro = recentes.filter(x => registros.de(x).length);
  // Sem data nem resposta, a pessoa conta como viva e não é pesquisada: aqui se pergunta.
  const duvida = recentes.find(x => !x.viva && podeEstarViva(x, pessoas));
  const filhos = pessoas.filter(f => f.pai === foco.id || f.mae === foco.id), conjuges = foco.conjuges.map(c => mapa.get(c)).filter(x => !!x);
  function sugestao({ alvo, laco }: Novo): Partial<Pessoa> {
    const ult = partesDoSobrenome(alvo.sobrenome).partes.at(-1) ?? '', costume = laco === 'pai' || laco === 'mae' ? sugerirGenitor(alvo, laco, [], pessoas).at(-1)?.sobrenome ?? '' : '';
    return laco === 'pai' ? { sexo: 'M', sobrenome: costume } : laco === 'mae' ? { sexo: 'F', sobrenome: costume } : laco === 'irmao' ? { sobrenome: ult } : laco === 'filho' ? { sobrenome: alvo.sexo === 'F' ? '' : ult } : { sexo: alvo.sexo === 'M' ? 'F' : alvo.sexo === 'F' ? 'M' : '' };
  }
  return (<>
    <div className="guia"><div><b>{!falta ? 'Todos os quadros estão preenchidos' : falta.id === eu?.id ? `Próximo passo: ${sabido(falta.pai) ? 'sua mãe' : 'seu pai'}` : `Próximo passo: ${sabido(falta.pai) ? 'a mãe' : 'o pai'} de ${primeiro(falta)}`}</b>
      <p className="marcos">{[['Pais', 2, 1], ['Avós', 4, 2], ['Bisavós', 8, 3], ['Trisavós', 16, 4]].map(([r, t, n]) => <span key={r} className={conta(+n) >= +t ? 'cheio' : ''}>{r} {conta(+n)} de {t}</span>)}</p></div>
      {falta && <button onClick={() => setNovo({ alvo: falta, laco: sabido(falta.pai) ? 'mae' : 'pai' })}>Preencher agora</button>}</div>
    {possiveis.length > 0 && <details className="nomes possiveis" open><summary>Encontramos possíveis parentes</summary><p>São pistas, não prova. Toque numa para conferir e preencher o quadro.</p>{opcoes(possiveis)}</details>}
    <div className="acoes comandos"><button aria-label="Diminuir o quadro" disabled={!tam} onClick={() => setTam(tam - 1)}>−</button><button aria-label="Aumentar o quadro" disabled={tam === TAMANHOS.length - 1} onClick={() => setTam(tam + 1)}>+</button>
      {foco.id !== base.id && <button onClick={() => focar(base.id)}>Voltar para {eu ? 'você' : primeiro(base)}</button>}</div>
    <div className="quadro" ref={quadro} style={{ fontSize: `${TAMANHOS[tam]}rem` }} tabIndex={0} role="group" aria-label="Quadro da família. Role para os lados para ver todos.">
      <div className="tronco">{galho(foco, 0, [foco.id])}
        {conjuges.length > 0 && <div className="ao-lado">{conjuges.map(c => cartao(c, 'cônjuge'))}</div>}
        {filhos.length > 0 && <div className="abaixo">{filhos.map(f => cartao(f, parentesco(f, base, pessoas) ?? 'filho ou filha'))}</div>}</div></div>
    {rumos.map(r => <div key={r.pais} className="rumo"><Icone nome="cidadania" /><div><b>{nomeDe(r.origem)} abre um caminho a examinar: {PAISES[r.pais]}</b>
      <p>{r.temRegra ? `${r.via}.` : `O site ainda não tem as regras de ${PAISES[r.pais]}. Consulte o consulado.`}{r.obstaculo && ` Atenção: ${r.obstaculo}`}</p>
      <p className="nota">É um indício, não um direito garantido.</p>{r.temRegra && <button onClick={() => cidadania(r.pais, base.id, r.origem.id)}>Ver o que falta para {PAISES[r.pais]}</button>}</div></div>)}
    <p className="nota" role="status">{registros.agora && `Procurando registros de ${registros.agora} nas fontes públicas…`}</p>
    {(nomes.length > 0 || material.length > 1) && <details className="nomes" open><summary>O que os sobrenomes contam</summary>
      {nomes.length > 0 && <ul className="evidencias">{nomes.map(x => <li key={x.texto} className={x.tipo === 'ligacao' ? 'favor' : 'contra'}>{x.texto}</li>)}</ul>}
      <p>{linha.some(x => irmaosDe(x, pessoas).length) ? '' : 'Tem tios com outro sobrenome? Toque no seu pai ou na sua mãe e em + Irmão ou irmã: a diferença ajuda a descobrir o nome dos avós. '}As IAs também podem analisar a família inteira. De quem pode estar vivo, elas recebem só o parentesco e os sobrenomes.</p>
      <label className="marcar"><input type="checkbox" checked={auto} onChange={e => { setAuto(e.target.checked); cacheSet('iaSozinha', e.target.checked).catch(() => {}); }} /><span>Pedir às IAs sempre que eu mudar a árvore</span></label>
      <Analise alvo={PERGUNTA_NOMES} itens={material} pronto={material.length > 1} procurar={procurar} sozinha={auto ? assunto : undefined} /></details>}
    {novo && <Janela key={novo.alvo.id + novo.laco} titulo={`${LACO[novo.laco]} de ${nomeDe(novo.alvo)}`} fechar={() => setNovo(null)}>
      <Rapida sugestao={{ ...sugestao(novo), ...(novo.s && { nome: novo.s.nome, sobrenome: novo.s.sobrenome }) }} botao="Acrescentar à árvore" dica={novo.laco === 'pai' || novo.laco === 'mae' ? 'Deixe em branco o que não souber.' : novo.laco === 'irmao' ? 'Escreva os sobrenomes como estão no registro, mesmo que sejam diferentes: é isso que ajuda a descobrir o nome da mãe.' : undefined}
        apoio={novo.laco === 'pai' || novo.laco === 'mae' ? usar => <Sugestoes alvo={novo.alvo} laco={novo.laco as 'pai' | 'mae'} pessoas={pessoas} documentos={documentos} usar={s => { if (!s.id) return usar(s); guardar(ligar(pessoas, novo.alvo, novo.laco as 'pai' | 'mae', s.id), `Ligou ${nomeDe(mapa.get(s.id)!)} a ${nomeDe(novo.alvo)}`); setNovo(null); }} lerDocumento={lerDocumento} /> : undefined}
        enviar={x => { const l = acrescentar(pessoas, mapa.get(novo.alvo.id)!, novo.laco, x), antes = new Set(pessoas.filter(p => !semNome(p)).map(p => p.id)); guardar(l, `Incluiu ${nomeDe(x)}`); setNovo(null); setAchou([...l.filter(p => !semNome(p) && !antes.has(p.id)).map(p => p.id), novo.alvo.id]); }} /></Janela>}
    {!novo && (perto.length > 0 || comRegistro.length > 0 || duvida || recentes.some(x => !podeEstarViva(x, pessoas))) && <Janela key={`achou${achou.join()}`} titulo={perto.length || comRegistro.length ? 'Encontramos possíveis parentes' : 'Procurar parentes'} fechar={() => setAchou([])}>
      {perto.length > 0 && <><p>São pistas, não prova. Toque numa para conferir e preencher o quadro.</p>{opcoes(perto)}</>}
      {comRegistro.map(x => <p key={x.id}><button className="link" onClick={() => { setAchou([]); setAberta(x.id); }}>Ver {registros.de(x).length > 1 ? `${registros.de(x).length} registros que podem` : 'o registro que pode'} ser de {nomeDe(x)}</button></p>)}
      {recentes.filter(x => !podeEstarViva(x, pessoas)).map(x => <NoFamilySearch key={x.id} p={x} mapa={mapa} />)}
      {duvida && <p>{nomeDe(duvida)} já faleceu? As fontes públicas só são pesquisadas para falecidos. <button className="link" onClick={() => guardar(pessoas.map(p => p.id === duvida.id ? { ...p, viva: 'nao' } : p), `Marcou ${nomeDe(duvida)} como falecida`)}>Sim, já faleceu: procurar registros</button> <button className="link" onClick={() => guardar(pessoas.map(p => p.id === duvida.id ? { ...p, viva: 'sim' } : p), `Marcou ${nomeDe(duvida)} como pessoa viva`)}>Está viva</button></p>}
      <p className="nota" role="status">{registros.agora && `Procurando registros de ${registros.agora} nas fontes públicas…`}{recentes.filter(registros.nada).map(x => `As fontes públicas gratuitas não trouxeram registro de ${nomeDe(x)}. Com o ano e a cidade de nascimento, a chance aumenta.`).join(' ')}</p></Janela>}
    {p && <Janela key={p.id} titulo={nomeDe(p)} fechar={() => { setAberta(''); setErroFoto(''); }}><div className="retrato">{medalha(p)}<div><label className="arquivo">{fotos[p.id] ? 'Trocar foto' : 'Pôr foto'}<input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) porFoto(p.id, f); }} /></label>{fotos[p.id] && <button className="link" onClick={() => porFoto(p.id)}>Remover foto</button>}</div></div>{erroFoto && <p role="alert" className="err">{erroFoto}</p>}<p className="nota">{[p.id === base.id ? eu && 'você' : parentesco(p, base, pessoas), datas(p, pessoas), p.local].filter(Boolean).join(' · ')}</p>
      {registros.de(p).length > 0 && <><h4>Registros que podem ser de {primeiro(p)}</h4><ul className="achados">{registros.de(p).map(x => { const v = comparar(fichaDe(p, mapa), x.pessoa!); return <li key={x.url}><span className={`selo ${v.nivel}`}>{GRAUS[v.nivel]}</span> <a href={x.url} target="_blank" rel="noreferrer">{x.titulo}</a><p>{[x.instituicao, x.pessoa!.nascimento, x.pessoa!.pai && `pai: ${x.pessoa!.pai}`, x.pessoa!.mae && `mãe: ${x.pessoa!.mae}`].filter(Boolean).join(' · ')}</p>{v.contra.length > 0 && <p className="nota">{v.contra.join('; ')}</p>}
        <button className="link" onClick={() => guardar(pessoas.map(y => y.id === p.id ? juntar(y, x) : y), `Juntou um registro a ${nomeDe(p)}`)}>É esta pessoa</button><button className="link" onClick={() => registros.recusar(p, x.url)}>Não é</button></li>; })}</ul></>}
      {irmaosDe(p, pessoas).length > 0 && <p>Irmãos: {irmaosDe(p, pessoas).map(nomeDe).join(', ')}</p>}
      {nomes.filter(x => x.pessoas[0] === p.id).map(x => <p key={x.texto} className={x.tipo === 'pergunta' ? 'aviso-linha' : 'nota'}>{x.texto}</p>)}
      {dicas(dicasDe(p, pessoas), p)}
      {!podeEstarViva(p, pessoas) && !!p.sobrenome && <NoFamilySearch p={p} mapa={mapa} />}
      <div className="acoes"><button onClick={() => { setAberta(''); ficha(p); }}>Ficha completa</button><button onClick={() => executar('procurar', p)}>Procurar registros</button></div>
      <p>{(['pai', 'mae', 'irmao', 'conjuge', 'filho'] as const).filter(k => (k !== 'pai' && k !== 'mae') || !sabido(p[k])).map(k => <button key={k} className="link" disabled={k === 'filho' && !p.sexo} title={k === 'filho' && !p.sexo ? 'Informe antes o sexo na ficha' : undefined} onClick={() => { setAberta(''); setNovo({ alvo: p, laco: k }); }}>+ {LACO[k]}</button>)}
        {p.id !== foco.id && <button className="link" onClick={() => { setAberta(''); focar(p.id); }}>Pôr no centro</button>}{p.id !== eu?.id && <button className="link" onClick={() => { setAberta(''); souEu(p.id); }}>Este sou eu</button>}</p>
      {(lugares => lugares.length > 0 && <label>Está no lugar errado? Mude para<select value="" onChange={e => { const x = lugares[+e.target.value]; setAberta(''); guardar(ligar(pessoas, x.alvo, x.laco, p.id, true), `Mudou ${nomeDe(p)} para ${LACO[x.laco].toLowerCase()} de ${nomeDe(x.alvo)}`); }}><option value="" disabled>escolha o lugar certo…</option>{lugares.map((x, i) => <option key={x.alvo.id + x.laco} value={i}>{LACO[x.laco]} de {nomeDe(x.alvo)}</option>)}</select></label>)(lugaresPara(p, pessoas))}
      <div className="acoes"><button className="perigo" onClick={() => { setAberta(''); apagar(p); }}>Excluir da árvore</button></div></Janela>}
  </>);
}

/** Tudo o que o site sugere fazer, das pessoas mais próximas às mais distantes. */
export function Tarefas({ pessoas, eu, procurar, ficha }: { pessoas: Pessoa[]; eu: Pessoa; procurar: Procurar; ficha: (p: Pessoa) => void }) {
  const mapa = new Map(pessoas.map(p => [p.id, p])), l = [...ancestrais(eu.id, mapa)].sort((a, b) => a[1] - b[1]).flatMap(([id]) => { const p = mapa.get(id)!, d = semNome(p) ? [] : dicasDe(p, pessoas); return d.length ? [{ p, d }] : []; });
  if (!l.length) return <p>Nada pendente. As fichas dos seus antepassados estão completas.</p>;
  return <>{l.map(({ p, d }) => <section key={p.id} className="verbete"><h4>{nomeDe(p)} <small className="nota">{parentesco(p, eu, pessoas)}</small></h4><ul className="dicas">{d.map(x => <li key={x.texto} className={x.alerta ? 'alerta' : ''}><Icone nome="dica" /><span>{x.texto}</span></li>)}</ul>
    <div className="acoes"><button onClick={() => ficha(p)}>Abrir a ficha</button><button onClick={() => procurar(consultaDe(p, mapa))}>Procurar registros</button></div></section>)}</>;
}
