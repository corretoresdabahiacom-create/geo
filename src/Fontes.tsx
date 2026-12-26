import { type FormEvent, useEffect, useState } from 'react';
import { api } from './api';
import { DIREITOS, type EstadoFonte, PAISES } from './tipos';

type Vigia = { sessoes: { criada: string; expira: string; aparelho: string }[]; auditoria: { quando: string; origem: string; acao: string; detalhe?: string }[]; pedidos: { protocolo: string; quando: string; prazo: string; tipo: keyof typeof DIREITOS; contato: string; mensagem: string; situacao: string }[] };
const ACAO: Record<string, string> = { tentativa: 'tentativa de entrada', entrou: 'entrada aceita', sair: 'saída', sair_de_todas: 'encerrou todas as sessões', ajustar: 'ajuste', testar: 'teste', encerrar_pedido: 'pedido de titular encerrado' };

type Saude = 'boa' | 'instavel' | 'parada' | 'sem_teste' | 'sem_chave' | 'desligada';
const SAUDE: Record<Saude, string> = { boa: 'Funcionando', instavel: 'Instável', parada: 'Sem resposta', sem_teste: 'Ainda não testada', sem_chave: 'Aguarda chave', desligada: 'Desligada' };
/** Só chamada real define a saúde: chave cadastrada, sozinha, fica como "ainda não testada". */
const saude = (f: EstadoFonte): Saude => !f.ativa ? 'desligada' : !f.temChave ? 'sem_chave' : !f.chamadas ? 'sem_teste' : !f.ultimoOk || (f.ultimoErro && f.ultimoErro > f.ultimoOk && f.erros / f.chamadas > .5) ? 'parada' : f.erros / f.chamadas > .2 ? 'instavel' : 'boa';
const quando = (d?: string) => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';

