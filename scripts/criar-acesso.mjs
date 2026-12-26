// Cria a senha e o segundo fator do painel e os grava como segredos no Cloudflare. Rodar de novo troca os dois.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = [...randomBytes(32)].map(b => B32[b & 31]).join(''), senha = randomBytes(18).toString('base64url');
const r = spawnSync('npx wrangler secret bulk', { shell: true, input: JSON.stringify({ ADMIN_TOKEN: senha, ADMIN_TOTP: totp }), stdio: ['pipe', 'inherit', 'inherit'] });
if (r.status !== 0) { console.error('\nNão foi possível gravar. Rode "npx wrangler login" e tente de novo.'); process.exit(1); }
console.log(`\nAcesso ao painel criado. Guarde agora: não será mostrado de novo.\n\n  Senha do painel:        ${senha}\n  Chave do autenticador:  ${totp.match(/.{4}/g).join(' ')}\n\nNo aplicativo autenticador: adicionar conta, inserir chave manualmente, tipo "baseada em horário".\n`);
