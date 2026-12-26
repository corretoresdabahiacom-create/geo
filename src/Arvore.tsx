import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { api } from './api';
import type { Guardar, Procurar } from './App';
import { cacheGet, cacheSet } from './cache';
import { ancestrais, baixar, descendentes, type Documento, DOCUMENTOS, type Fonte, fonteVazia, marcos, type Mudanca, nomeDe, parentesco, type Pessoa, pessoaVazia, podeEstarViva, semVivos } from './familia';
import { Ligacao } from './Ligacao';
import { consultaDe, Quadro, Rapida, Tarefas } from './Quadro';
import type { Pais } from './tipos';
import { deGedcom, deGedcomX, paraGedcom, paraGedcomX } from './gedcom';
import { semAcento } from './nomes';
import { NATUREZAS, type Natureza } from './tipos';
import { MUNDO } from './mundo';
import { anoDe } from './vinculo';

type Props = { pessoas: Pessoa[]; guardar: Guardar; procurar: Procurar; historico: Mudanca[]; documentos: Documento[]; lerDocumento: () => void; cidadania: (pais: Pais, eu: string, origem: string) => void };
const VISTAS = { quadro: 'Quadro da família', tarefas: 'Tarefas e dicas', prova: 'Prova da ligação', ascendente: 'Antepassados', descendente: 'Descendentes', geracoes: 'Por gerações', tempo: 'Linha do tempo', mapa: 'Mapa de migração', cemiterios: 'Sepultamentos', relatorio: 'Relatório' } as const;
type Vista = keyof typeof VISTAS;
const CAMPOS = [['nome', 'Nome'], ['sobrenome', 'Sobrenome'], ['nascimento', 'Nascimento'], ['local', 'Lugar de nascimento'], ['casamento', 'Casamento'], ['obito', 'Falecimento'], ['localObito', 'Lugar do falecimento'], ['sepultamento', 'Cemitério ou lugar de sepultamento'], ['profissao', 'Profissão'], ['nacionalidade', 'Nacionalidade'], ['naturalizacao', 'Data de naturalização']] as const;
/** Com a grafia do documento: é o que permite comparar um registro com o outro. */
const CITADOS = [['nome', 'Nome como está escrito'], ['pai', 'Pai citado'], ['mae', 'Mãe citada'], ['conjuge', 'Cônjuge citado'], ['nascimento', 'Nascimento ou idade convertida em ano'], ['local', 'Cidade de origem']] as const;
const resumo = (p: Pessoa) => [p.nascimento, p.local].filter(Boolean).join(', ');

