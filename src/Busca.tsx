import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { separar } from './App';
import type { Pessoa } from './familia';
import { acervos, grafias } from './grafias';
import type { Achado, Censo, Consulta, Resultado } from './tipos';

const num = (n: number) => n.toLocaleString('pt-BR');

function Assento({ margem, children }: { margem: string; children: ReactNode }) {
  return <section className="assento"><h2>{margem}</h2><div>{children}</div></section>;
}
function Lista({ itens }: { itens: Achado[] }) {
  return <ul>{itens.map(a => <li key={a.url}><a href={a.url} target="_blank" rel="noreferrer">{a.titulo}</a>
    {a.ano && ` (${a.ano})`}{a.resumo && <p>{a.resumo}</p>}</li>)}</ul>;
}
function Recenseado({ c }: { c: Censo }) {
  const maior = Math.max(...c.municipios.map(m => m.percent));
  const pico = c.decadas.reduce((a, b) => (b.total > a.total ? b : a), { decada: '', total: 0 });
  return (<article>
    <h3 className="nome">{c.nome}</h3>
    <p>{num(c.frequencia)} pessoas, {c.rank}º {c.tipo === 'nome' ? 'nome' : 'sobrenome'} mais comum do Brasil.
      {c.idade ? ` Idade mediana: ${Math.round(c.idade)} anos.` : ''}
      {pico.total > 0 && ` Década com mais nascimentos: ${pico.decada === '1930' ? 'até 1939' : pico.decada}.`}</p>
    {c.municipios.length > 0 && <>
      <p className="nota">Onde é mais concentrado hoje{c.tipo === 'sobrenome' && ' (pista de origem, não prova)'}:</p>
      <ol className="barras">{c.municipios.map(m => <li key={m.nome + m.uf}>
        <span>{m.nome}, {m.uf}</span><i style={{ width: `${(m.percent / maior) * 100}%` }} /><b>{m.percent.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</b></li>)}</ol></>}
    {c.ufs.length > 0 && <p>Estados com maior proporção: {c.ufs.slice(0, 5).map(u => `${u.nome} (${num(u.frequencia)})`).join(', ')}.</p>}
  </article>);
}

export function Busca({ inicial, anotar }: { inicial: Consulta; anotar: (p: Partial<Pessoa>) => void }) {
  const [c, setC] = useState(inicial);
  const [feita, setFeita] = useState<Consulta | null>(null);
  const [r, setR] = useState<Resultado | null>(null);
  const [estado, setEstado] = useState<'' | 'buscando' | 'orientando'>('');
  const [erro, setErro] = useState('');
  const [plano, setPlano] = useState('');
  const vez = useRef(0);

  async function buscar(q: Consulta) {
    const minha = ++vez.current;
    setC(q); setFeita(q); setR(null); setErro(''); setPlano(''); setEstado('buscando');
    try { const d = await api<Resultado>(`buscar?${new URLSearchParams(q)}`); if (minha === vez.current) setR(d); }
    catch (e) { if (minha === vez.current) setErro((e as Error).message); }
    if (minha === vez.current) setEstado('');
  }
  useEffect(() => { if (inicial.sobrenome) buscar(inicial); }, []);

  async function orientar() {
    if (!feita || !r) return;
    const minha = vez.current; setEstado('orientando'); setErro('');
    const locais = r.censo.filter(x => x.tipo === 'sobrenome').flatMap(x => x.municipios.slice(0, 3).map(m => `${m.nome}/${m.uf}`)).join(', ');
    const pergunta = `Procuro ${feita.nome} ${feita.sobrenome}. Lugar: ${feita.lugar || 'não sei'}. Nascimento entre ${feita.de || '?'} e ${feita.ate || '?'}. ` +
      `Municípios com maior concentração do sobrenome hoje: ${locais || 'sem dados'}. Por onde começo?`;
    try { const { resposta } = await api<{ resposta: string }>('orientar', { pergunta }); if (minha === vez.current) setPlano(resposta); }
    catch (e) { if (minha === vez.current) setErro((e as Error).message); }
    if (minha === vez.current) setEstado('');
  }

  const campo = (k: keyof Consulta, rotulo: string, extra: object = {}) =>
    <input aria-label={rotulo} placeholder={rotulo} name={k} value={c[k]} maxLength={80} onChange={e => setC({ ...c, [k]: e.target.value })} {...extra} />;
  const ano = { inputMode: 'numeric', pattern: '\\d{4}', maxLength: 4, title: 'Quatro algarismos, como 1890', className: 'ano' };
  const variantes = feita ? [...new Set([...grafias(feita.sobrenome), ...(r?.censo.filter(x => x.tipo === 'sobrenome').flatMap(x => x.similares) ?? [])])] : [];
  const nada = r && !r.falhas.length && !r.censo.length && !r.pessoas.length && !r.obras.length && !r.artigos.length;

  return (<>
    <form className="termo" onSubmit={(e: FormEvent) => { e.preventDefault(); buscar(c); }}>
      <p>Procuro por {campo('nome', 'nome')} da família {campo('sobrenome', 'sobrenome', { required: true, minLength: 2 })},
        natural de {campo('lugar', 'cidade ou estado')}, com nascimento entre {campo('de', 'ano', { ...ano, 'aria-label': 'Nascimento a partir do ano' })} e {campo('ate', 'ano', { ...ano, 'aria-label': 'Nascimento até o ano' })}.</p>
      <button className="lacre" disabled={estado === 'buscando'}>{estado === 'buscando' ? 'Buscando' : 'Buscar'}</button>
    </form>
    <p role="status">{estado === 'buscando' && 'Folheando os registros…'}</p>
    {erro && <p role="alert" className="err">{erro}</p>}

    {feita && r && <>
      {r.falhas.length > 0 && <p className="err">Sem resposta agora de: {r.falhas.join(', ')}. Os demais resultados estão completos.</p>}
      {nada && <p>Nada encontrado para {feita.sobrenome}. Tente outra grafia ou só o último sobrenome.</p>}
      {variantes.length > 0 && <Assento margem="Outras grafias">
        <p>O mesmo sobrenome costuma aparecer escrito de vários modos:</p>
        <p className="grafias">{variantes.map(v => <button key={v} onClick={() => buscar({ ...feita, sobrenome: v })}>{v}</button>)}</p></Assento>}
      {r.censo.length > 0 && <Assento margem="Censo de 2022">{r.censo.map(x => <Recenseado key={x.tipo + x.nome} c={x} />)}</Assento>}
      {r.pessoas.length > 0 && <Assento margem="Pessoas notáveis"><ul>{r.pessoas.map(p => <li key={p.url}>
        <a href={p.url} target="_blank" rel="noreferrer">{p.titulo}</a>
        <p>{[p.resumo, p.nascimento && `nasc. ${p.nascimento}${p.local ? `, ${p.local}` : ''}`, p.obito && `fal. ${p.obito}`,
          (p.pai || p.mae) && `filiação: ${[p.pai, p.mae].filter(Boolean).join(' e ')}`].filter(Boolean).join('; ')}</p>
        <button className="link" onClick={() => anotar({ ...separar(p.titulo), nascimento: p.nascimento ?? '', local: p.local ?? '', obito: p.obito ?? '', notas: `Fonte: ${p.url}` })}>Anotar na árvore</button></li>)}</ul></Assento>}
      {r.obras.length > 0 && <Assento margem="Livros e documentos"><Lista itens={r.obras} /></Assento>}
      {r.artigos.length > 0 && <Assento margem="Enciclopédia"><Lista itens={r.artigos} /></Assento>}
      <Assento margem="Outros acervos"><p>Estes não permitem consulta automática. Abrem em outra aba.</p>
        <ul>{acervos(feita).map(a => <li key={a.nome}><a href={a.url} target="_blank" rel="noreferrer">{a.nome}</a>{a.preenchido && ' (já preenchido)'}<p>{a.nota}</p></li>)}</ul></Assento>
      <Assento margem="Próximos passos">{plano ? <p className="escrito">{plano}</p> : <>
        <p>A IA sugere onde procurar a partir do que você preencheu.</p>
        <button onClick={orientar} disabled={estado !== ''}>{estado === 'orientando' ? 'Escrevendo…' : 'Sugerir caminho'}</button></>}</Assento>
    </>}
  </>);
}
