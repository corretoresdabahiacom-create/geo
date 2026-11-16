import { collection, doc, getDocs, query, where, writeBatch, serverTimestamp, getDoc } from 'firebase/firestore';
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
