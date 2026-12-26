import { EmailAuthProvider, getMultiFactorResolver, type MultiFactorError, type MultiFactorResolver, reauthenticateWithCredential, TotpMultiFactorGenerator, type User } from 'firebase/auth';
import { auth } from './firebase';

/** Devolve o pedido de segundo fator, ou relança o erro se ele for outro. */
export function pedidoDeCodigo(e: unknown): MultiFactorResolver { if ((e as { code?: string })?.code !== 'auth/multi-factor-auth-required') throw e; return getMultiFactorResolver(auth, e as MultiFactorError); }
export function responder(r: MultiFactorResolver, codigo: string) {
  const f = r.hints.find(h => h.factorId === TotpMultiFactorGenerator.FACTOR_ID); if (!f) throw new Error('Esta conta usa um segundo fator que este site não reconhece.');
  return r.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(f.uid, codigo));
}
/** Trocar a senha, o autenticador ou excluir a conta pedem tudo de novo: sessão aberta não basta. */
export async function confirmarIdentidade(user: User, senha: string, codigo: string) {
  try { await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, senha)); }
  catch (e) { const r = pedidoDeCodigo(e); if (codigo.length !== 6) throw new Error('Digite também o código do autenticador.'); await responder(r, codigo); }
}
