import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, sendEmailVerification, signOut, deleteUser, User } from 'firebase/auth';
import { auth } from './firebase';
import { createPersonalOrg, listOrgs, Org } from './orgs';
import { usage, LIMITS } from './quota';
import { Team, VerifyBanner, Incoming } from './Team';

function AuthForm() {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setMsg('');
    try {
      if (mode === 'login') await signInWithEmailAndPassword(auth, email, pw);
      else if (mode === 'register') {
        const c = await createUserWithEmailAndPassword(auth, email, pw);
        await createPersonalOrg(c.user.uid, c.user.email!, 'Minha organização'); // as regras comparam com o e-mail do token
        await sendEmailVerification(c.user);
        location.reload(); // o painel abriu antes de a organização existir
      } else { await sendPasswordResetEmail(auth, email); setMsg('Se o e-mail existir, enviamos o link de recuperação.'); }
    } catch (x) { setErr((x as Error).message); }
  }
  return (<section><h2>Conta</h2><p>A busca, a leitura e a árvore funcionam sem conta. Ela serve para organizações, convites e equipe.</p>
    <form className="card" onSubmit={submit}>
      <input type="email" aria-label="E-mail" autoComplete="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required />
      {mode !== 'reset' && <input type="password" aria-label="Senha" placeholder="Senha (mín. 6)" value={pw} onChange={e => setPw(e.target.value)} minLength={6} required />}
      <button>{mode === 'login' ? 'Entrar' : mode === 'register' ? 'Criar conta' : 'Recuperar senha'}</button>
      {err && <p className="err">{err}</p>}{msg && <p>{msg}</p>}
      <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Criar conta' : 'Já tenho conta'}</button>
      <button type="button" className="link" onClick={() => setMode('reset')}>Esqueci a senha</button>
    </form></section>);
}

function Dashboard({ user }: { user: User }) {
  const [orgs, setOrgs] = useState<Org[]>([]); const [cached, setCached] = useState(false);
  const [u, setU] = useState({ reads: 0, writes: 0 });
  useEffect(() => { listOrgs(user.uid).then(r => { setOrgs(r.orgs); setCached(r.fromCache); }).catch(() => {}); usage().then(setU); }, [user.uid]);
  async function remove() {
    if (confirm('Excluir sua conta? Esta ação é permanente.')) { try { await deleteUser(user); } catch { alert('Faça login novamente e repita.'); } }
  }
  return (<section><h2>Painel</h2><p className="muted">{user.email}</p>
    <div className="card"><b>Organizações</b>{cached && <p className="muted">Dados do cache local.</p>}
      {orgs.length === 0 ? <p className="muted">Nenhuma organização.</p> : orgs.map(o => <p key={o.id}>{o.name} <span className="muted">({o.role})</span></p>)}</div>
    {!user.emailVerified && <VerifyBanner user={user} />}
    {user.emailVerified && <Incoming user={user} onAccepted={() => listOrgs(user.uid).then(r => setOrgs(r.orgs))} />}
    {orgs.map(o => <Team key={o.id} org={o} user={user} />)}
    <div className="card"><b>Consumo local hoje</b><p>Leituras: {u.reads}/{LIMITS.reads} · Gravações: {u.writes}/{LIMITS.writes}</p></div>
    <button onClick={() => signOut(auth)}>Sair</button>
    <button className="link" onClick={remove}>Excluir conta</button></section>);
}

export default function Conta() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (user === undefined) return <p>Carregando…</p>;
  return user ? <Dashboard user={user} /> : <AuthForm />;
}
