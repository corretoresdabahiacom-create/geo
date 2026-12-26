import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Guardar, Procurar } from './App';
import { type Acao, caminhos, type Dica, dicasDe } from './dicas';
import { acrescentar, ancestrais, type Laco, nomeDe, parentesco, type Pessoa, pessoaVazia, podeEstarViva } from './familia';
import { Icone } from './Icone';
import { palavras } from './nomes';
import { PAISES, type Pais } from './tipos';
import { anoDe } from './vinculo';

type Props = { pessoas: Pessoa[]; guardar: Guardar; procurar: Procurar; eu?: Pessoa; souEu: (id: string) => void; foco: Pessoa; focar: (id: string) => void; ficha: (p: Pessoa) => void; cidadania: (pais: Pais, eu: string, origem: string) => void };
type Novo = { alvo: Pessoa; laco: Laco };
const NIVEIS = 4, TAMANHOS = [.5, .65, .8, 1, 1.2];
const LACO: Record<Laco, string> = { pai: 'Pai', mae: 'Mãe', conjuge: 'Cônjuge', filho: 'Filho ou filha' };
const primeiro = (p: Pessoa) => p.nome.split(' ')[0] || nomeDe(p);
const iniciais = (p: Pessoa) => [p.nome, p.sobrenome].map(x => (palavras(x)[0] ?? x.trim())[0] ?? '').join('').toUpperCase() || '?';
const datas = (p: Pessoa, l: Pessoa[]) => { const n = anoDe(p.nascimento), o = anoDe(p.obito); return o ? `${n ?? '?'}–${o}` : podeEstarViva(p, l) ? n ? `${n}` : 'viva' : n ? `${n}–?` : 'falecida'; };
export const consultaDe = (p: Pessoa, mapa: Map<string, Pessoa>) => { const n = anoDe(p.nascimento); return { nome: p.nome, sobrenome: p.sobrenome, lugar: p.local.split(',')[0], de: n ? String(n - 3) : '', ate: n ? String(n + 3) : '', pai: mapa.get(p.pai)?.nome ?? '', mae: mapa.get(p.mae)?.nome ?? '' }; };

function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { d.current!.showModal(); }, []);
  return (<dialog ref={d} className="janela" aria-label={titulo} onClose={fechar} onClick={e => { if (e.target === d.current) d.current!.close(); }}><div><h3>{titulo}</h3>{children}<button type="button" className="link" onClick={() => d.current!.close()}>Fechar</button></div></dialog>);
}

/** Poucas perguntas por vez: o resto fica na ficha completa. */
export function Rapida({ titulo, sugestao, botao, dica, enviar }: { titulo?: string; sugestao: Partial<Pessoa>; botao: string; dica?: string; enviar: (p: Pessoa) => void }) {
  const [p, setP] = useState<Pessoa>({ ...pessoaVazia(), ...sugestao }), [cidade, setCidade] = useState(''), [pais, setPais] = useState('');
  const m = (x: Partial<Pessoa>) => setP({ ...p, ...x });
  return (<form className="rapida" onSubmit={(e: FormEvent) => { e.preventDefault(); enviar({ ...p, nome: p.nome.trim(), sobrenome: p.sobrenome.trim(), local: [cidade.trim(), pais].filter(Boolean).join(', ') }); }}>
    {titulo && <h3>{titulo}</h3>}{dica && <p className="nota">{dica}</p>}
    <label>Nome<input value={p.nome} onChange={e => m({ nome: e.target.value })} required autoComplete="off" autoFocus={!titulo} /></label>
    <label>Sobrenome{p.sexo === 'F' && ' de solteira'}<input value={p.sobrenome} onChange={e => m({ sobrenome: e.target.value })} autoComplete="off" /></label>
    {!sugestao.sexo && <label>Sexo<select value={p.sexo} onChange={e => m({ sexo: e.target.value as Pessoa['sexo'] })}><option value="">não informar</option><option value="F">feminino</option><option value="M">masculino</option></select></label>}
    <label>Nascimento<input value={p.nascimento} placeholder="ano ou dia/mês/ano" onChange={e => m({ nascimento: e.target.value })} autoComplete="off" /></label>
    <label>Cidade onde nasceu<input value={cidade} onChange={e => setCidade(e.target.value)} autoComplete="off" /></label>
    <label>País onde nasceu<select value={pais} onChange={e => setPais(e.target.value)}><option value="">não sei</option>{Object.values(PAISES).map(x => <option key={x}>{x}</option>)}</select></label>
    {!sugestao.viva && <label>Está viva?<select value={p.viva} onChange={e => m({ viva: e.target.value as Pessoa['viva'] })}><option value="">não sei</option><option value="sim">sim</option><option value="nao">não</option></select></label>}
    <button>{botao}</button></form>);
}

