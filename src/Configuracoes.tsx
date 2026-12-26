import { type FormEvent, useEffect, useState } from 'react';
import { api } from './api';
import { EntrarPainel } from './EntrarPainel';
import { type EstadoIa, type Ia, IAS, type IdIa } from './ias';

type Tema = { estilo: string; modo: string };
declare global { interface Window { tema: { ler(): Tema; gravar(t: Tema): void } } }
const ESTILOS = { pergaminho: ['Pergaminho', 'Papel antigo e letra de escrivão'], cartorio: ['Cartório', 'Livro pautado, margem vermelha e letra de máquina'], azulejo: ['Azulejo', 'Azul e branco dos painéis portugueses'], leitura: ['Leitura fácil', 'Sem enfeites, com letra feita para baixa visão'] };
const MODOS = { claro: 'Claro', escuro: 'Escuro', auto: 'Igual ao aparelho' };

function Aparencia() {
  const [t, setT] = useState(() => window.tema.ler());
  const mudar = (x: Partial<Tema>) => { const n = { ...t, ...x }; setT(n); window.tema.gravar(n); };
  return (<><h3>Aparência</h3>
    <fieldset className="opcoes"><legend>Estilo</legend>{Object.entries(ESTILOS).map(([k, [nome, nota]]) => <label key={k} className="opcao"><input type="radio" name="estilo" checked={t.estilo === k} onChange={() => mudar({ estilo: k })} /><span className="amostra" data-estilo={k} data-modo={document.documentElement.dataset.modo} aria-hidden="true">Aa</span><span>{nome}<small>{nota}</small></span></label>)}</fieldset>
    <fieldset className="opcoes"><legend>Modo</legend>{Object.entries(MODOS).map(([k, nome]) => <label key={k} className="marcar"><input type="radio" name="modo" checked={t.modo === k} onChange={() => mudar({ modo: k })} />{nome}</label>)}</fieldset></>);
}

type Resposta = { ok: boolean; erro?: string; modelo?: string; modelos?: string[]; ms?: number };
function CartaoIa({ id, ia, atual, mudou }: { id: IdIa; ia: Ia; atual?: EstadoIa; mudou: () => unknown }) {
  const [chave, setChave] = useState(''), [modelo, setModelo] = useState(atual?.modelo ?? ''), [teto, setTeto] = useState(String(atual?.teto ?? 50)), [modelos, setModelos] = useState<string[]>([]), [msg, setMsg] = useState(''), [ocupado, setOcupado] = useState(false);
  async function guardar(x: object) {
    setOcupado(true); setMsg('Chamando a IA de verdade para testar…');
    try { const r = await api<Resposta>('admin', { acao: 'ia_guardar', id, ...x }); if (r.modelos?.length) setModelos(r.modelos); if (r.modelo) setModelo(r.modelo); setMsg(r.ok ? `Funcionando. Respondeu em ${r.ms} ms com ${r.modelo}.` : r.erro!); if (r.ok) setChave(''); await mudou(); } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  }
  return (<form className="card" onSubmit={(e: FormEvent) => { e.preventDefault(); guardar({ chave, modelo, teto: +teto }); }}>
    <h4>{ia.nome} {atual ? <span className={`selo ${!atual.ativa ? 'fraca' : atual.mensagem && atual.erros >= atual.hoje ? 'incompativel' : 'forte'}`}>{atual.ativa ? 'Ligada' : 'Desligada'}, chave final {atual.final}</span> : <span className="selo fraca">Sem chave</span>}</h4>
    <p className="nota">{ia.empresa}. {ia.aviso} <a href={ia.chaves} target="_blank" rel="noreferrer">Criar chave</a></p>
    <div className="ficha"><label>{atual ? 'Trocar a chave' : 'Chave'}<input type="password" autoComplete="off" spellCheck={false} value={chave} onChange={e => setChave(e.target.value)} required={!atual} /></label>
      {atual && <label>Modelo<input list={`modelos-${id}`} value={modelo} onChange={e => setModelo(e.target.value)} /><datalist id={`modelos-${id}`}>{modelos.map(m => <option key={m} value={m} />)}</datalist></label>}
      <label>Máximo de usos por dia<input type="number" min={1} max={1000} value={teto} onChange={e => setTeto(e.target.value)} /></label></div>
    {atual && <p className="nota">Hoje: {atual.hoje} usos, {atual.erros} erros, {(atual.entrada + atual.saida).toLocaleString('pt-BR')} tokens.{atual.mensagem && ` Último erro: ${atual.mensagem}.`}</p>}
    <div className="acoes"><button disabled={ocupado}>{atual ? 'Salvar e testar' : 'Guardar e testar'}</button>
      {atual && <><button type="button" className="link" disabled={ocupado} onClick={() => guardar({ ativa: !atual.ativa })}>{atual.ativa ? 'Desligar' : 'Ligar'}</button><button type="button" className="link" onClick={() => { if (confirm(`Apagar a chave do ${ia.nome}?`)) api('admin', { acao: 'ia_apagar', id }).then(() => { setMsg(''); return mudou(); }).catch(e => setMsg(e.message)); }}>Apagar chave</button></>}</div>
    <p role="status" className="aviso-linha">{msg}</p></form>);
}

function Inteligencias() {
  const [admin, setAdmin] = useState<boolean | null>(null), [d, setD] = useState<{ cofre: boolean; ias: EstadoIa[] }>({ cofre: true, ias: [] }), [erro, setErro] = useState('');
  const carregar = () => api<{ admin: boolean }>('fontes').then(async r => { if (r.admin) setD(await api('admin', { acao: 'ias' })); setAdmin(r.admin); setErro(''); }).catch(e => setErro(e.message));
  useEffect(() => { carregar(); }, []);
  return (<>{erro && <p role="alert" className="err">{erro}</p>}
    {admin === false && <EntrarPainel entrou={carregar} />}
    <h3>Inteligências artificiais</h3>
    <p>Com as chaves cadastradas, o ChatGPT trabalha primeiro, depois o Gemini e as outras, cada um sem ver a resposta do outro. O Claude recebe todas, volta aos registros e confere. Isso vale para a análise dos achados, a prova da ligação e a leitura de documentos.</p>
    <p className="nota">As chaves ficam cifradas no servidor e nunca voltam para a tela. Só atendem quem entra no painel: os visitantes continuam com a IA gratuita e não gastam o seu crédito. Nomes e documentos enviados são processados por cada empresa ligada.</p>
    {admin && !d.cofre && <p className="err">O cofre das chaves ainda não foi criado. No PowerShell, na pasta do projeto, rode npm.cmd run painel.</p>}
    {admin && (Object.entries(IAS) as [IdIa, Ia][]).map(([id, ia]) => <CartaoIa key={id} id={id} ia={ia} atual={d.ias.find(x => x.id === id)} mudou={carregar} />)}</>);
}

export const Configuracoes = () => <section><h2>Configurações</h2><Inteligencias /><Aparencia /></section>;
