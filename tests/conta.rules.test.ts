// Conta de ponta a ponta nos emuladores de login e de banco, com pessoas fictícias.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, getAuth, reauthenticateWithCredential, signInWithEmailAndPassword, updatePassword } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDocs, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore';
const ligacao = vi.hoisted(() => ({ auth: null as any, db: null as any }));
vi.mock('../src/firebase', () => ligacao);
vi.mock('../src/cache', () => ({ cacheGet: async () => undefined, cacheSet: async () => {} }));
import { apagarDadosDaConta, createPersonalOrg, listOrgs } from '../src/orgs';
import { inviteMember } from '../src/members';

let env: RulesTestEnvironment;
const PROJETO = 'demo-geneabrasil';
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: PROJETO, firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); await env.clearFirestore();
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJETO}/accounts`, { method: 'DELETE' });
  const app = initializeApp({ projectId: PROJETO, apiKey: 'teste' }); ligacao.auth = getAuth(app); connectAuthEmulator(ligacao.auth, 'http://127.0.0.1:9099', { disableWarnings: true }); ligacao.db = getFirestore(app); connectFirestoreEmulator(ligacao.db, '127.0.0.1', 8080);
  vi.stubGlobal('navigator', { onLine: true });
});
afterAll(() => env.cleanup());

it('cria a conta, troca a senha e, ao excluir, não sobra nada no banco nem no login', async () => {
  const { auth, db } = ligacao, email = 'pessoa.ficticia@exemplo.com', { user } = await createUserWithEmailAndPassword(auth, email, 'frase longa de teste');
  await createPersonalOrg(user.uid, user.email!, 'Família Teste'); const { orgs: [org] } = await listOrgs(user.uid); expect(org.role).toBe('owner');
  await inviteMember(org.id, user.uid, 'convidado@exemplo.com', 'viewer');
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'memberships', `${org.id}_outro`), { uid: 'outro', orgId: org.id, role: 'viewer', email: 'outro@exemplo.com', createdAt: serverTimestamp() }));
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, 'frase longa de teste')); await updatePassword(user, 'outra frase bem longa');
  await expect(signInWithEmailAndPassword(auth, email, 'frase longa de teste')).rejects.toThrow(); await signInWithEmailAndPassword(auth, email, 'outra frase bem longa');
  await apagarDadosDaConta(user.uid, email, false); await deleteUser(auth.currentUser!);
  await env.withSecurityRulesDisabled(async c => { for (const x of ['organizations', 'memberships', 'invites']) expect((await getDocs(collection(c.firestore(), x))).size, x).toBe(0); });
  await expect(signInWithEmailAndPassword(auth, email, 'outra frase bem longa')).rejects.toThrow(); expect(db).toBeTruthy();
}, 30000);
