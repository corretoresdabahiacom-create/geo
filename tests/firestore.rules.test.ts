import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, query, where, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;
const DAY = 864e5;
const future = () => Timestamp.fromMillis(Date.now() + 7 * DAY);
const past = () => Timestamp.fromMillis(Date.now() - DAY);
const as = (uid: string, email = `${uid}@x.com`, verified = true) =>
  env.authenticatedContext(uid, { email, email_verified: verified }).firestore();

const mem = (uid: string, role: string, orgId = 'o1') =>
  ({ uid, orgId, role, email: `${uid}@x.com`, createdAt: serverTimestamp() });
const invite = (email: string, role: string, extra: object = {}) =>
  ({ orgId: 'o1', email, role, invitedBy: 'own', createdAt: serverTimestamp(), expiresAt: future(), ...extra });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-geneabrasil',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') }
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'organizations', 'o1'), { name: 'Org 1', ownerId: 'own', createdAt: serverTimestamp() });
    for (const [uid, role] of [['own', 'owner'], ['adm', 'admin'], ['adm2', 'admin'], ['ed', 'editor'], ['vw', 'viewer']])
      await setDoc(doc(db, 'memberships', `o1_${uid}`), mem(uid, role));
    await setDoc(doc(db, 'organizations', 'o2'), { name: 'Org 2', ownerId: 'other', createdAt: serverTimestamp() });
    await setDoc(doc(db, 'memberships', 'o2_other'), mem('other', 'owner', 'o2'));
  });
});

describe('users e catálogo', () => {
  it('usuário acessa só o próprio perfil', async () => {
    await assertSucceeds(setDoc(doc(as('u1'), 'users', 'u1'), { nome: 'A' }));
    await assertFails(setDoc(doc(as('u1'), 'users', 'u2'), { nome: 'A' }));
    await assertFails(getDoc(doc(as('u1'), 'users', 'u2')));
  });
  it('catálogo de fontes: leitura pública, escrita negada', async () => {
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'source_catalog', 'x')));
    await assertFails(setDoc(doc(as('own'), 'source_catalog', 'x'), { a: 1 }));
  });
  it('coleção desconhecida é negada', async () => {
    await assertFails(getDoc(doc(as('own'), 'persons', 'p1')));
  });
});

describe('criação de organização', () => {
  const orgData = (ownerId: string, extra: object = {}) => ({ name: 'N', ownerId, createdAt: serverTimestamp(), ...extra });
  it('batch org + vínculo owner é permitido', async () => {
    const db = as('new'); const b = writeBatch(db);
    b.set(doc(db, 'organizations', 'o9'), orgData('new'));
    b.set(doc(db, 'memberships', 'o9_new'), mem('new', 'owner', 'o9'));
    await assertSucceeds(b.commit());
  });
  it('org com ownerId de outro é negada', async () => {
    await assertFails(setDoc(doc(as('new'), 'organizations', 'o9'), orgData('other')));
  });
  it('org com campo extra é negada', async () => {
    await assertFails(setDoc(doc(as('new'), 'organizations', 'o9'), orgData('new', { plano: 'pro' })));
  });
  it('vínculo owner em organização alheia é negado', async () => {
    await assertFails(setDoc(doc(as('new'), 'memberships', 'o2_new'), mem('new', 'owner', 'o2')));
  });
  it('vínculo com e-mail diferente do token é negado', async () => {
    const db = as('new'); const b = writeBatch(db);
    b.set(doc(db, 'organizations', 'o9'), orgData('new'));
    b.set(doc(db, 'memberships', 'o9_new'), { ...mem('new', 'owner', 'o9'), email: 'fake@x.com' });
    await assertFails(b.commit());
  });
});

describe('leitura de organização e membros', () => {
  it('membro lê organização e membros; estranho não', async () => {
    await assertSucceeds(getDoc(doc(as('vw'), 'organizations', 'o1')));
    await assertSucceeds(getDocs(query(collection(as('vw'), 'memberships'), where('orgId', '==', 'o1'))));
    await assertFails(getDoc(doc(as('stranger'), 'organizations', 'o1')));
    await assertFails(getDocs(query(collection(as('stranger'), 'memberships'), where('orgId', '==', 'o1'))));
  });
  it('usuário lista os próprios vínculos em todas as organizações; não os de outro', async () => {
    await assertSucceeds(getDocs(query(collection(as('vw'), 'memberships'), where('uid', '==', 'vw'))));
    await assertFails(getDocs(query(collection(as('vw'), 'memberships'), where('uid', '==', 'own'))));
  });
  it('só o dono edita a organização', async () => {
    await assertSucceeds(updateDoc(doc(as('own'), 'organizations', 'o1'), { name: 'Novo' }));
    await assertFails(updateDoc(doc(as('adm'), 'organizations', 'o1'), { name: 'Novo' }));
    await assertFails(updateDoc(doc(as('own'), 'organizations', 'o1'), { ownerId: 'adm' }));
  });
});

