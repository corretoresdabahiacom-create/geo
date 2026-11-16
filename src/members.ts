import { collection, deleteDoc, doc, getDocs, query, Timestamp, updateDoc, where, writeBatch, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { consume } from './quota';

export type Role = 'owner' | 'admin' | 'editor' | 'viewer';
export type Member = { id: string; uid: string; email: string; role: Role };
export type Invite = { id: string; orgId: string; email: string; role: Role; expiresAt: Date };

const guard = async (k: 'reads' | 'writes', n = 1) => {
  if (!(await consume(k, n))) throw new Error('Limite diário local atingido. Tente amanhã.');
};
const toInvite = (d: any): Invite => ({ id: d.id, ...d.data(), expiresAt: d.data().expiresAt.toDate() });

export async function listMembers(orgId: string): Promise<Member[]> {
  await guard('reads');
  const s = await getDocs(query(collection(db, 'memberships'), where('orgId', '==', orgId)));
  return s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) }));
}
export async function listOrgInvites(orgId: string): Promise<Invite[]> {
  await guard('reads');
  return (await getDocs(query(collection(db, 'invites'), where('orgId', '==', orgId)))).docs.map(toInvite);
}
export async function listMyInvites(email: string): Promise<Invite[]> {
  await guard('reads');
  return (await getDocs(query(collection(db, 'invites'), where('email', '==', email.toLowerCase())))).docs.map(toInvite);
}
export async function inviteMember(orgId: string, uid: string, email: string, role: Role) {
  await guard('writes');
  const e = email.trim().toLowerCase();
  await setDoc(doc(db, 'invites', `${orgId}_${e}`), {
    orgId, email: e, role, invitedBy: uid, createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 864e5)
  });
}
export async function revokeInvite(id: string) { await guard('writes'); await deleteDoc(doc(db, 'invites', id)); }
export async function acceptInvite(inv: Invite, uid: string, email: string) {
  await guard('writes', 2);
  const b = writeBatch(db);
  b.set(doc(db, 'memberships', `${inv.orgId}_${uid}`), { uid, orgId: inv.orgId, role: inv.role, email, createdAt: serverTimestamp() });
  b.delete(doc(db, 'invites', inv.id));
  await b.commit();
}
export async function setRole(m: Member, role: Role) { await guard('writes'); await updateDoc(doc(db, 'memberships', m.id), { role }); }
export async function removeMember(m: Member) { await guard('writes'); await deleteDoc(doc(db, 'memberships', m.id)); }
