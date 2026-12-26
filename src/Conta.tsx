import { type FormEvent, useEffect, useState } from 'react';
import { createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, updatePassword, type User } from 'firebase/auth';
import { cacheSet } from './cache';
import { auth } from './firebase';
import { apagarDadosDaConta, createPersonalOrg, listOrgs, type Org } from './orgs';
import { LIMITS, usage } from './quota';
import { mensagemDaConta, MINIMO, problemaDaSenha } from './senha';
import { Incoming, Team, VerifyBanner } from './Team';

const SESSAO = 30 * 864e5; // o mesmo prazo de firestore.rules

function AuthForm() {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [aceito, setAceito] = useState(false);
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [ocupado, setOcupado] = useState(false);
  const trocar = (m: typeof mode) => { setMode(m); setErr(''); setMsg(''); setPw(''); };
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg(''); setOcupado(true);
    try {
      if (mode === 'login') await signInWithEmailAndPassword(auth, email, pw);
      else if (mode === 'register') {
        const p = await problemaDaSenha(pw, email); if (p) throw new Error(p);
        const c = await createUserWithEmailAndPassword(auth, email, pw);
        // Sem a organização a conta ficaria pela metade: desfaz e avisa.
        try { await createPersonalOrg(c.user.uid, c.user.email!, 'Minha organização'); } catch (x) { await deleteUser(c.user).catch(() => {}); throw x; } // as regras comparam com o e-mail do token
        await sendEmailVerification(c.user);
        location.reload(); // o painel abriu antes de a organização existir
      } else { await sendPasswordResetEmail(auth, email).catch(x => { if (x.code !== 'auth/user-not-found') throw x; }); setMsg('Se houver conta com este e-mail, enviamos o link de recuperação.'); }
    } catch (x) { setErr(mensagemDaConta(x)); }
    setOcupado(false);
  }
  return (<section><h2>Conta</h2><p>A busca, a leitura e a árvore funcionam sem conta. Ela serve para organizações, convites e equipe.</p>
    <form className="card" onSubmit={submit}>
      <label>E-mail<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} required /></label>
      {mode !== 'reset' && <label>Senha{mode === 'register' && ` (${MINIMO} caracteres ou mais)`}<input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={pw} onChange={e => setPw(e.target.value)} minLength={mode === 'register' ? MINIMO : 6} required /></label>}
      {mode === 'register' && <label className="marcar"><input type="checkbox" checked={aceito} onChange={e => setAceito(e.target.checked)} required />Tenho 18 anos ou mais e li os Termos de uso e a Política de privacidade, no rodapé.</label>}
      <button disabled={ocupado}>{mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta' : 'Recuperar senha'}</button>
      {err && <p role="alert" className="err">{err}</p>}{msg && <p role="status">{msg}</p>}
      <button type="button" className="link" onClick={() => trocar(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Criar conta' : 'Já tenho conta'}</button>
      {mode !== 'reset' && <button type="button" className="link" onClick={() => trocar('reset')}>Esqueci a senha</button>}
    </form></section>);
}

/** Trocar a senha e excluir a conta pedem a senha atual: sessão aberta não basta. */
function Seguranca({ user, orgs }: { user: User; orgs: Org[] }) {
  const [atual, setAtual] = useState(''), [nova, setNova] = useState(''), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const confirmar = () => reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, atual));
  async function trocar(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg('');
    try { const p = await problemaDaSenha(nova, user.email!); if (p) throw new Error(p); await confirmar(); await updatePassword(user, nova); setMsg('Senha trocada. Os outros aparelhos perdem o acesso em até uma hora.'); setAtual(''); setNova(''); } catch (x) { setErr(mensagemDaConta(x)); }
  }
  async function excluir() {
    setErr(''); setMsg(''); if (!atual) return setErr('Digite a senha atual para excluir a conta.');
    const minhas = orgs.filter(o => o.role === 'owner').map(o => o.name).join(', ');
    if (!confirm(`Excluir sua conta para sempre?${minhas ? ` Estas organizações serão apagadas para todos os membros: ${minhas}.` : ''} A árvore deste navegador não é apagada.`)) return;
    try { await confirmar(); await apagarDadosDaConta(user.uid, user.email!, user.emailVerified); await cacheSet(`orgs:${user.uid}`, []); await deleteUser(user); } catch (x) { setErr(mensagemDaConta(x)); }
  }
  return (<form className="card" onSubmit={trocar}><h3>Segurança</h3><p className="muted">Último acesso com senha: {new Date(user.metadata.lastSignInTime ?? '').toLocaleString('pt-BR')}. Não reconhece? Troque a senha: isso encerra as sessões nos outros aparelhos.</p>
    <label>Senha atual<input type="password" autoComplete="current-password" value={atual} onChange={e => setAtual(e.target.value)} required /></label>
    <label>Senha nova ({MINIMO} caracteres ou mais)<input type="password" autoComplete="new-password" minLength={MINIMO} value={nova} onChange={e => setNova(e.target.value)} required /></label>
    {err && <p role="alert" className="err">{err}</p>}{msg && <p role="status">{msg}</p>}
    <button>Trocar senha</button> <button type="button" className="link" onClick={excluir}>Excluir conta</button></form>);
}

function Dashboard({ user }: { user: User }) {
  const [orgs, setOrgs] = useState<Org[]>([]), [cached, setCached] = useState(false), [erro, setErro] = useState('');
  const [u, setU] = useState({ reads: 0, writes: 0 });
  useEffect(() => { listOrgs(user.uid).then(r => { setOrgs(r.orgs); setCached(r.fromCache); }).catch(x => setErro(mensagemDaConta(x))); usage().then(setU); }, [user.uid]);
  return (<section><h2>Painel</h2><p className="muted">{user.email}</p>{erro && <p role="alert" className="err">{erro}</p>}
    <div className="card"><b>Organizações</b>{cached && <p className="muted">Dados guardados neste aparelho.</p>}
      {orgs.length === 0 ? <p className="muted">Nenhuma organização.</p> : orgs.map(o => <p key={o.id}>{o.name} <span className="muted">({o.role})</span></p>)}</div>
    {!user.emailVerified && <VerifyBanner user={user} />}
    {user.emailVerified && <Incoming user={user} onAccepted={() => listOrgs(user.uid).then(r => setOrgs(r.orgs))} />}
    {orgs.map(o => <Team key={o.id} org={o} user={user} />)}
    <div className="card"><b>Consumo local hoje</b><p>Leituras: {u.reads}/{LIMITS.reads} · Gravações: {u.writes}/{LIMITS.writes}</p></div>
    <button onClick={() => cacheSet(`orgs:${user.uid}`, []).catch(() => {}).then(() => signOut(auth))}>Sair</button>
    <Seguranca user={user} orgs={orgs} /></section>);
}

export default function Conta() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, async u => {
    const t = u && await u.getIdTokenResult().catch(() => null);
    if (t && Date.now() - Date.parse(t.authTime) > SESSAO) await signOut(auth); else setUser(u);
  }), []);
  if (user === undefined) return <p>Carregando…</p>;
  return user ? <Dashboard user={user} /> : <AuthForm />;
}
