// Mostra a senha e o QR Code numa página temporária, servida só para este computador. Nada vai para o disco nem para o terminal.
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import qrcode from 'qrcode-generator';

export const enderecoTotp = totp => `otpauth://totp/${encodeURIComponent('PAINEL GeneaBrasil:administrador')}?secret=${totp}&issuer=${encodeURIComponent('PAINEL GeneaBrasil')}`;
/** Diz se o código veio desta chave e, se veio, quantos passos de 30 s o relógio do celular está fora. */
export function conferir(totp, codigo, agora = Date.now()) {
  const bits = [...totp].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''), chave = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  for (let d = 0; d <= 40; d++) for (const x of d ? [-d, d] : [0]) { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(agora / 30000) + x)); const h = createHmac('sha1', chave).update(m).digest(), i = h[19] & 15; if (String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, '0') === codigo) return x; }
  return null;
}

function pagina(senha, totp) {
  const qr = qrcode(0, 'M'); qr.addData(enderecoTotp(totp)); qr.make();
  const item = (rotulo, valor, visivel = valor) => `<p>${rotulo}<br><code>${visivel}</code> <button type="button" data-copiar="${valor}">Copiar</button></p>`;
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Acesso ao painel</title>
<style>body{font:18px/1.5 Georgia,serif;max-width:40rem;margin:0 auto;padding:1.5rem;background:#f3e6c8;color:#2e1d0e}code{font-size:1.05rem;overflow-wrap:anywhere;background:#fff8e6;padding:.2rem .5rem}input{font:inherit;min-height:44px;width:8rem;padding:.3rem .6rem}button{font:inherit;min-height:44px;padding:.3rem 1rem;background:#7a1c14;color:#fff;border:0;border-radius:4px;cursor:pointer}svg{background:#fff;width:min(100%,300px);height:auto;display:block}</style>
<h1>Acesso ao painel</h1><p><b>Guarde agora.</b> Esta página não será mostrada de novo. Não envie a ninguém nem cole em conversas.</p>
<h2>1. Senha</h2>${item('Senha do painel', senha)}
<h2>2. Autenticador</h2><p><b>Antes, apague do autenticador a conta antiga do painel.</b> A chave mudou, e ela não serve mais. A conta com o seu e-mail é outra: não apague.</p><p>No Google Authenticator, toque em <b>+</b> e em <b>Ler QR code</b>. Aponte para a imagem.</p>${qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true, alt: 'QR Code do autenticador' })}
${item('Sem câmera? Escolha "Inserir chave de configuração", tipo "Baseada em horário", e cole:', totp, totp.match(/.{4}/g).join(' '))}
<h2>3. Confira antes de fechar</h2><p>No autenticador, abra <b>PAINEL GeneaBrasil</b> e digite aqui os 6 números:</p><form id="teste"><input id="codigo" inputmode="numeric" autocomplete="off" maxlength="7" aria-label="Código de 6 números"> <button>Conferir</button></form><p id="resultado" role="status"></p>
<h2>4. Terminar</h2><p><button type="button" id="fim">Já guardei, fechar</button></p><p id="aviso" role="status"></p>
<script>const aviso=document.getElementById('aviso');document.querySelectorAll('[data-copiar]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copiar);b.textContent='Copiado'}catch{b.textContent='Selecione e copie'}});document.getElementById('teste').onsubmit=async e=>{e.preventDefault();document.getElementById('resultado').textContent=await fetch(location.pathname+'/conferir',{method:'POST',body:document.getElementById('codigo').value}).then(r=>r.text()).catch(()=>'Esta página já foi encerrada. Rode o comando de novo.')};document.getElementById('fim').onclick=async()=>{await fetch(location.pathname,{method:'POST'}).catch(()=>{});document.body.textContent='Pronto. Pode fechar esta aba.'}</script></html>`;
}

/** Atende só em 127.0.0.1, num endereço sorteado, até a pessoa fechar ou passarem 15 minutos. */
export async function mostrar(senha, totp) {
  const caminho = `/${randomBytes(24).toString('base64url')}`;
  const s = createServer((p, r) => {
    r.setHeader('Cache-Control', 'no-store'); r.setHeader('Referrer-Policy', 'no-referrer'); r.setHeader('X-Frame-Options', 'DENY');
    if (p.url === `${caminho}/conferir` && p.method === 'POST') {
      let t = ''; p.on('data', d => { t = (t + d).slice(0, 20); }); r.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return void p.on('end', () => { const x = conferir(totp, t.replace(/\D/g, '')); r.end(x === null ? 'Não confere. Este código é de outra conta. Procure "PAINEL GeneaBrasil" no autenticador ou leia o QR Code de novo.' : Math.abs(x) > 1 ? `O código é da conta certa, mas o relógio do celular está uns ${Math.ceil(Math.abs(x) / 2)} minutos fora. Ligue a hora automática no celular.` : 'Certo! O autenticador está pronto. Agora entre no site com a senha acima e o próximo código.'); });
    }
    if (p.url !== caminho) return void r.writeHead(404).end();
    if (p.method === 'POST') { r.end(); return void fechar(); }
    r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(pagina(senha, totp));
  });
  const fechar = () => { clearTimeout(prazo); s.close(); s.closeIdleConnections(); }, prazo = setTimeout(() => { fechar(); s.closeAllConnections(); }, 9e5);
  await new Promise((ok, erro) => s.once('error', erro).listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}${caminho}`, fechar, fim: new Promise(ok => s.once('close', ok)) };
}
