import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';

/** Invasões simuladas contra as regras do Firestore, com dados fictícios, no emulador. */
let env: RulesTestEnvironment;
const DIA = 864e5, em = (dias: number) => Timestamp.fromMillis(Date.now() + dias * DIA);
const como = (uid: string, token: object = {}) => env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: true, auth_time: Math.floor(Date.now() / 1000), ...token }).firestore();
const vinculo = (uid: string, role: string, orgId = 'a') => ({ uid, orgId, role, email: `${uid}@x.com`, createdAt: serverTimestamp() });
const convite = (email: string, role: string, extra: object = {}) => ({ orgId: 'a', email, role, invitedBy: 'dona', createdAt: serverTimestamp(), expiresAt: em(7), ...extra });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-geneabrasil', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const [org, dona] of [['a', 'dona'], ['b', 'vitima']]) { await setDoc(doc(db, 'organizations', org), { name: `Org ${org}`, ownerId: dona, createdAt: serverTimestamp() }); await setDoc(doc(db, 'memberships', `${org}_${dona}`), vinculo(dona, 'owner', org)); }
    for (const [u, r] of [['adm', 'admin'], ['leitor', 'viewer']]) await setDoc(doc(db, 'memberships', `a_${u}`), vinculo(u, r));
    await setDoc(doc(db, 'invites', 'a_novo@x.com'), convite('novo@x.com', 'editor'));
    await setDoc(doc(db, 'invites', 'b_alvo@x.com'), convite('alvo@x.com', 'viewer', { orgId: 'b', invitedBy: 'vitima' }));
  });
});

describe('invasões simuladas', () => {
  it('quem está fora não lê nem lista nada de outra organização', async () => {
    for (const db of [como('dona'), como('estranho'), env.unauthenticatedContext().firestore()]) {
      for (const [c, id] of [['organizations', 'b'], ['memberships', 'b_vitima'], ['invites', 'b_alvo@x.com']]) await assertFails(getDoc(doc(db, c, id)));
      for (const c of ['organizations', 'memberships', 'invites', 'users', 'qualquer']) await assertFails(getDocs(collection(db, c)));
      await assertFails(getDocs(collectionGroup(db, 'memberships')));
    }
  });
  it('quem está fora não altera, apaga nem se inclui em outra organização', async () => {
    const db = como('dona');
    await assertFails(updateDoc(doc(db, 'organizations', 'b'), { name: 'invadida' })); await assertFails(deleteDoc(doc(db, 'organizations', 'b')));
    await assertFails(deleteDoc(doc(db, 'memberships', 'b_vitima'))); await assertFails(updateDoc(doc(db, 'memberships', 'b_vitima'), { role: 'viewer' }));
    for (const r of ['owner', 'admin', 'editor', 'viewer']) await assertFails(setDoc(doc(db, 'memberships', 'b_dona'), vinculo('dona', r, 'b')));
    await assertFails(setDoc(doc(db, 'organizations', 'b'), { name: 'x', ownerId: 'dona', createdAt: serverTimestamp() }));
  });
  it('convite vale uma vez só: entrar sem gastar o convite é negado', async () => {
    const db = como('novo');
    await assertFails(setDoc(doc(db, 'memberships', 'a_novo'), vinculo('novo', 'editor')));
    const b = writeBatch(db); b.set(doc(db, 'memberships', 'a_novo'), vinculo('novo', 'editor')); b.delete(doc(db, 'invites', 'a_novo@x.com')); await assertSucceeds(b.commit());
    await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), 'memberships', 'a_novo')));
    await assertFails(setDoc(doc(db, 'memberships', 'a_novo'), vinculo('novo', 'editor'))); // removido não volta sozinho
  });
  it('campos extras, tipos errados e textos gigantes são negados', async () => {
    const db = como('dona'), grande = 'x'.repeat(5000);
    await assertFails(updateDoc(doc(db, 'organizations', 'a'), { plano: 'pago' })); await assertFails(updateDoc(doc(db, 'organizations', 'a'), { name: grande })); await assertFails(updateDoc(doc(db, 'organizations', 'a'), { name: 7 }));
    await assertSucceeds(updateDoc(doc(db, 'organizations', 'a'), { name: 'Família Teste' }));
    await assertFails(setDoc(doc(db, 'invites', `a_${grande}@x.com`.slice(0, 1400)), convite(`${grande}@x.com`.slice(0, 1398), 'viewer')));
    await assertFails(setDoc(doc(db, 'users', 'dona'), { lixo: grande }));
  });
  it('datas forjadas são negadas', async () => {
    await assertFails(setDoc(doc(como('dona'), 'invites', 'a_eterno@x.com'), convite('eterno@x.com', 'viewer', { expiresAt: em(36500) })));
    await assertFails(setDoc(doc(como('dona'), 'invites', 'a_antigo@x.com'), convite('antigo@x.com', 'viewer', { createdAt: em(-900) })));
  });
  it('sessão com mais de 30 dias precisa entrar de novo', async () => {
    const velha = { auth_time: Math.floor(Date.now() / 1000) - 31 * 86400 };
    await assertFails(getDoc(doc(como('leitor', velha), 'organizations', 'a'))); await assertFails(updateDoc(doc(como('dona', velha), 'organizations', 'a'), { name: 'x' })); await assertSucceeds(getDoc(doc(como('leitor'), 'organizations', 'a')));
  });
  it('dono apaga a organização inteira ao excluir a conta; ninguém mais', async () => {
    const apagar = (db: ReturnType<typeof como>, uid: string) => { const b = writeBatch(db); b.delete(doc(db, 'organizations', 'a')); b.delete(doc(db, 'memberships', `a_${uid}`)); return b.commit(); };
    await assertFails(apagar(como('adm'), 'adm')); await assertFails(deleteDoc(doc(como('dona'), 'memberships', 'a_dona'))); // não deixa organização sem dono
    await assertFails(deleteDoc(doc(como('dona'), 'organizations', 'a'))); // nem vínculo sem organização
    await assertSucceeds(apagar(como('dona'), 'dona'));
  });
  it('cem invasores ao mesmo tempo: nenhum entra, e o convite é usado por um só', async () => {
    const ataques = Array.from({ length: 100 }, (_, i) => { const u = `inv${i}`, db = como(u); return [() => getDoc(doc(db, 'organizations', 'b')), () => setDoc(doc(db, 'memberships', `b_${u}`), vinculo(u, 'admin', 'b')), () => updateDoc(doc(db, 'memberships', 'b_vitima'), { role: 'viewer' }), () => deleteDoc(doc(db, 'invites', 'b_alvo@x.com'))][i % 4](); });
    await Promise.all(ataques.map(a => assertFails(a)));
    await assertSucceeds(getDoc(doc(como('vitima'), 'organizations', 'b')));
  });
});
