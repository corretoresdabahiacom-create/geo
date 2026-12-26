import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { api, fluxo } from './api';
import { Analise } from './Analise';
import type { Procurar } from './App';
import { cacheGet, cacheSet } from './cache';
import { ACERVOS } from './acervos';
import { deRegistro, nomeDe, parecidas, type Pessoa } from './familia';
import { grafias } from './grafias';
import { equivalentes } from './nomes';
import { type Censo, type Consulta, type Evento, type Ficha, NATUREZAS, type Pais, PAISES, type Registro, type Tipo, TIPOS } from './tipos';
import { avaliar, cruzar, NIVEIS, type Nivel, type Par, type Pesos, PESOS, type Vinculo } from './vinculo';

const num = (n: number) => n.toLocaleString('pt-BR');
const ESTADOS = { ok: 'consultada', erro: 'não respondeu', sem_chave: 'aguarda chave', desligada: 'desligada', nao_se_aplica: 'não se aplica' };
const ROTULO_PESO: Record<keyof Pesos, string> = { nome: 'Nome', nascimento: 'Nascimento', pais: 'Pai e mãe', conjuge: 'Cônjuge', local: 'Lugar', obito: 'Falecimento', profissao: 'Profissão' };
type Salva = { consulta: Consulta; quando: string; total: number };
type Avaliado = { r: Registro; v: Vinculo };