function Mapa({ pessoas }: { pessoas: Pessoa[] }) {
  const [pontos, setPontos] = useState<Record<string, { lat?: number; lon?: number }>>({}), [estado, setEstado] = useState('Localizando os lugares…');
  const ms = marcos(pessoas).filter(m => m.lugar);
  useEffect(() => { let vivo = true; (async () => {
    const mem = (await cacheGet<typeof pontos>('lugares').catch(() => undefined)) ?? {}; let falhas = 0;
    // Um lugar por vez, no máximo 25 novos por visita, para respeitar o serviço gratuito.
    for (const l of [...new Set(ms.map(m => m.lugar))].filter(l => !mem[l]).slice(0, 25)) { if (!vivo) return; try { mem[l] = await api(`lugar?nome=${encodeURIComponent(l)}`); } catch { falhas++; if (falhas > 2) break; } }
    if (!vivo) return; setPontos({ ...mem }); setEstado(falhas ? 'Alguns lugares não puderam ser localizados agora.' : ''); cacheSet('lugares', mem).catch(() => {});
  })(); return () => { vivo = false; }; }, []);
  const xy = (l: string) => { const p = pontos[l]; return p?.lat === undefined || p.lon === undefined ? null : [p.lon + 180, 90 - p.lat] as const; };
  const rotas = pessoas.map(p => ({ p, passos: ms.filter(m => m.p.id === p.id).map(m => ({ m, at: xy(m.lugar) })).filter(x => x.at) })).filter(r => r.passos.length);
  const todos = rotas.flatMap(r => r.passos.map(x => x.at!)); if (!todos.length) return <p>{estado || 'Preencha os lugares nas fichas para vê-los no mapa.'}</p>;
  const [x0, x1, y0, y1] = [Math.min(...todos.map(t => t[0])) - 12, Math.max(...todos.map(t => t[0])) + 12, Math.min(...todos.map(t => t[1])) - 10, Math.max(...todos.map(t => t[1])) + 10], w = Math.max(x1 - x0, (y1 - y0) * 1.6, 40), h = w / 1.6;
  return (<><svg className="mapa" viewBox={`${(x0 + x1 - w) / 2} ${(y0 + y1 - h) / 2} ${w} ${h}`} role="img" aria-label="Mapa com os lugares das fichas"><path d={MUNDO} className="terra" strokeWidth={w / 500} />
    {rotas.map(({ p, passos }) => <g key={p.id}>{passos.length > 1 && <polyline points={passos.map(x => x.at!.join()).join(' ')} strokeWidth={w / 250} strokeDasharray={`${w / 80} ${w / 130}`} />}{passos.map((x, i) => <circle key={i} cx={x.at![0]} cy={x.at![1]} r={w / 110}><title>{`${nomeDe(p)}: ${x.m.texto}, ${x.m.lugar} ${x.m.data}`}</title></circle>)}</g>)}</svg>
    <p className="nota">{estado}</p><ul>{rotas.filter(r => new Set(r.passos.map(x => x.m.lugar)).size > 1).map(({ p, passos }) => <li key={p.id}>{nomeDe(p)}: {passos.map(x => `${x.m.lugar}${x.m.ano ? ` (${x.m.ano})` : ''}`).join(' → ')}</li>)}</ul></>);
}
function Relatorio({ pessoas, raiz }: { pessoas: Pessoa[]; raiz: Pessoa }) {
  const l = semVivos(pessoas), mapa = new Map(l.map(p => [p.id, p])), quem = (id: string) => { const p = mapa.get(id); return p && nomeDe(p); };
  return (<><div className="acoes"><button onClick={() => print()}>Imprimir ou salvar em PDF</button></div>
    <article><h3>Relatório genealógico: {nomeDe(mapa.get(raiz.id)!)}</h3><p>Emitido em {new Date().toLocaleDateString('pt-BR')}. Dados de pessoas possivelmente vivas foram omitidos.</p>
      {l.map(p => { const grau = parentesco(pessoas.find(x => x.id === p.id)!, raiz, pessoas); return (<section key={p.id} className="verbete"><h4>{nomeDe(p)}{grau && grau !== 'a mesma pessoa' && ` (${grau})`}</h4>
        <p>{[resumo(p) && `Nascimento: ${resumo(p)}`, p.casamento && `Casamento: ${p.casamento}`, p.obito && `Falecimento: ${[p.obito, p.localObito].filter(Boolean).join(', ')}`, p.sepultamento && `Sepultamento: ${p.sepultamento}`, p.profissao && `Profissão: ${p.profissao}`, quem(p.pai) && `Pai: ${quem(p.pai)}`, quem(p.mae) && `Mãe: ${quem(p.mae)}`, p.conjuges.length && `Cônjuge: ${p.conjuges.map(quem).filter(Boolean).join(', ')}`].filter(Boolean).join('. ') || 'Sem dados.'}</p>
        {p.notas && <p className="escrito">{p.notas}</p>}{p.fontes.length > 0 ? <ul>{p.fontes.map((f, i) => <li key={i}>{f.texto} {f.url} [{NATUREZAS[f.natureza]}]</li>)}</ul> : p.viva !== 'sim' && <p className="nota">Sem fonte: {NATUREZAS.usuario.toLowerCase()}.</p>}</section>); })}</article></>);
}