describe('criação de convites', () => {
  const id = (e: string) => `o1_${e}`;
  it('admin convida viewer/editor; dono convida admin', async () => {
    await assertSucceeds(setDoc(doc(as('adm'), 'invites', id('a@x.com')), invite('a@x.com', 'viewer', { invitedBy: 'adm' })));
    await assertSucceeds(setDoc(doc(as('adm'), 'invites', id('b@x.com')), invite('b@x.com', 'editor', { invitedBy: 'adm' })));
    await assertSucceeds(setDoc(doc(as('own'), 'invites', id('c@x.com')), invite('c@x.com', 'admin')));
  });
  it('admin não convida admin nem owner', async () => {
    await assertFails(setDoc(doc(as('adm'), 'invites', id('a@x.com')), invite('a@x.com', 'admin', { invitedBy: 'adm' })));
    await assertFails(setDoc(doc(as('own'), 'invites', id('a@x.com')), invite('a@x.com', 'owner')));
  });
  it('editor, viewer e estranho não convidam', async () => {
    for (const u of ['ed', 'vw', 'stranger'])
      await assertFails(setDoc(doc(as(u), 'invites', id('a@x.com')), invite('a@x.com', 'viewer', { invitedBy: u })));
  });
  it('rejeita e-mail com maiúsculas, id incorreto, convite expirado e invitedBy falso', async () => {
    await assertFails(setDoc(doc(as('own'), 'invites', id('A@x.com')), invite('A@x.com', 'viewer')));
    await assertFails(setDoc(doc(as('own'), 'invites', 'o1_outro@x.com'), invite('a@x.com', 'viewer')));
    await assertFails(setDoc(doc(as('own'), 'invites', id('a@x.com')), invite('a@x.com', 'viewer', { expiresAt: past() })));
    await assertFails(setDoc(doc(as('own'), 'invites', id('a@x.com')), invite('a@x.com', 'viewer', { invitedBy: 'adm' })));
  });
  it('não convida para organização alheia', async () => {
    await assertFails(setDoc(doc(as('own'), 'invites', 'o2_a@x.com'), invite('a@x.com', 'viewer', { orgId: 'o2' })));
  });
});

describe('leitura e aceite de convites', () => {
  beforeEach(() => env.withSecurityRulesDisabled(ctx =>
    setDoc(doc(ctx.firestore(), 'invites', 'o1_new@x.com'), invite('new@x.com', 'editor'))));
  const accept = (db = as('new'), role = 'editor') => {
    const b = writeBatch(db);
    b.set(doc(db, 'memberships', 'o1_new'), mem('new', role));
    b.delete(doc(db, 'invites', 'o1_new@x.com'));
    return b.commit();
  };
  it('lê o convite: convidado verificado e admin sim; não verificado e terceiros não', async () => {
    const ref = (db: ReturnType<typeof as>) => getDoc(doc(db, 'invites', 'o1_new@x.com'));
    await assertSucceeds(ref(as('new')));
    await assertSucceeds(ref(as('adm')));
    await assertFails(ref(as('new', 'new@x.com', false)));
    await assertFails(ref(as('vw')));
  });
  it('aceite válido cria vínculo com o papel do convite', async () => {
    await assertSucceeds(accept());
  });
  it('aceite exige e-mail verificado', async () => {
    await assertFails(accept(as('new', 'new@x.com', false)));
  });
  it('aceite com papel diferente do convite é negado', async () => {
    await assertFails(accept(as('new'), 'admin'));
    await assertFails(accept(as('new'), 'owner'));
  });
  it('aceite de convite expirado é negado', async () => {
    await env.withSecurityRulesDisabled(ctx =>
      setDoc(doc(ctx.firestore(), 'invites', 'o1_new@x.com'), invite('new@x.com', 'editor', { expiresAt: past() })));
    await assertFails(accept());
  });
  it('sem convite para o e-mail, não entra', async () => {
    await assertFails(setDoc(doc(as('intruso'), 'memberships', 'o1_intruso'), mem('intruso', 'viewer')));
  });
  it('convidado não usa convite de outro e-mail', async () => {
    await assertFails(setDoc(doc(as('new2', 'new2@x.com'), 'memberships', 'o1_new2'), mem('new2', 'editor')));
  });
  it('admin revoga convite; editor não', async () => {
    await assertFails(deleteDoc(doc(as('ed'), 'invites', 'o1_new@x.com')));
    await assertSucceeds(deleteDoc(doc(as('adm'), 'invites', 'o1_new@x.com')));
  });
});

describe('alteração e remoção de membros', () => {
  const m = (u: string) => (db: ReturnType<typeof as>) => doc(db, 'memberships', `o1_${u}`);
  it('dono altera papel de não-donos', async () => {
    await assertSucceeds(updateDoc(m('vw')(as('own')), { role: 'editor' }));
  });
  it('admin, editor e o próprio membro não alteram papéis', async () => {
    await assertFails(updateDoc(m('vw')(as('adm')), { role: 'editor' }));
    await assertFails(updateDoc(m('vw')(as('vw')), { role: 'admin' }));
    await assertFails(updateDoc(m('ed')(as('ed')), { role: 'owner' }));
  });
  it('papel do dono e outros campos são imutáveis', async () => {
    await assertFails(updateDoc(m('own')(as('own')), { role: 'viewer' }));
    await assertFails(updateDoc(m('vw')(as('own')), { role: 'editor', uid: 'x' }));
    await assertFails(updateDoc(m('vw')(as('own')), { role: 'owner' }));
  });
  it('membro pode sair; dono não', async () => {
    await assertSucceeds(deleteDoc(m('vw')(as('vw'))));
    await assertFails(deleteDoc(m('own')(as('own'))));
  });
  it('dono remove qualquer não-dono; admin remove só editor/viewer', async () => {
    await assertSucceeds(deleteDoc(m('adm')(as('own'))));
    await assertSucceeds(deleteDoc(m('ed')(as('adm2'))));
    await assertFails(deleteDoc(m('adm')(as('adm2'))));
    await assertFails(deleteDoc(m('own')(as('adm2'))));
  });
  it('editor/viewer/estranho não removem outros', async () => {
    await assertFails(deleteDoc(m('vw')(as('ed'))));
    await assertFails(deleteDoc(m('ed')(as('vw'))));
    await assertFails(deleteDoc(m('vw')(as('stranger'))));
  });
});