function Assento({ margem, children }: { margem: string; children: ReactNode }) {
  return <section className="assento"><h2>{margem}</h2><div>{children}</div></section>;
}
function Recenseado({ c }: { c: Censo }) {
  const maior = Math.max(...c.municipios.map(m => m.percent)), pico = c.decadas.reduce((a, b) => (b.total > a.total ? b : a), { decada: '', total: 0 });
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
export function Evidencias({ v }: { v: Vinculo }) {
  return <details><summary><span className={`selo ${v.nivel}`}>{NIVEIS[v.nivel]}</span> {v.pontos} pontos</summary>
    <ul className="evidencias">{v.favor.map(x => <li key={x} className="favor">{x}</li>)}{v.contra.map(x => <li key={x} className="contra">{x}</li>)}</ul></details>;
}
function fatos(f?: Ficha) {
  return f && [f.nascimento && `nasc. ${f.nascimento}`, f.local, f.casamento && `cas. ${f.casamento}`, f.obito && `fal. ${f.obito}`, f.localObito, f.sepultamento && `sepultamento: ${f.sepultamento}`, f.pai && `pai: ${f.pai}`, f.mae && `mãe: ${f.mae}`, f.conjuge && `cônjuge: ${f.conjuge}`, f.profissao].filter(Boolean).join('; ');
}
type Acoes = { pessoas: Pessoa[]; anotar: (p: Partial<Pessoa>) => void; juntar: (id: string, r: Registro) => void };
function Item({ r, v, pessoas, anotar, juntar }: Avaliado & Acoes) {
  const na = r.pessoa ? parecidas(r.pessoa, pessoas)[0] : undefined;
  return (<li className="achado">{r.imagem && <img src={r.imagem} alt="" loading="lazy" onError={e => { e.currentTarget.hidden = true; }} />}<div>
    <a href={r.url} target="_blank" rel="noreferrer">{r.titulo}</a>{!r.pessoa && r.data && ` (${r.data})`}
    <p>{[r.resumo, fatos(r.pessoa) || r.local].filter(Boolean).join('. ')}</p>
    <p className="nota">{TIPOS[r.tipo]}. {r.instituicao}. {NATUREZAS[r.natureza]}.</p>
    <Evidencias v={v} />
    {na && <p className="aviso-linha">Parece com {nomeDe(na.p)}, da sua árvore ({NIVEIS[na.v.nivel].toLowerCase()}).</p>}
    {na && <button className="link" onClick={() => juntar(na.p.id, r)}>É a mesma pessoa: juntar a {nomeDe(na.p)}</button>}
    {r.pessoa && <button className="link" onClick={() => anotar(deRegistro(r))}>{na ? 'É outra: criar ficha nova' : 'Anotar na árvore'}</button>}</div></li>);
}
const Pares = ({ l }: { l: Par[] }) => <ul>{l.map((x, i) => <li key={i}><a href={x.a.url} target="_blank" rel="noreferrer">{x.a.titulo}</a> ({x.a.instituicao}) e <a href={x.b.url} target="_blank" rel="noreferrer">{x.b.titulo}</a> ({x.b.instituicao})<Evidencias v={x.v} /></li>)}</ul>;

export function Busca({ inicial, tipoInicial, anotar, juntar, pessoas, procurar }: { inicial: Consulta; tipoInicial: Tipo | ''; procurar: Procurar } & Acoes) {
  const [c, setC] = useState(inicial), [feita, setFeita] = useState<Consulta | null>(null);
  const [eventos, setEventos] = useState<Evento[]>([]), [estado, setEstado] = useState<'' | 'buscando' | 'orientando'>(''), [erro, setErro] = useState(''), [plano, setPlano] = useState('');
  const [tipo, setTipo] = useState<Tipo | ''>(tipoInicial), [pais, setPais] = useState<Pais | ''>(''), [fonte, setFonte] = useState(''), [nivel, setNivel] = useState<Nivel | ''>('');
  const [pesos, setPesos] = useState<Pesos>(PESOS), [salvas, setSalvas] = useState<Salva[]>([]);
  const vez = useRef(0);

  async function buscar(q: Consulta) {
    const minha = ++vez.current; setC(q); setFeita(q); setEventos([]); setErro(''); setPlano(''); setFonte(''); setEstado('buscando');
    try { await fluxo<Evento>(`buscar?${new URLSearchParams(q)}`, e => { if (minha === vez.current) setEventos(l => [...l, e]); }); }
    catch (e) { if (minha === vez.current) setErro((e as Error).message); }
    if (minha === vez.current) setEstado('');
  }
  useEffect(() => { cacheGet<Salva[]>('investigacoes').then(l => l && setSalvas(l)).catch(() => {}); cacheGet<Pesos>('pesos').then(p => p && setPesos({ ...PESOS, ...p })).catch(() => {}); if (inicial.sobrenome || inicial.nome) buscar(inicial); }, []);

  const { itens, pares } = useMemo(() => {
    if (!feita) return { itens: [] as Avaliado[], pares: { mesmaPessoa: [] as Par[], homonimos: [] as Par[] } };
    const alvo: Ficha = { nome: `${feita.nome} ${feita.sobrenome}`.trim(), local: feita.lugar, obito: feita.obito, pai: feita.pai, mae: feita.mae, conjuge: feita.conjuge }, faixa = { de: +feita.de || undefined, ate: +feita.ate || undefined };
    const rs = eventos.flatMap(e => e.registros ?? []), prio = new Map(eventos.map(e => [e.fonte, e.prioridade ?? 0]));
    return { itens: rs.map(r => ({ r, v: avaliar(alvo, r, pesos, faixa) })).sort((a, b) => b.v.pontos - a.v.pontos || prio.get(b.r.fonte)! - prio.get(a.r.fonte)!), pares: cruzar(rs, pesos) };
  }, [eventos, feita, pesos]);
  const ORDEM: Nivel[] = ['incompativel', 'fraca', 'possivel', 'forte'];
  const visiveis = itens.filter(({ r, v }) => (!tipo || r.tipo === tipo || (tipo === 'cemiterio' && r.pessoa?.sepultamento)) && (!pais || !r.pais || r.pais === pais) && (!fonte || r.fonte === fonte) && (nivel ? ORDEM.indexOf(v.nivel) >= ORDEM.indexOf(nivel) : v.nivel !== 'incompativel'));
  const censo = eventos.flatMap(e => e.censo ?? []), ocultos = eventos.reduce((n, e) => n + (e.ocultos ?? 0), 0);
  const acervos = ACERVOS.filter(a => (!pais || !a.paises.length || a.paises.includes(pais)) && (!feita?.pais || !a.paises.length || a.paises.includes(feita.pais as Pais)) && (!tipo || a.tipos.includes(tipo)));
  const variantes = feita ? [...grafias(feita.sobrenome), ...censo.filter(x => x.tipo === 'sobrenome').flatMap(x => x.similares.map(grafia => ({ grafia, motivo: 'parecida no Censo' })))].filter((g, i, l) => l.findIndex(x => x.grafia === g.grafia) === i) : [];
  const outrosNomes = feita ? equivalentes(feita.nome) : [];

  function salvar() { if (!feita) return; const l = [{ consulta: feita, quando: new Date().toISOString(), total: itens.length }, ...salvas.filter(s => JSON.stringify(s.consulta) !== JSON.stringify(feita))].slice(0, 50); setSalvas(l); cacheSet('investigacoes', l).catch(() => setErro('Este navegador não permite guardar a investigação.')); }
  function esquecer(s: Salva) { const l = salvas.filter(x => x !== s); setSalvas(l); cacheSet('investigacoes', l).catch(() => {}); }
  function pesar(k: keyof Pesos, v: number) { const p = { ...pesos, [k]: v }; setPesos(p); cacheSet('pesos', p).catch(() => {}); }
  const alvo = feita && [`${feita.nome} ${feita.sobrenome}`.trim(), feita.lugar && `natural de ${feita.lugar}`, feita.pais && `país: ${PAISES[feita.pais as Pais]}`, (feita.de || feita.ate) && `nascimento entre ${feita.de || '?'} e ${feita.ate || '?'}`, feita.pai && `pai: ${feita.pai}`, feita.mae && `mãe: ${feita.mae}`, feita.conjuge && `cônjuge: ${feita.conjuge}`, feita.casamento && `casamento: ${feita.casamento}`, feita.obito && `falecimento: ${feita.obito}`].filter(Boolean).join('; ');
  async function orientar() {
    if (!feita) return; const minha = vez.current; setEstado('orientando'); setErro('');
    const locais = censo.filter(x => x.tipo === 'sobrenome').flatMap(x => x.municipios.slice(0, 3).map(m => `${m.nome}/${m.uf}`)).join(', ');
    const pergunta = `Procuro ${feita.nome} ${feita.sobrenome}. Lugar: ${feita.lugar || 'não sei'}. País de origem: ${feita.pais ? PAISES[feita.pais as Pais] : 'não sei'}. Nascimento entre ${feita.de || '?'} e ${feita.ate || '?'}. ` +
      `Pai: ${feita.pai || '?'}. Mãe: ${feita.mae || '?'}. Cônjuge: ${feita.conjuge || '?'}. Municípios com maior concentração do sobrenome hoje: ${locais || 'sem dados'}. Por onde começo?`;
    try { const { resposta } = await api<{ resposta: string }>('orientar', { pergunta }); if (minha === vez.current) setPlano(resposta); } catch (e) { if (minha === vez.current) setErro((e as Error).message); }
    if (minha === vez.current) setEstado('');
  }

  const campo = (k: keyof Consulta, rotulo: string, extra: object = {}) => <input aria-label={rotulo} placeholder={rotulo} name={k} value={c[k]} maxLength={80} onChange={e => setC({ ...c, [k]: e.target.value })} {...extra} />;
  const ano = { inputMode: 'numeric' as const, pattern: '\\d{4}', maxLength: 4, title: 'Quatro algarismos, como 1890', className: 'ano' };
  const extra = (k: keyof Consulta, rotulo: string, a = false) => <label>{rotulo}<input name={k} value={c[k]} {...(a ? { ...ano, className: undefined } : { maxLength: 80 })} onChange={e => setC({ ...c, [k]: e.target.value })} /></label>;
  const paises = <>{(Object.keys(PAISES) as Pais[]).map(p => <option key={p} value={p}>{PAISES[p]}</option>)}</>;
  const contagem = (t: Tipo) => itens.filter(x => x.r.tipo === t || (t === 'cemiterio' && x.r.pessoa?.sepultamento)).length;

  return (<>
    <form className="termo" onSubmit={(e: FormEvent) => { e.preventDefault(); buscar(c); }}>
      <p>Procuro por {campo('nome', 'nome')} da família {campo('sobrenome', 'sobrenome')},
        natural de {campo('lugar', 'cidade ou estado')}, com nascimento entre {campo('de', 'ano', { ...ano, 'aria-label': 'Nascimento a partir do ano' })} e <span className="junto">{campo('ate', 'ano', { ...ano, 'aria-label': 'Nascimento até o ano' })}.</span></p>
      <button className="lacre" disabled={estado === 'buscando'}>{estado === 'buscando' ? 'Buscando' : 'Buscar'}</button>
      <details className="avancada"><summary>Busca avançada: parentes, datas e país</summary><div className="ficha">
        {extra('pai', 'Nome do pai')}{extra('mae', 'Nome da mãe')}{extra('conjuge', 'Nome do cônjuge')}{extra('casamento', 'Ano do casamento', true)}{extra('obito', 'Ano do falecimento', true)}
        {extra('residencia', 'Onde morou')}{extra('sepultamento', 'Onde foi sepultado')}
        <label>País de origem ou de pesquisa<select value={c.pais} onChange={e => setC({ ...c, pais: e.target.value })}><option value="">todos</option>{paises}</select></label>
        <label className="marcar"><input type="checkbox" checked={!!c.grafias} onChange={e => setC({ ...c, grafias: e.target.checked ? '1' : '' })} />Procurar também outras grafias do sobrenome</label></div></details>
    </form>
    {salvas.length > 0 && !feita && <details><summary>Investigações salvas ({salvas.length})</summary><ul>{salvas.map(s => <li key={s.quando}>
      <button className="link" onClick={() => buscar(s.consulta)}>{`${s.consulta.nome} ${s.consulta.sobrenome}`.trim()}{s.consulta.lugar && `, ${s.consulta.lugar}`}</button> {new Date(s.quando).toLocaleDateString('pt-BR')}, {s.total} achados. <button className="link" onClick={() => esquecer(s)}>Esquecer</button></li>)}</ul></details>}
    <p role="status">{estado === 'buscando' && `Folheando os registros… ${eventos.length} fontes verificadas`}</p>
    {erro && <p role="alert" className="err">{erro}</p>}

    {feita && eventos.length > 0 && <>
      <details className="andamento"><summary><span>{eventos.filter(e => e.estado === 'ok').length} fontes consultadas, {eventos.filter(e => e.estado === 'erro').length} sem resposta, {eventos.filter(e => e.estado === 'sem_chave').length} aguardando chave</span></summary>
        <ul>{eventos.map(e => <li key={e.fonte} className={e.estado}>{e.nome}: {ESTADOS[e.estado]}{e.estado === 'ok' && `, ${(e.registros?.length ?? 0) + (e.censo?.length ?? 0)} achados em ${((e.ms ?? 0) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`}</li>)}</ul></details>
      {ocultos > 0 && <p className="nota">{ocultos} resultado(s) oculto(s) porque a pessoa pode estar viva.</p>}
      <div className="filtros">
        <label>O que procurar<select value={tipo} onChange={e => setTipo(e.target.value as Tipo)}><option value="">tudo ({itens.length})</option>{(Object.keys(TIPOS) as Tipo[]).map(t => <option key={t} value={t}>{TIPOS[t]} ({contagem(t)})</option>)}</select></label>
        <label>País<select value={pais} onChange={e => setPais(e.target.value as Pais)}><option value="">todos</option>{paises}</select></label>
        <label>Fonte<select value={fonte} onChange={e => setFonte(e.target.value)}><option value="">todas</option>{eventos.filter(e => e.registros?.length).map(e => <option key={e.fonte} value={e.fonte}>{e.nome}</option>)}</select></label>
        <label>Correspondência<select value={nivel} onChange={e => setNivel(e.target.value as Nivel)}><option value="">sem incompatíveis</option><option value="forte">só forte</option><option value="possivel">possível ou forte</option><option value="incompativel">mostrar tudo</option></select></label>
      </div>
      <div className="acoes"><button onClick={salvar}>Salvar investigação</button></div>

      {(variantes.length > 0 || outrosNomes.length > 0) && <Assento margem="Outras grafias"><p>Hipóteses para pesquisar. Grafia parecida não prova parentesco.</p>
        <p className="grafias">{variantes.map(v => <button key={v.grafia} title={v.motivo} onClick={() => buscar({ ...feita, sobrenome: v.grafia })}>{v.grafia}<small>{v.motivo}</small></button>)}</p>
        {outrosNomes.length > 0 && <p>Em outras línguas, {feita.nome.split(' ')[0]} pode aparecer como {outrosNomes.join(', ')}.</p>}</Assento>}
      {pares.mesmaPessoa.length > 0 && <Assento margem="Podem ser a mesma pessoa"><p>Registros de fontes diferentes que combinam entre si:</p><Pares l={pares.mesmaPessoa} /></Assento>}
      {pares.homonimos.length > 0 && <Assento margem="Homônimos prováveis"><p>Mesmo nome, mas com dados que se contradizem:</p><Pares l={pares.homonimos} /></Assento>}
      {censo.length > 0 && !tipo && <Assento margem="Censo de 2022">{censo.map(x => <Recenseado key={x.tipo + x.nome} c={x} />)}</Assento>}
      <Assento margem="Achados">{visiveis.length ? <ul className="achados">{visiveis.map(x => <Item key={x.r.fonte + x.r.url} {...x} pessoas={pessoas} anotar={anotar} juntar={juntar} />)}</ul>
        : <p>{estado === 'buscando' ? 'Aguardando as fontes…' : 'Nada com estes filtros. Tente outra grafia, menos campos ou os acervos abaixo.'}</p>}</Assento>
      <Assento margem="Análise das IAs"><p>As IAs leem os achados acima, dizem quais podem ser de quem você procura e sugerem as próximas buscas.</p>
        <Analise key={JSON.stringify(feita)} alvo={alvo!} pronto={estado !== 'buscando'} procurar={procurar} itens={visiveis.slice(0, 25).map(({ r }) => ({ titulo: r.titulo, data: r.data, local: r.local, texto: [r.resumo, fatos(r.pessoa)].filter(Boolean).join('. '), fonte: r.instituicao, url: r.url }))} /></Assento>
      <Assento margem="Outros acervos"><p>Estes não permitem consulta automática. Abrem em outra aba.</p>
        <ul>{acervos.map(a => <li key={a.nome}><a href={typeof a.url === 'string' ? a.url : a.url(feita)} target="_blank" rel="noreferrer">{a.nome}</a>{typeof a.url !== 'string' && ' (já preenchido)'}{a.acesso && a.acesso !== 'livre' && ` (${a.acesso})`}<p>{a.nota}</p></li>)}</ul></Assento>
      <Assento margem="Próximos passos">{plano ? <><p className="escrito">{plano}</p><p className="nota">{NATUREZAS.hipotese}.</p></> : <><p>A IA sugere onde procurar a partir do que você preencheu.</p>
        <button onClick={orientar} disabled={estado !== ''}>{estado === 'orientando' ? 'Escrevendo…' : 'Sugerir caminho'}</button></>}</Assento>
      <Assento margem="Critérios"><details><summary>Ajustar os pesos da comparação</summary><p>Os pontos ordenam os achados. Não são probabilidade de parentesco.</p><div className="ficha">
        {(Object.keys(PESOS) as (keyof Pesos)[]).map(k => <label key={k}>{ROTULO_PESO[k]}: {pesos[k]}<input type="range" min={0} max={50} value={pesos[k]} onChange={e => pesar(k, +e.target.value)} /></label>)}</div>
        <button className="link" onClick={() => { setPesos(PESOS); cacheSet('pesos', PESOS).catch(() => {}); }}>Voltar ao padrão</button></details></Assento>
    </>}
  </>);
}
