// Mostra a senha e o QR Code numa página temporária, servida só para este computador. Nada vai para o disco nem para o terminal.
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import qrcode from 'qrcode-generator';

export const enderecoTotp = totp => `otpauth://totp/${encodeURIComponent('GeneaBrasil:Painel')}?secret=${totp}&issuer=GeneaBrasil`;

function pagina(senha, totp) {
  const qr = qrcode(0, 'M'); qr.addData(enderecoTotp(totp)); qr.make();
  const item = (rotulo, valor, visivel = valor) => `<p>${rotulo}<br><code>${visivel}</code> <button type="button" data-copiar="${valor}">Copiar</button></p>`;
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Acesso ao painel</title>
<style>body{font:18px/1.5 Georgia,serif;max-width:40rem;margin:0 auto;padding:1.5rem;background:#f3e6c8;color:#2e1d0e}code{font-size:1.05rem;overflow-wrap:anywhere;background:#fff8e6;padding:.2rem .5rem}button{font:inherit;min-height:44px;padding:.3rem 1rem;background:#7a1c14;color:#fff;border:0;border-radius:4px;cursor:pointer}svg{background:#fff;width:min(100%,300px);height:auto;display:block}</style>
<h1>Acesso ao painel</h1><p><b>Guarde agora.</b> Esta página não será mostrada de novo. Não envie a ninguém nem cole em conversas.</p>
<h2>1. Senha</h2>${item('Senha do painel', senha)}
<h2>2. Autenticador</h2><p>No Google Authenticator, toque em <b>+</b> e em <b>Ler QR code</b>. Aponte para a imagem.</p>${qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true, alt: 'QR Code do autenticador' })}
${item('Sem câmera? Escolha "Inserir chave de configuração", tipo "Baseada em horário", e cole:', totp, totp.match(/.{4}/g).join(' '))}
<h2>3. Terminar</h2><p><button type="button" id="fim">Já guardei, fechar</button></p><p id="aviso" role="status"></p>
<script>const aviso=document.getElementById('aviso');document.querySelectorAll('[data-copiar]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copiar);b.textContent='Copiado'}catch{b.textContent='Selecione e copie'}});document.getElementById('fim').onclick=async()=>{await fetch(location.pathname,{method:'POST'}).catch(()=>{});document.body.textContent='Pronto. Pode fechar esta aba.'}</script></html>`;
}

/** Atende só em 127.0.0.1, num endereço sorteado, até a pessoa fechar ou passarem 15 minutos. */
export async function mostrar(senha, totp) {
  const caminho = `/${randomBytes(24).toString('base64url')}`;
  const s = createServer((p, r) => {
    r.setHeader('Cache-Control', 'no-store'); r.setHeader('Referrer-Policy', 'no-referrer'); r.setHeader('X-Frame-Options', 'DENY');
    if (p.url !== caminho) return void r.writeHead(404).end();
    if (p.method === 'POST') { r.end(); return void fechar(); }
    r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(pagina(senha, totp));
  });
  const fechar = () => { clearTimeout(prazo); s.close(); s.closeIdleConnections(); }, prazo = setTimeout(() => { fechar(); s.closeAllConnections(); }, 9e5);
  await new Promise((ok, erro) => s.once('error', erro).listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}${caminho}`, fechar, fim: new Promise(ok => s.once('close', ok)) };
}
