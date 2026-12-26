/** Regras de senha para a conta. A verificação de vazamento envia só 5 caracteres do resumo da senha, nunca a senha. */
export const MINIMO = 12;
export async function problemaDaSenha(senha: string, email = ''): Promise<string> {
  if (senha.length < MINIMO) return `Use pelo menos ${MINIMO} caracteres. Uma frase curta funciona bem.`;
  if (new Set(senha).size < 5) return 'Senha repetitiva demais.';
  const eu = email.split('@')[0].toLowerCase(); if (eu.length > 3 && senha.toLowerCase().includes(eu)) return 'Não use o seu e-mail na senha.';
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(senha)))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  // Se o serviço não responder, as outras regras bastam: não se impede o cadastro.
  const l = await fetch(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { signal: AbortSignal.timeout(5000), referrerPolicy: 'no-referrer' }).then(r => r.ok ? r.text() : '').catch(() => '');
  return l.split('\n').some(x => x.startsWith(h.slice(5))) ? 'Esta senha já apareceu em vazamentos. Escolha outra.' : '';
}
/** Mensagens que não revelam se o e-mail tem conta. */
export function mensagemDaConta(e: unknown): string {
  const c = (e as { code?: string })?.code ?? '';
  if (c === 'auth/too-many-requests') return 'Muitas tentativas. Espere alguns minutos.';
  if (c === 'auth/network-request-failed' || c === 'unavailable') return 'Sem conexão. Verifique a internet e tente de novo.';
  if (c === 'auth/weak-password' || c === 'auth/password-does-not-meet-requirements') return `Use uma senha com pelo menos ${MINIMO} caracteres.`;
  if (c === 'permission-denied') return 'Sem permissão para isso. Saia e entre de novo; se continuar, fale com quem administra.';
  if (c === 'auth/invalid-verification-code' || c === 'auth/totp-challenge-timeout') return 'Código errado ou vencido. Espere o próximo e tente de novo.';
  return c.startsWith('auth/') ? 'Não foi possível realizar o acesso. Verifique suas informações ou utilize a recuperação de senha.' : e instanceof Error && !c ? e.message : 'Não foi possível concluir. Tente de novo.';
}
