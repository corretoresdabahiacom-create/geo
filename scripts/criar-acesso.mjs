// Cria a senha e o segundo fator do painel e os grava como segredos no Cloudflare. Rodar de novo troca os dois.
// O COFRE, que cifra as chaves de IA, só é criado uma vez: trocá-lo inutilizaria as chaves guardadas.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = [...randomBytes(32)].map(b => B32[b & 31]).join(''), senha = randomBytes(18).toString('base64url');
const lista = spawnSync('npx wrangler secret list', { shell: true, encoding: 'utf8' });
if (lista.status !== 0) { console.error('\nNão foi possível falar com o Cloudflare. Rode "npx.cmd wrangler login" e tente de novo.'); process.exit(1); }
const cofre = /"COFRE"/.test(lista.stdout) ? {} : { COFRE: randomBytes(32).toString('base64') };
const r = spawnSync('npx wrangler secret bulk', { shell: true, input: JSON.stringify({ ADMIN_TOKEN: senha, ADMIN_TOTP: totp, ...cofre }), stdio: ['pipe', 'inherit', 'inherit'] });
if (r.status !== 0) { console.error('\nNão foi possível gravar. Rode "npx.cmd wrangler login" e tente de novo.'); process.exit(1); }
console.log(`\nAcesso ao painel criado. Guarde agora: não será mostrado de novo.\n\n  Senha do painel:        ${senha}\n  Chave do autenticador:  ${totp.match(/.{4}/g).join(' ')}\n\nNo aplicativo autenticador: adicionar conta, inserir chave manualmente, tipo "baseada em horário".\n`);