export function Arvore({ pessoas, guardar, procurar, historico, documentos, lerDocumento, cidadania }: Props) {
  const [raiz, setRaiz] = useState(''), [vista, setVista] = useState<Vista>('quadro'), [edicao, setEdicao] = useState<Pessoa | null>(null), [erro, setErro] = useState(''), [comparada, setComparada] = useState('');
  const [idEu, setIdEu] = useState('');
  useEffect(() => { cacheGet<string>('eu').then(x => typeof x === 'string' && setIdEu(x)).catch(() => {}); }, []);
  const souEu = (id: string) => { setIdEu(id); setRaiz(id); cacheSet('eu', id).catch(() => {}); };
  const mapa = new Map(pessoas.map(p => [p.id, p])), eu = mapa.get(idEu), inicio = mapa.get(raiz) ?? eu ?? pessoas[0], ficha = (p: Pessoa) => { setEdicao(p); scrollTo({ top: 0, behavior: 'smooth' }); };
  const cartao = (p: Pessoa, papel: string) => <button className="pessoa" onClick={() => { setEdicao(p); scrollTo(0, 0); }}><small>{papel}</small>{nomeDe(p)}<small>{resumo(p)}{p.fontes.some(f => f.natureza === 'documental') && ' · documentada'}</small></button>;

  // O caminho impede laço infinito em GEDCOM importado com erro.
  function ramo(p: Pessoa, papel: string, caminho: string[], subir: boolean) {
    const filhos: [string, Pessoa | undefined][] = subir ? [['pai', mapa.get(p.pai)], ['mãe', mapa.get(p.mae)]] : pessoas.filter(f => f.pai === p.id || f.mae === p.id).map(f => [f.sexo === 'F' ? 'filha' : f.sexo === 'M' ? 'filho' : 'filho ou filha', f]);
    const vale = filhos.filter((x): x is [string, Pessoa] => !!x[1] && !caminho.includes(x[1].id));
    const casal = !subir && p.conjuges.map(c => mapa.get(c)).filter(Boolean).map(c => nomeDe(c!)).join(', ');
    return (<li key={papel + p.id}>{cartao(p, papel)}{casal && <small className="nota"> com {casal}</small>}{caminho.length < 8 && vale.length > 0 && <ul>{vale.map(([n, x]) => ramo(x, n, [...caminho, x.id], subir))}</ul>}</li>);
  }
  function geracoes() {
    const nivel = new Map<string, number>([[inicio.id, 0]]), fila = [inicio.id];
    for (let x = fila.shift(); x; x = fila.shift()) { const p = mapa.get(x)!, n = nivel.get(x)!; const viz: [string, number][] = [[p.pai, n - 1], [p.mae, n - 1], ...p.conjuges.map(c => [c, n] as [string, number]), ...pessoas.filter(f => f.pai === x || f.mae === x).map(f => [f.id, n + 1] as [string, number])]; for (const [v, k] of viz) if (v && mapa.has(v) && !nivel.has(v)) { nivel.set(v, k); fila.push(v); } }
    const soltas = pessoas.filter(p => !nivel.has(p.id)), ns = [...new Set(nivel.values())].sort((a, b) => a - b);
    return <>{ns.map(n => <div key={n}><h3>{n === 0 ? `Geração de ${nomeDe(inicio)}` : n < 0 ? `${-n} ${n === -1 ? 'geração' : 'gerações'} acima` : `${n} ${n === 1 ? 'geração' : 'gerações'} abaixo`}</h3><div className="acoes">{pessoas.filter(p => nivel.get(p.id) === n).map(p => <span key={p.id}>{cartao(p, parentesco(p, inicio, pessoas) ?? 'ligado por casamento')}</span>)}</div></div>)}
      {soltas.length > 0 && <><h3>Sem ligação registrada</h3><div className="acoes">{soltas.map(p => <span key={p.id}>{cartao(p, '')}</span>)}</div></>}</>;
  }
  function sepulturas() {
    const g = new Map<string, Pessoa[]>(); for (const p of pessoas) if (p.sepultamento) { const k = semAcento(p.sepultamento); g.set(k, [...(g.get(k) ?? []), p]); }
    return g.size ? <><p>Mesmo cemitério é pista para procurar jazigo de família, não prova de parentesco.</p><ul>{[...g.values()].map(l => <li key={l[0].id}>{l[0].sepultamento}: {l.map(p => `${nomeDe(p)}${anoDe(p.obito) ? ` (${anoDe(p.obito)})` : ''}`).join(', ')}</li>)}</ul><button onClick={() => procurar({ sobrenome: inicio.sobrenome, sepultamento: inicio.sepultamento })}>Procurar sepultamentos de {inicio.sobrenome || nomeDe(inicio)}</button></> : <p>Nenhuma ficha tem lugar de sepultamento. Na Busca, use o filtro Sepultamento para abrir Find a Grave e BillionGraves.</p>;
  }
  function salvar(e: FormEvent) {
    e.preventDefault(); if (!edicao) return; const nova = !mapa.has(edicao.id), l = nova ? [...pessoas, edicao] : pessoas.map(p => p.id === edicao.id ? edicao : p);
    // O casamento é registrado dos dois lados.
    guardar(l.map(p => p.id === edicao.id ? p : edicao.conjuges.includes(p.id) !== p.conjuges.includes(edicao.id) ? { ...p, conjuges: edicao.conjuges.includes(p.id) ? [...p.conjuges, edicao.id] : p.conjuges.filter(c => c !== edicao.id) } : p), `${nova ? 'Incluiu' : 'Alterou'} ${nomeDe(edicao)}`); setEdicao(null);
  }
  function apagar(p: Pessoa) {
    if (!confirm(`Apagar ${nomeDe(p)} da árvore?`)) return;
    guardar(pessoas.filter(x => x.id !== p.id).map(x => ({ ...x, pai: x.pai === p.id ? '' : x.pai, mae: x.mae === p.id ? '' : x.mae, conjuges: x.conjuges.filter(c => c !== p.id) })), `Apagou ${nomeDe(p)}`); setEdicao(null);
  }
  function exportar(formato: string) {
    if (formato === 'copia') return baixar('arvore-completa.ged', paraGedcom(pessoas)); const l = semVivos(pessoas);
    if (formato === '7') baixar('arvore-gedcom7.ged', paraGedcom(l, '7.0')); if (formato === '5') baixar('arvore.ged', paraGedcom(l)); if (formato === 'x') baixar('arvore-gedcomx.json', JSON.stringify(paraGedcomX(l), null, 1), 'application/json');
  }
  async function importar(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const t = await f.text(); let novas: Pessoa[] = [];
    try { novas = t.trim().startsWith('{') ? deGedcomX(JSON.parse(t)) : deGedcom(t); } catch { /* cai na mensagem abaixo */ }
    setErro(novas.length ? '' : 'Nenhuma pessoa encontrada. O arquivo precisa ser GEDCOM (.ged) em UTF-8 ou GEDCOM X (.json).');
    if (novas.length) { guardar([...pessoas, ...novas], `Importou ${novas.length} pessoas de ${f.name}`); setRaiz(novas[0].id); }
  }
  const E = edicao, muda = (x: Partial<Pessoa>) => E && setEdicao({ ...E, ...x }), proibidos = E ? descendentes(E.id, pessoas) : new Set<string>(), acima = E ? ancestrais(E.id, mapa) : new Map();
  const genitor = (k: 'pai' | 'mae', rotulo: string) => <label>{rotulo}<select value={E![k]} onChange={e => muda({ [k]: e.target.value })}><option value="">não sei</option>{pessoas.filter(p => !proibidos.has(p.id) && p.sexo !== (k === 'pai' ? 'F' : 'M')).map(p => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}</select></label>;
  const mudaFonte = (i: number, x: Partial<Fonte>) => muda({ fontes: E!.fontes.map((f, j) => j === i ? { ...f, ...x } : f) }), docs = E ? documentos.filter(d => d.pessoas.includes(E.id)) : [];

  const ferramentas = <><div className="acoes"><button onClick={() => setEdicao(pessoaVazia())}>Nova pessoa</button>
      <label className="arquivo">Importar<input type="file" accept=".ged,.gedcom,.json" onChange={importar} /></label>
      {pessoas.length > 0 && <select aria-label="Exportar" value="" onChange={e => exportar(e.target.value)}><option value="">Exportar…</option><option value="copia">Cópia completa, só para você (GEDCOM)</option><option value="5">Para compartilhar, sem vivos (GEDCOM 5.5.1)</option><option value="7">Para compartilhar, sem vivos (GEDCOM 7)</option><option value="x">Para compartilhar, sem vivos (GEDCOM X)</option></select>}</div>
    {inicio && <label>Parentesco com<select value={comparada} onChange={e => setComparada(e.target.value)}><option value="">escolha…</option>{pessoas.filter(p => p.id !== inicio.id).map(p => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}</select></label>}</>;

  return (<section>
    <h2>Árvore da família</h2>
    <p className="nota">Fica guardada só neste navegador. Baixe uma cópia de vez em quando para não perder.</p>
    {pessoas.length > 0 && <details><summary>Importar, exportar e comparar</summary>{ferramentas}</details>}
    {erro && <p role="alert" className="err">{erro}</p>}
    {E && <form className="card ficha" onSubmit={salvar}>
      <h3>{mapa.has(E.id) ? nomeDe(E) : 'Nova pessoa'}</h3>
      {CAMPOS.map(([k, r]) => <label key={k}>{r}<input value={E[k]} required={k === 'nome'} onChange={e => muda({ [k]: e.target.value })} /></label>)}
      <label>Sexo<select value={E.sexo} onChange={e => muda({ sexo: e.target.value as Pessoa['sexo'] })}><option value="">não informado</option><option value="F">feminino</option><option value="M">masculino</option></select></label>
      <label>Está viva?<select value={E.viva} onChange={e => muda({ viva: e.target.value as Pessoa['viva'] })}><option value="">deduzir ({podeEstarViva({ ...E, viva: '' }, pessoas) ? 'pode estar viva' : 'falecida'})</option><option value="sim">sim</option><option value="nao">não</option></select></label>
      {genitor('pai', 'Pai')}{genitor('mae', 'Mãe')}
      <label>Cônjuges<select value="" onChange={e => e.target.value && muda({ conjuges: [...E.conjuges, e.target.value] })}><option value="">acrescentar…</option>{pessoas.filter(p => p.id !== E.id && !E.conjuges.includes(p.id) && !acima.has(p.id)).map(p => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}</select>
        {E.conjuges.map(c => <button type="button" className="link" key={c} onClick={() => muda({ conjuges: E.conjuges.filter(x => x !== c) })}>{mapa.get(c) ? nomeDe(mapa.get(c)!) : 'desconhecido'} (tirar)</button>)}</label>
      <fieldset className="larga"><legend>Mudanças de lugar</legend>{E.eventos.map((v, i) => { const m = (x: object) => muda({ eventos: E.eventos.map((w, j) => j === i ? { ...w, ...x } : w) }); return <div className="linha" key={i}><input aria-label="O que houve" placeholder="chegada, residência…" value={v.texto} onChange={e => m({ texto: e.target.value })} /><input aria-label="Data" placeholder="data" value={v.data} onChange={e => m({ data: e.target.value })} /><input aria-label="Lugar" placeholder="lugar" value={v.lugar} onChange={e => m({ lugar: e.target.value })} /><button type="button" className="link" onClick={() => muda({ eventos: E.eventos.filter((_, j) => j !== i) })}>Tirar</button></div>; })}
        <button type="button" className="link" onClick={() => muda({ eventos: [...E.eventos, { data: '', lugar: '', texto: '' }] })}>Acrescentar</button></fieldset>
      <fieldset className="larga"><legend>Fontes e documentos</legend>{E.fontes.map((f, i) => <div className="linha" key={i}><select aria-label="Tipo de documento" value={f.tipo} onChange={e => mudaFonte(i, { tipo: e.target.value as Fonte['tipo'] })}>{Object.entries(DOCUMENTOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><input aria-label="Descrição" placeholder="livro, folha, cartório" value={f.texto} onChange={e => mudaFonte(i, { texto: e.target.value })} />
        <select aria-label="Verificação" value={f.natureza} onChange={e => mudaFonte(i, { natureza: e.target.value as Natureza })}>{Object.entries(NATUREZAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>{/^https?:/.test(f.url) && <a href={f.url} target="_blank" rel="noreferrer">abrir</a>}<button type="button" className="link" onClick={() => muda({ fontes: E.fontes.filter((_, j) => j !== i) })}>Tirar</button>
        <details className="larga"><summary>O que este documento diz</summary><div className="ficha">{CITADOS.map(([k, r]) => <label key={k}>{r}<input value={f.ficha[k] ?? ''} onChange={e => mudaFonte(i, { ficha: { ...f.ficha, [k]: e.target.value } })} /></label>)}<label>Data do documento<input value={f.data} onChange={e => mudaFonte(i, { data: e.target.value })} /></label><label>Lugar do documento<input value={f.lugar} onChange={e => mudaFonte(i, { lugar: e.target.value })} /></label><label>Endereço na internet<input type="url" value={f.url} onChange={e => mudaFonte(i, { url: e.target.value })} /></label></div></details></div>)}
        <button type="button" className="link" onClick={() => muda({ fontes: [...E.fontes, fonteVazia()] })}>Acrescentar</button>{docs.length > 0 && <p>Documentos lidos: {docs.map(d => d.t.tipo).join(', ')}. Abra em Ler documento.</p>}</fieldset>
      <label className="larga">Notas<textarea rows={3} value={E.notas} onChange={e => muda({ notas: e.target.value })} /></label>
      <div className="acoes larga"><button>Salvar</button>
        {(E.sobrenome || E.nome) && <button type="button" onClick={() => procurar(consultaDe(E, mapa))}>Procurar registros</button>}
        <button type="button" className="link" onClick={() => setEdicao(null)}>Fechar</button>{mapa.has(E.id) && <button type="button" className="link" onClick={() => apagar(E)}>Apagar</button>}</div>
    </form>}
    {inicio ? <><div className="filtros"><label>Pessoa central<select value={inicio.id} onChange={e => setRaiz(e.target.value)}>{pessoas.map(p => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}</select></label>
      <label>Ver como<select value={vista} onChange={e => setVista(e.target.value as Vista)}>{Object.entries(VISTAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div>
      {mapa.get(comparada) && comparada !== inicio.id && <p className="aviso-linha">{(g => g ? `${nomeDe(mapa.get(comparada)!)} é ${g} de ${nomeDe(inicio)}.` : `Não há parentesco registrado entre ${nomeDe(mapa.get(comparada)!)} e ${nomeDe(inicio)}. Sobrenome igual não basta.`)(parentesco(mapa.get(comparada)!, inicio, pessoas))}</p>}
      {vista === 'quadro' && <Quadro documentos={documentos} lerDocumento={lerDocumento} pessoas={pessoas} guardar={guardar} procurar={procurar} eu={eu} souEu={souEu} foco={inicio} focar={setRaiz} ficha={ficha} cidadania={cidadania} />}
      {vista === 'tarefas' && <Tarefas pessoas={pessoas} eu={eu ?? inicio} procurar={procurar} ficha={ficha} />}
      {(vista === 'ascendente' || vista === 'descendente') && <ul className="ramos">{ramo(inicio, 'início', [inicio.id], vista === 'ascendente')}</ul>}
      {vista === 'prova' && <Ligacao pessoas={pessoas} pessoa={inicio} procurar={procurar} />}
      {vista === 'geracoes' && geracoes()}{vista === 'cemiterios' && sepulturas()}{vista === 'mapa' && <Mapa pessoas={pessoas} />}{vista === 'relatorio' && <Relatorio pessoas={pessoas} raiz={inicio} />}
      {vista === 'tempo' && <ol className="tempo">{marcos(pessoas).map((m, i) => <li key={i}><b>{m.ano ?? 's/d'}</b><span>{nomeDe(m.p)}: {[m.texto, m.lugar, m.data !== String(m.ano) && m.data].filter(Boolean).join(', ')}</span></li>)}</ol>}</>
      : <div className="card"><Rapida titulo="Comece por você" dica="Depois o quadro abre lugar para seus pais, avós e bisavós. Preencha só o que souber." sugestao={{ viva: 'sim' }} botao="Começar minha árvore" enviar={p => { guardar([p], `Começou a árvore por ${nomeDe(p)}`); souEu(p.id); }} /><p>Já tem uma árvore em outro programa? Traga o arquivo GEDCOM.</p>{ferramentas}</div>}
    {historico.length > 0 && <details><summary>Histórico de alterações ({historico.length})</summary><ul>{historico.map(h => <li key={h.quando}>{new Date(h.quando).toLocaleString('pt-BR')}: {h.acao}. <button className="link" onClick={() => { if (confirm('Voltar a árvore ao que era antes desta alteração? A versão atual fica no histórico.')) { guardar(h.antes, `Voltou para antes de: ${h.acao}`); setEdicao(null); } }}>Desfazer até aqui</button></li>)}</ul></details>}
  </section>);
}
