import { collection, deleteDoc, doc, getDocs, query, where, writeBatch, serverTimestamp, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { cacheGet, cacheSet } from './cache';
import { consume } from './quota';

export type Org = { id: string; name: string; role: string };

export async function createPersonalOrg(uid: string, email: string, name: string): Promise<void> {
  if (!(await consume('writes', 2))) throw new Error('Limite diário de gravações atingido.');
  const orgRef = doc(collection(db, 'organizations'));
  const batch = writeBatch(db);
  batch.set(orgRef, { name, ownerId: uid, createdAt: serverTimestamp() });
  batch.set(doc(db, 'memberships', `${orgRef.id}_${uid}`), { uid, orgId: orgRef.id, role: 'owner', email, createdAt: serverTimestamp() });
  await batch.commit();
}

export async function listOrgs(uid: string): Promise<{ orgs: Org[]; fromCache: boolean }> {
  const key = `orgs:${uid}`;
  if (!navigator.onLine || !(await consume('reads', 1))) {
    return { orgs: (await cacheGet<Org[]>(key)) ?? [], fromCache: true };
  }
  const ms = await getDocs(query(collection(db, 'memberships'), where('uid', '==', uid)));
  const orgs: Org[] = [];
  for (const m of ms.docs) {
    if (!(await consume('reads', 1))) break;
    const o = await getDoc(doc(db, 'organizations', m.data().orgId));
    if (o.exists()) orgs.push({ id: o.id, name: o.data().name, role: m.data().role });
  }
  await cacheSet(key, orgs);
  return { orgs, fromCache: false };
}

/** Apaga do banco tudo o que é da conta. Organização de que a pessoa é dona sai inteira, com vínculos e convites. */
export async function apagarDadosDaConta(uid: string, email: string, verificado: boolean): Promise<void> {
  const de = (c: string, k: string, v: string) => getDocs(query(collection(db, c), where(k, '==', v))).then(s => s.docs);
  for (const m of await de('memberships', 'uid', uid)) {
    const { orgId, role } = m.data(); if (role !== 'owner') { await deleteDoc(m.ref); continue; }
    for (const x of [...await de('invites', 'orgId', orgId), ...(await de('memberships', 'orgId', orgId)).filter(x => x.id !== m.id)]) await deleteDoc(x.ref);
    const b = writeBatch(db); b.delete(doc(db, 'organizations', orgId)); b.delete(m.ref); await b.commit();
  }
  if (verificado) for (const x of await de('invites', 'email', email.toLowerCase())) await deleteDoc(x.ref);
}
