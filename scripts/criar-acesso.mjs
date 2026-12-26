// Cria a senha do painel e a grava como segredo no Cloudflare. Rodar de novo troca a senha.
// Quem pode usá-la é a conta do segredo ADMIN_EMAIL, com autenticador se DOIS_FATORES estiver ligado em src/doisFatores.ts.
// O COFRE, que cifra as chaves de IA, só é criado uma vez: trocá-lo inutilizaria as chaves guardadas.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mostrar } from './pagina-acesso.mjs';
const senha = randomBytes(18).toString('base64url');
const lista = spawnSync('npx wrangler secret list', { shell: true, encoding: 'utf8' });
if (lista.status !== 0) { console.error('\nNão foi possível falar com o Cloudflare. Rode "npx.cmd wrangler login" e tente de novo.'); process.exit(1); }
const cofre = /"COFRE"/.test(lista.stdout) ? {} : { COFRE: randomBytes(32).toString('base64') };
const r = spawnSync('npx wrangler secret bulk', { shell: true, input: JSON.stringify({ ADMIN_TOKEN: senha, ...cofre }), stdio: ['pipe', 'inherit', 'inherit'] });
if (r.status !== 0) { console.error('\nNão foi possível gravar. Rode "npx.cmd wrangler login" e tente de novo.'); process.exit(1); }
const { url, fim } = await mostrar(senha);
spawnSync(process.platform === 'win32' ? `start "" "${url}"` : `${process.platform === 'darwin' ? 'open' : 'xdg-open'} "${url}"`, { shell: true, stdio: 'ignore' });
console.log(`\nAcesso ao painel criado. Guarde a senha da página que abriu no navegador.\nSe ela não abriu, copie este endereço para o navegador deste computador:\n\n  ${url}\n\nEle fecha quando você clicar em "Já guardei" ou em 15 minutos.`);
await fim;
