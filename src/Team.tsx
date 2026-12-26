import { useEffect, useState } from 'react';
import { User, sendEmailVerification } from 'firebase/auth';
import type { Org } from './orgs';
import { mensagemDaConta } from './senha';
import { Invite, Member, Role, acceptInvite, inviteMember, listMembers, listMyInvites, listOrgInvites,
  removeMember, revokeInvite, setRole } from './members';

export function VerifyBanner({ user }: { user: User }) {
  const [m, setM] = useState('');
  return (<div className="card"><b>Confirme seu e-mail</b>
    <p className="muted">Necessário para aceitar convites.</p>
    <button onClick={() => sendEmailVerification(user).then(() => setM('E-mail reenviado.'), x => setM(mensagemDaConta(x)))}>Reenviar e-mail</button>
    <button onClick={async () => { await user.reload(); await user.getIdToken(true); location.reload(); }}>Já confirmei</button>
    {m && <p className="muted">{m}</p>}</div>);
}

export function Team({ org, user }: { org: Org; user: User }) {
  const canManage = org.role === 'owner' || org.role === 'admin';
  const [members, setMembers] = useState<Member[]>([]); const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState(''); const [role, setR] = useState<Role>('viewer'); const [err, setErr] = useState('');
  const load = () => {
    listMembers(org.id).then(setMembers).catch(x => setErr(mensagemDaConta(x)));
    if (canManage) listOrgInvites(org.id).then(setInvites).catch(() => {});
  };
  useEffect(() => { load() }, [org.id]);
  const run = (f: () => Promise<unknown>) => async () => { setErr(''); try { await f(); load(); } catch (x) { setErr(mensagemDaConta(x)); } };
  return (<div className="card"><b>Equipe — {org.name}</b>
    {err && <p className="err">{err}</p>}
    {members.map(m => (<p key={m.id}>{m.email} <span className="muted">({m.role})</span>
      {org.role === 'owner' && m.role !== 'owner' && <select aria-label={`Papel de ${m.email}`} value={m.role} onChange={e => run(() => setRole(m, e.target.value as Role))()}>
        <option value="admin">admin</option><option value="editor">editor</option><option value="viewer">viewer</option></select>}
      {m.role !== 'owner' && (org.role === 'owner' || (org.role === 'admin' && m.role !== 'admin') || m.uid === user.uid) &&
        <button className="link" onClick={run(() => removeMember(m))}>{m.uid === user.uid ? 'Sair' : 'Remover'}</button>}</p>))}
    {canManage && <>
      <p className="muted">Convites pendentes (validade 7 dias)</p>
      {invites.map(i => <p key={i.id}>{i.email} ({i.role}) <button className="link" onClick={run(() => revokeInvite(i.id))}>Revogar</button></p>)}
      <input type="email" aria-label="E-mail do convidado" placeholder="E-mail do convidado" value={email} onChange={e => setEmail(e.target.value)} />
      <select aria-label="Papel do convidado" value={role} onChange={e => setR(e.target.value as Role)}>
        <option value="viewer">viewer (só leitura)</option><option value="editor">editor</option>
        {org.role === 'owner' && <option value="admin">admin</option>}</select>
      <button onClick={run(async () => { await inviteMember(org.id, user.uid, email, role); setEmail(''); })}>Convidar</button></>}
  </div>);
}

export function Incoming({ user, onAccepted }: { user: User; onAccepted: () => void }) {
  const [list, setList] = useState<Invite[]>([]); const [err, setErr] = useState('');
  useEffect(() => { if (user.email && user.emailVerified) listMyInvites(user.email).then(setList).catch(() => {}); }, [user.uid]);
  if (!list.length) return null;
  return (<div className="card"><b>Convites recebidos</b>{err && <p className="err">{err}</p>}
    {list.filter(i => i.expiresAt > new Date()).map(i => (<p key={i.id}>Papel: {i.role}{' '}
      <button onClick={async () => { try { await acceptInvite(i, user.uid, user.email!); onAccepted(); setList(l => l.filter(x => x.id !== i.id)); } catch (x) { setErr(mensagemDaConta(x)); } }}>Aceitar</button></p>))}
  </div>);
}
