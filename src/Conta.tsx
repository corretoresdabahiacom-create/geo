import { type FormEvent, useEffect, useState } from 'react';
import { deleteUser, multiFactor, signOut, updatePassword, type User } from 'firebase/auth';
import { cacheSet } from './cache';
import { auth } from './firebase';
import { Codigo } from './Codigo';
import { confirmarIdentidade } from './fator';
import { apagarDadosDaConta, listOrgs, type Org } from './orgs';
import { LIMITS, usage } from './quota';
import { mensagemDaConta, MINIMO, problemaDaSenha } from './senha';
import { Incoming, Team } from './Team';

function Seguranca({ user, orgs }: { user: User; orgs: Org[] }) {
  const [atual, setAtual] = useState(''), [codigo, setCodigo] = useState(''), [nova, setNova] = useState(''), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const fator = multiFactor(user).enrolledFactors[0], confirmar = () => confirmarIdentidade(user, atual, codigo).finally(() => setCodigo(''));
  async function trocar(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg('');
    try { const p = await problemaDaSenha(nova, user.email!); if (p) throw new Error(p); await confirmar(); await updatePassword(user, nova); setMsg('Senha trocada. Os outros aparelhos perdem o acesso em até uma hora.'); setAtual(''); setNova(''); } catch (x) { setErr(mensagemDaConta(x)); }
  }
  async function trocarAutenticador() {
    setErr(''); setMsg(''); if (!atual) return setErr('Digite a senha atual e o código do autenticador de hoje.');
    if (!confirm('Desligar este autenticador? Em seguida o site mostra um QR Code novo.')) return;
    // Ao tirar o fator, o Firebase pode encerrar a sessão: nos dois casos, recarregar leva à tela certa.
    try { await confirmar(); await multiFactor(user).unenroll(fator).catch(x => { if (x.code !== 'auth/user-token-expired') throw x; }); location.reload(); } catch (x) { setErr(mensagemDaConta(x)); }
  }
  async function excluir() {
    setErr(''); setMsg(''); if (!atual) return setErr('Digite a senha atual para excluir a conta.');
    const minhas = orgs.filter(o => o.role === 'owner').map(o => o.name).join(', ');
    if (!confirm(`Excluir sua conta para sempre?${minhas ? ` Estas organizações serão apagadas para todos os membros: ${minhas}.` : ''} A árvore deste navegador não é apagada.`)) return;
    try { await confirmar(); await apagarDadosDaConta(user.uid, user.email!, user.emailVerified); await cacheSet(`orgs:${user.uid}`, []); await deleteUser(user); } catch (x) { setErr(mensagemDaConta(x)); }
  }
  return (<form className="card" onSubmit={trocar}><h3>Segurança</h3><p className="muted">Último acesso com senha: {new Date(user.metadata.lastSignInTime ?? '').toLocaleString('pt-BR')}. Não reconhece? Troque a senha: isso encerra as sessões nos outros aparelhos.</p>
    <label>Senha atual<input type="password" autoComplete="current-password" value={atual} onChange={e => setAtual(e.target.value)} required /></label>
    {fator ? <Codigo valor={codigo} mudar={setCodigo} obrigatorio={false} /> : <p className="nota">O autenticador ainda não está ligado nesta conta.</p>}
    <label>Senha nova ({MINIMO} caracteres ou mais)<input type="password" autoComplete="new-password" minLength={MINIMO} value={nova} onChange={e => setNova(e.target.value)} required /></label>
    {err && <p role="alert" className="err">{err}</p>}{msg && <p role="status">{msg}</p>}
    <button>Trocar senha</button> {fator && <button type="button" className="link" onClick={trocarAutenticador}>Trocar de autenticador</button>} <button type="button" className="link" onClick={excluir}>Excluir conta</button></form>);
}

function Dashboard({ user }: { user: User }) {
  const [orgs, setOrgs] = useState<Org[]>([]), [cached, setCached] = useState(false), [erro, setErro] = useState('');
  const [u, setU] = useState({ reads: 0, writes: 0 });
  useEffect(() => { listOrgs(user.uid).then(r => { setOrgs(r.orgs); setCached(r.fromCache); }).catch(x => setErro(mensagemDaConta(x))); usage().then(setU); }, [user.uid]);
  return (<section><h2>Painel</h2><p className="muted">{user.email}</p>{erro && <p role="alert" className="err">{erro}</p>}
    <div className="card"><b>Organizações</b>{cached && <p className="muted">Dados guardados neste aparelho.</p>}
      {orgs.length === 0 ? <p className="muted">Nenhuma organização.</p> : orgs.map(o => <p key={o.id}>{o.name} <span className="muted">({o.role})</span></p>)}</div>
    <Incoming user={user} onAccepted={() => listOrgs(user.uid).then(r => setOrgs(r.orgs))} />
    {orgs.map(o => <Team key={o.id} org={o} user={user} />)}
    <div className="card"><b>Consumo local hoje</b><p>Leituras: {u.reads}/{LIMITS.reads} · Gravações: {u.writes}/{LIMITS.writes}</p></div>
    <button onClick={() => cacheSet(`orgs:${user.uid}`, []).catch(() => {}).then(() => signOut(auth))}>Sair</button>
    <Seguranca user={user} orgs={orgs} /></section>);
}

export default function Conta() { const user = auth.currentUser; return user && <Dashboard user={user} />; }