export function Quadro({ pessoas, guardar, procurar, eu, souEu, foco, focar, ficha, cidadania }: Props) {
  const mapa = new Map(pessoas.map(p => [p.id, p])), [novo, setNovo] = useState<Novo | null>(null), [aberta, setAberta] = useState(''), [tam, setTam] = useState(2), quadro = useRef<HTMLDivElement>(null), base = eu ?? foco;
  useLayoutEffect(() => { const q = quadro.current, c = q?.querySelector<HTMLElement>('[data-foco]'); if (q && c) q.scrollLeft += c.getBoundingClientRect().left + c.offsetWidth / 2 - q.getBoundingClientRect().left - q.clientWidth / 2; }, [foco.id, tam, pessoas.length]);
  const graus = ancestrais(base.id, mapa), conta = (n: number) => [...graus.values()].filter(x => x === n).length, p = mapa.get(aberta);
  // O próximo passo é a primeira lacuna da geração mais próxima; na mesma geração, vai do pai para a mãe.
  const falta = [...graus].sort((a, b) => a[1] - b[1]).map(([id]) => mapa.get(id)!).find(x => !mapa.has(x.pai) || !mapa.has(x.mae));
  const rumos = caminhos(base, pessoas);

  function executar(a: Acao, x: Pessoa) { setAberta(''); if (a === 'pai' || a === 'mae') setNovo({ alvo: x, laco: a }); else if (a === 'ficha') ficha(x); else procurar(consultaDe(x, mapa)); }
  // Funções, não componentes: assim a animação só toca em quem acabou de entrar.
  const dicas = (l: Dica[], x: Pessoa) => <ul className="dicas">{l.map(d => <li key={d.texto} className={d.alerta ? 'alerta' : ''}><Icone nome="dica" /><span>{d.texto} {d.acao && <button className="link" onClick={() => executar(d.acao!, x)}>{d.acao === 'pai' ? 'Acrescentar o pai' : d.acao === 'mae' ? 'Acrescentar a mãe' : d.acao === 'ficha' ? 'Abrir a ficha' : 'Procurar registros'}</button>}</span></li>)}</ul>;
  const cartao = (x: Pessoa, papel: string) => <button key={x.id} className={`quem ${x.sexo}`} data-foco={x.id === foco.id || undefined} onClick={() => setAberta(x.id)}><span className="medalha">{iniciais(x)}</span><b>{nomeDe(x)}</b><small>{papel}</small><small>{datas(x, pessoas)}</small>{dicasDe(x, pessoas).some(d => d.alerta) && <em>conferir</em>}</button>;
  function galho(x: Pessoa, nivel: number, caminho: string[]) {
    // O caminho impede laço infinito em árvore importada com erro.
    const lado = (k: 'pai' | 'mae') => { const g = mapa.get(x[k]); return g && !caminho.includes(g.id) ? galho(g, nivel + 1, [...caminho, g.id]) : <div className="galho"><button className="quem vago" onClick={() => setNovo({ alvo: x, laco: k })}><span className="medalha"><Icone nome="mais" /></span><b>{k === 'pai' ? 'Pai' : 'Mãe'}</b><small>de {primeiro(x)}</small></button></div>; };
    const tem = mapa.has(x.pai) || mapa.has(x.mae);
    return (<div className="galho" key={x.id}>{nivel < NIVEIS ? <div className="pais">{lado('pai')}{lado('mae')}</div> : tem && <button className="subir" aria-label={`Ver os antepassados de ${nomeDe(x)}`} onClick={() => focar(x.id)}><Icone nome="subir" /></button>}
      {cartao(x, x.id === base.id && eu ? 'você' : parentesco(x, base, pessoas) ?? '')}</div>);
  }
  const filhos = pessoas.filter(f => f.pai === foco.id || f.mae === foco.id), conjuges = foco.conjuges.map(c => mapa.get(c)).filter(x => !!x);
  function sugestao({ alvo, laco }: Novo): Partial<Pessoa> {
    const ult = alvo.sobrenome.trim().split(/\s+/).at(-1) ?? '';
    return laco === 'pai' ? { sexo: 'M', sobrenome: ult } : laco === 'mae' ? { sexo: 'F' } : laco === 'filho' ? { sobrenome: alvo.sexo === 'F' ? '' : ult } : { sexo: alvo.sexo === 'M' ? 'F' : alvo.sexo === 'F' ? 'M' : '' };
  }
  return (<>
    <div className="guia"><div><b>{!falta ? 'Todos os quadros estão preenchidos' : falta.id === eu?.id ? `Próximo passo: ${mapa.has(falta.pai) ? 'sua mãe' : 'seu pai'}` : `Próximo passo: ${mapa.has(falta.pai) ? 'a mãe' : 'o pai'} de ${primeiro(falta)}`}</b>
      <p className="marcos">{[['Pais', 2, 1], ['Avós', 4, 2], ['Bisavós', 8, 3], ['Trisavós', 16, 4]].map(([r, t, n]) => <span key={r} className={conta(+n) >= +t ? 'cheio' : ''}>{r} {conta(+n)} de {t}</span>)}</p></div>
      {falta && <button onClick={() => setNovo({ alvo: falta, laco: mapa.has(falta.pai) ? 'mae' : 'pai' })}>Preencher agora</button>}</div>
    <div className="acoes comandos"><button aria-label="Diminuir o quadro" disabled={!tam} onClick={() => setTam(tam - 1)}>−</button><button aria-label="Aumentar o quadro" disabled={tam === TAMANHOS.length - 1} onClick={() => setTam(tam + 1)}>+</button>
      {foco.id !== base.id && <button onClick={() => focar(base.id)}>Voltar para {eu ? 'você' : primeiro(base)}</button>}</div>
    <div className="quadro" ref={quadro} style={{ fontSize: `${TAMANHOS[tam]}rem` }} tabIndex={0} role="group" aria-label="Quadro da família. Role para os lados para ver todos.">
      <div className="tronco">{galho(foco, 0, [foco.id])}
        {conjuges.length > 0 && <div className="ao-lado">{conjuges.map(c => cartao(c, 'cônjuge'))}</div>}
        {filhos.length > 0 && <div className="abaixo">{filhos.map(f => cartao(f, parentesco(f, base, pessoas) ?? 'filho ou filha'))}</div>}</div></div>
    {rumos.map(r => <div key={r.pais} className="rumo"><Icone nome="cidadania" /><div><b>{nomeDe(r.origem)} abre um caminho a examinar: {PAISES[r.pais]}</b>
      <p>{r.temRegra ? `${r.via}.` : `O site ainda não tem as regras de ${PAISES[r.pais]}. Consulte o consulado.`}{r.obstaculo && ` Atenção: ${r.obstaculo}`}</p>
      <p className="nota">É um indício, não um direito garantido.</p>{r.temRegra && <button onClick={() => cidadania(r.pais, base.id, r.origem.id)}>Ver o que falta para {PAISES[r.pais]}</button>}</div></div>)}
    {novo && <Janela key={novo.alvo.id + novo.laco} titulo={`${LACO[novo.laco]} de ${nomeDe(novo.alvo)}`} fechar={() => setNovo(null)}>
      <Rapida sugestao={sugestao(novo)} botao="Acrescentar à árvore" dica={novo.laco === 'pai' ? 'O sobrenome é um palpite: corrija se for outro. Deixe em branco o que não souber.' : novo.laco === 'mae' ? 'O sobrenome de solteira aparece na certidão de nascimento dos filhos.' : undefined}
        enviar={x => { guardar(acrescentar(pessoas, mapa.get(novo.alvo.id)!, novo.laco, x), `Incluiu ${nomeDe(x)}`); setNovo(null); }} /></Janela>}
    {p && <Janela key={p.id} titulo={nomeDe(p)} fechar={() => setAberta('')}><p className="nota">{[parentesco(p, base, pessoas), datas(p, pessoas), p.local].filter(Boolean).join(' · ')}</p>
      {dicas(dicasDe(p, pessoas), p)}
      <div className="acoes"><button onClick={() => { setAberta(''); ficha(p); }}>Ficha completa</button><button onClick={() => executar('procurar', p)}>Procurar registros</button></div>
      <p>{(['pai', 'mae', 'conjuge', 'filho'] as const).filter(k => (k !== 'pai' && k !== 'mae') || !mapa.has(p[k])).map(k => <button key={k} className="link" disabled={k === 'filho' && !p.sexo} title={k === 'filho' && !p.sexo ? 'Informe antes o sexo na ficha' : undefined} onClick={() => { setAberta(''); setNovo({ alvo: p, laco: k }); }}>+ {LACO[k]}</button>)}
        {p.id !== foco.id && <button className="link" onClick={() => { setAberta(''); focar(p.id); }}>Pôr no centro</button>}{p.id !== eu?.id && <button className="link" onClick={() => { setAberta(''); souEu(p.id); }}>Este sou eu</button>}</p></Janela>}
  </>);
}

/** Tudo o que o site sugere fazer, das pessoas mais próximas às mais distantes. */
export function Tarefas({ pessoas, eu, procurar, ficha }: { pessoas: Pessoa[]; eu: Pessoa; procurar: Procurar; ficha: (p: Pessoa) => void }) {
  const mapa = new Map(pessoas.map(p => [p.id, p])), l = [...ancestrais(eu.id, mapa)].sort((a, b) => a[1] - b[1]).flatMap(([id]) => { const p = mapa.get(id)!, d = dicasDe(p, pessoas); return d.length ? [{ p, d }] : []; });
  if (!l.length) return <p>Nada pendente. As fichas dos seus antepassados estão completas.</p>;
  return <>{l.map(({ p, d }) => <section key={p.id} className="verbete"><h4>{nomeDe(p)} <small className="nota">{parentesco(p, eu, pessoas)}</small></h4><ul className="dicas">{d.map(x => <li key={x.texto} className={x.alerta ? 'alerta' : ''}><Icone nome="dica" /><span>{x.texto}</span></li>)}</ul>
    <div className="acoes"><button onClick={() => ficha(p)}>Abrir a ficha</button><button onClick={() => procurar(consultaDe(p, mapa))}>Procurar registros</button></div></section>)}</>;
}