export function Fontes() {
  const [fontes, setFontes] = useState<EstadoFonte[]>([]), [admin, setAdmin] = useState(false), [senha, setSenha] = useState(''), [codigo, setCodigo] = useState(''), [vigia, setVigia] = useState<Vigia | null>(null), [erro, setErro] = useState(''), [teste, setTeste] = useState<Record<string, string>>({});
  const carregar = () => api<{ admin: boolean; fontes: EstadoFonte[] }>('fontes').then(d => { setFontes(d.fontes.sort((a, b) => b.prioridade - a.prioridade)); setAdmin(d.admin); setErro(''); if (d.admin) api<Vigia>('admin', { acao: 'vigiar' }).then(setVigia).catch(() => {}); else setVigia(null); }).catch(e => setErro(e.message));
  useEffect(() => { carregar(); }, []);
  async function entrar(e: FormEvent) { e.preventDefault(); setErro(''); try { await api('entrar', { senha, codigo }); setSenha(''); await carregar(); } catch (x) { setErro((x as Error).message); } setCodigo(''); }
  const agir = (corpo: object) => api('admin', corpo).then(carregar).catch(e => setErro(e.message));
  async function testar(f: EstadoFonte) {
    setTeste(t => ({ ...t, [f.id]: 'Testando…' }));
    try { const r = await api<{ ok: boolean; ms: number; erro?: string; achados?: number }>('admin', { acao: 'testar', fonte: f.id }); setTeste(t => ({ ...t, [f.id]: r.ok ? `Respondeu em ${r.ms} ms${r.achados !== undefined ? `, ${r.achados} achados` : ''}` : `Falhou: ${r.erro}` })); } catch (e) { setTeste(t => ({ ...t, [f.id]: (e as Error).message })); }
  }
  async function testarTodas() { for (const f of fontes.filter(f => f.temChave)) await testar(f); await carregar(); }
  const ajustar = (f: EstadoFonte, x: Partial<EstadoFonte>) => { const n = { ...f, ...x }; api('admin', { acao: 'ajustar', fonte: f.id, ativa: n.ativa, prioridade: n.prioridade }).then(carregar).catch(e => setErro(e.message)); };
  const IA = ['workersai', 'claude'];
  return (<section>
    <h2>Fontes consultadas</h2>
    <p>A situação vem das buscas reais dos últimos sete dias.</p>
    {erro && <p role="alert" className="err">{erro}</p>}
    {admin && <div className="acoes"><button onClick={testarTodas}>Testar todas</button><button className="link" onClick={() => agir({ acao: 'sair' })}>Sair do painel</button></div>}
    {vigia && <><details open={vigia.pedidos.some(p => p.situacao !== 'encerrado')}><summary>Pedidos de titulares de dados ({vigia.pedidos.filter(p => p.situacao !== 'encerrado').length} em aberto)</summary><ul>{vigia.pedidos.map(p => <li key={p.protocolo}><b>{p.protocolo}</b>, {DIREITOS[p.tipo]}. Recebido em {quando(p.quando)}, responder até {new Date(`${p.prazo}T12:00`).toLocaleDateString('pt-BR')}. {p.contato}<p className="escrito">{p.mensagem}</p>{p.situacao === 'encerrado' ? <p className="nota">Encerrado</p> : <button className="link" onClick={() => agir({ acao: 'encerrar_pedido', protocolo: p.protocolo })}>Já respondi, encerrar</button>}</li>)}</ul></details>
      <details><summary>Sessões e auditoria</summary><ul>{vigia.sessoes.map(s => <li key={s.criada}>{s.aparelho}, desde {quando(s.criada)}, até {quando(s.expira)}</li>)}</ul><button className="link" onClick={() => agir({ acao: 'sair_de_todas' })}>Encerrar todas as sessões</button>
        <ul>{vigia.auditoria.map((a, i) => <li key={i}>{quando(a.quando)}: {ACAO[a.acao] ?? a.acao}{a.detalhe && ` (${a.detalhe})`}, origem {a.origem.slice(0, 6)}</li>)}</ul></details></>}
    <ul className="fontes">{fontes.map(f => { const s = saude(f); return (<li key={f.id}><h3>{f.nome} <span className={`selo ${s === 'boa' ? 'forte' : s === 'instavel' ? 'possivel' : s === 'parada' ? 'incompativel' : 'fraca'}`}>{SAUDE[s]}</span></h3>
      <p>{f.dados}. {f.instituicao}{f.paises.length ? ` (${f.paises.map(p => PAISES[p]).join(', ')})` : ''}. <a href={f.docs} target="_blank" rel="noreferrer">Documentação</a></p>
      {f.chamadas > 0 && <p className="nota">{f.chamadas} consultas, {f.erros} erros, {f.ms.toLocaleString('pt-BR')} ms em média. Última resposta: {quando(f.ultimoOk)}.</p>}
      {admin && <><p className="nota">Limite: {f.limite}.{f.segredo && ` Chave ${f.temChave ? 'cadastrada' : 'ausente'}: ${f.segredo}.`}{f.mensagem && ` Último erro em ${quando(f.ultimoErro)}: ${f.mensagem}.`}{f.entrada > 0 && ` Tokens: ${f.entrada.toLocaleString('pt-BR')} de entrada, ${f.saida.toLocaleString('pt-BR')} de saída.`}
        {f.id === 'claude' && f.entrada > 0 && ` Custo estimado no Haiku 5.5: US$ ${((f.entrada * .1 + f.saida * .5) / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 4 })}.`}</p>
        <div className="acoes"><button className="link" onClick={() => testar(f)}>Testar conexão</button>{!IA.includes(f.id) && <><label className="marcar"><input type="checkbox" checked={f.ativa} onChange={e => ajustar(f, { ativa: e.target.checked })} />Ligada</label>
          <label className="marcar">Prioridade <select value={f.prioridade} onChange={e => ajustar(f, { prioridade: +e.target.value })}>{[3, 2, 1, 0, -1, -2, -3].map(n => <option key={n} value={n}>{n}</option>)}</select></label></>}<span role="status">{teste[f.id]}</span></div></>}</li>); })}</ul>
    {!admin && <form className="card" onSubmit={entrar}><h3>Painel de administração</h3><label>Senha do painel<input type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required /></label><label>Código do autenticador<input inputMode="numeric" autoComplete="one-time-code" pattern="\d{3} ?\d{3}" maxLength={7} title="Seis algarismos do aplicativo autenticador" value={codigo} onChange={e => setCodigo(e.target.value)} required /></label><button>Entrar</button></form>}
  </section>);
}
