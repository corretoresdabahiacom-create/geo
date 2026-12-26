import { ChangeEvent, useState } from 'react';
import { api } from './api';
import { separar } from './App';
import type { Pessoa } from './familia';
import type { Consulta, Transcricao } from './tipos';

/** Reduz para no máximo 2000 px: manuscrito continua legível e o envio fica leve. */
async function preparar(f: File): Promise<string> {
  const img = await createImageBitmap(f).catch(() => { throw new Error('Não consegui abrir este arquivo. Use uma foto JPG, PNG ou WebP.'); });
  const e = Math.min(1, 2000 / Math.max(img.width, img.height));
  const tela = document.createElement('canvas');
  tela.width = Math.round(img.width * e); tela.height = Math.round(img.height * e);
  tela.getContext('2d')!.drawImage(img, 0, 0, tela.width, tela.height);
  return tela.toDataURL('image/jpeg', .85);
}

export function Leitura({ anotar, procurar }: { anotar: (p: Partial<Pessoa>) => void; procurar: (c: Partial<Consulta>) => void }) {
  const [imagem, setImagem] = useState(''); const [t, setT] = useState<Transcricao | null>(null);
  const [lendo, setLendo] = useState(false); const [erro, setErro] = useState('');
  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setErro(''); setT(null); setImagem('');
    try { setImagem(await preparar(f)); } catch (x) { setErr(x); }
  }
  const setErr = (x: unknown) => setErro((x as Error).message);
  async function ler() {
    setLendo(true); setErro('');
    try { setT(await api<Transcricao>('transcrever', { imagem })); } catch (x) { setErr(x); }
    setLendo(false);
  }
  return (<section>
    <h2>Ler documento antigo</h2>
    <p>Fotografe uma certidão, um assento de batismo ou uma carta. A IA transcreve a letra antiga, passa para o português atual e separa nomes, datas e lugares.</p>
    <p className="nota">A imagem é enviada à IA da Cloudflare para leitura; este site não a guarda.</p>
    <label className="arquivo">Escolher foto<input type="file" accept="image/*" disabled={lendo} onChange={escolher} /></label>
    {erro && <p role="alert" className="err">{erro}</p>}
    {imagem && <><img className="foto" src={imagem} alt="Documento escolhido" />
      <button onClick={ler} disabled={lendo}>{lendo ? 'Lendo a letra…' : 'Transcrever'}</button></>}
    {t && <div aria-live="polite">
      <h3>{t.tipo}</h3><p>{t.resumo}</p>
      <h3>Transcrição fiel</h3><p className="escrito">{t.literal}</p>
      <h3>Em português atual</h3><p className="escrito">{t.moderna}</p>
      {t.duvidas.length > 0 && <><h3>Confira no original</h3><ul>{t.duvidas.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
      {t.pessoas.length > 0 && <><h3>Pessoas citadas</h3><ul>{t.pessoas.map((p, i) => { const s = separar(p.nome); return <li key={i}>{p.nome}{p.papel && `, ${p.papel}`}<br />
        {s.sobrenome && <button className="link" onClick={() => procurar(s)}>Buscar</button>}
        <button className="link" onClick={() => anotar({ ...s, notas: `Citado como ${p.papel} em: ${t.tipo}. ${t.resumo}` })}>Anotar na árvore</button></li>; })}</ul></>}
      {t.datas.length > 0 && <p>Datas: {t.datas.join('; ')}.</p>}
      {t.lugares.length > 0 && <p>Lugares: {t.lugares.join('; ')}.</p>}
      <p className="nota">Leitura feita por IA. Pode trocar nomes e datas.</p></div>}
  </section>);
}
