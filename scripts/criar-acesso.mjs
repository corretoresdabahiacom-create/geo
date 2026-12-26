// Cria a senha e o segundo fator do painel e os grava como segredos no Cloudflare. Rodar de novo troca os dois.
// O COFRE, que cifra as chaves de IA, só é criado uma vez: trocá-lo inutilizaria as chaves guardadas.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mostrar } from './pagina-acesso.mjs';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = [...randomBytes(32)].map(b => B32[b & 31]).join(''), senha = randomBytes(18).toString('base64url');
const lista = spawnSync('npx wrangler secret list', { shell: true, encoding: 'utf8' });
if (lista.status !== 0) { console.error('\nNão foi possível falar com o Cloudflare. Rode "npx.cmd wrangler login" e tente de novo.'); process.exit(1); }
const cofre = /"COFRE"/.test(lista.stdout) ? {} : { COFRE: randomBytes(32).toString('base64') };
const r = spawnSync('npx wrangler secret bulk', { shell: true, input: JSON.stringify({ ADMIN_TOKEN: senha, ADMIN_TOTP: totp, ...cofre }), stdio: ['pipe', 'inherit', 'inherit'] });
if (r.status !== 0) { console.error('\nNão foi possível gravar. Rode "npx.cmd wrangler login" e tente de novo.'); process.exit(1); }
const { url, fim } = await mostrar(senha, totp);
spawnSync(process.platform === 'win32' ? `start "" "${url}"` : `${process.platform === 'darwin' ? 'open' : 'xdg-open'} "${url}"`, { shell: true, stdio: 'ignore' });
console.log(`\nAcesso ao painel criado. Guarde a senha e leia o QR Code na página que abriu no navegador.\nSe ela não abriu, copie este endereço para o navegador deste computador:\n\n  ${url}\n\nEle fecha quando você clicar em "Já guardei" ou em 15 minutos.`);
await fim;
