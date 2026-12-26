import { type ChangeEvent, useState } from 'react';
import { api } from './api';
import type { Guardar, Procurar } from './App';
import { Evidencias } from './Busca';
import { aplicar, daFamilia, type Documento, fichaCitada, type Escolha, nomeDe, parecidas, type Pessoa } from './familia';
import { separar } from './nomes';
import { NATUREZAS, PAPEIS, type Transcricao } from './tipos';
import { NIVEIS } from './vinculo';

/** Reduz para no máximo 2000 px: manuscrito continua legível e o envio fica leve. */
async function preparar(f: File): Promise<string> {
  const img = await createImageBitmap(f).catch(() => { throw new Error('Não consegui abrir este arquivo. Use uma foto JPG, PNG ou WebP.'); });
  const e = Math.min(1, 2000 / Math.max(img.width, img.height)), tela = document.createElement('canvas');
  tela.width = Math.round(img.width * e); tela.height = Math.round(img.height * e);
  tela.getContext('2d')!.drawImage(img, 0, 0, tela.width, tela.height);
  return tela.toDataURL('image/jpeg', .85);
}
const CONFIANCA = { alta: 'alta', media: 'média', baixa: 'baixa' };
type Props = { pessoas: Pessoa[]; guardar: Guardar; documentos: Documento[]; guardarDocs: (l: Documento[]) => void; procurar: Procurar };

export function Leitura({ pessoas, guardar, documentos, guardarDocs, procurar }: Props) {
  const [imagem, setImagem] = useState(''), [doc, setDoc] = useState<Documento | null>(null), [escolhas, setEscolhas] = useState<Record<number, string>>({});
  const [lendo, setLendo] = useState(false), [erro, setErro] = useState(''), [aviso, setAviso] = useState('');
  const falhou = (x: unknown) => setErro((x as Error).message);
  function abrir(d: Documento) { setDoc(d); setImagem(d.imagem); setErro(''); setAviso(''); setEscolhas({}); }
  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErro(''); setAviso(''); setDoc(null); setImagem('');
    try { setImagem(await preparar(f)); } catch (x) { falhou(x); }
  }
  async function ler() {
    setLendo(true); setErro('');
    try { const t = await api<Transcricao>('transcrever', { imagem }); const d = { id: crypto.randomUUID(), quando: new Date().toISOString(), imagem, t, conferida: false, pessoas: [] }; setDoc(d); setEscolhas({}); guardarDocs([d, ...documentos]); } catch (x) { falhou(x); }
    setLendo(false);
  }
  function mudar(d: Documento) { setDoc(d); guardarDocs(documentos.map(x => x.id === d.id ? d : x)); }
  const t = doc?.t, mt = (x: Partial<Transcricao>) => doc && mudar({ ...doc, t: { ...doc.t, ...x } });
  function incluir() {
    if (!doc) return;
    const lista: Escolha[] = Object.entries(escolhas).map(([i, alvo]) => ({ citada: doc.t.pessoas[+i], alvo })), antes = new Set(pessoas.map(p => p.id));
    const r = aplicar(doc.t, lista, pessoas, doc.conferida); guardar(r.pessoas, `Incluiu dados de: ${doc.t.tipo}`);
    mudar({ ...doc, pessoas: [...new Set([...doc.pessoas, ...lista.map(e => e.alvo).filter(Boolean), ...r.pessoas.filter(p => !antes.has(p.id)).map(p => p.id)])] });
    setEscolhas({}); setAviso(['Vínculos aprovados e gravados na árvore. Veja em Árvore, Prova da ligação.', ...r.avisos].join(' '));
  }
  return (<section>
    <h2>Ler documento antigo</h2>
    <p>Fotografe uma certidão, um assento de batismo, uma lista de passageiros ou uma carta. A IA transcreve a letra antiga, passa para o português atual e separa pessoas, datas e lugares.</p>
    <p className="nota">A imagem vai à IA para leitura e fica guardada só neste navegador. Não envie documentos de pessoas vivas sem autorização.</p>
    <label className="arquivo">Escolher foto<input type="file" accept="image/*" disabled={lendo} onChange={escolher} /></label>
    {erro && <p role="alert" className="err">{erro}</p>}
    {imagem && <img className="foto" src={imagem} alt="Documento escolhido" />}
    {imagem && !doc && <button onClick={ler} disabled={lendo}>{lendo ? 'Lendo a letra…' : 'Transcrever'}</button>}
    {doc && t && <div aria-live="polite">
      <h3>{t.tipo}</h3><p>{t.resumo}</p>
      <p><span className={`selo ${t.confianca === 'alta' ? 'forte' : t.confianca === 'media' ? 'possivel' : 'incompativel'}`}>Confiança {CONFIANCA[t.confianca]}</span> segundo a própria IA. {doc.conferida ? NATUREZAS.documental : NATUREZAS.transcrita}.</p>
      {t.duvidas.length > 0 && <><h3>Confira no original</h3><ul>{t.duvidas.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
      <label>Transcrição fiel (corrija se preciso)<textarea rows={7} value={t.literal} onChange={e => mt({ literal: e.target.value })} /></label>
      <label>Em português atual<textarea rows={6} value={t.moderna} onChange={e => mt({ moderna: e.target.value })} /></label>
      <div className="ficha"><label>Data do fato<input value={t.evento.data} onChange={e => mt({ evento: { ...t.evento, data: e.target.value } })} /></label><label>Lugar do fato<input value={t.evento.lugar} onChange={e => mt({ evento: { ...t.evento, lugar: e.target.value } })} /></label></div>
      {t.lugares.length > 0 && <p>Lugares citados: {t.lugares.join('; ')}.</p>}{t.datas.length > 0 && <p>Datas citadas: {t.datas.join('; ')}.</p>}
      <label className="marcar"><input type="checkbox" checked={doc.conferida} onChange={e => mudar({ ...doc, conferida: e.target.checked })} />Conferi a transcrição com o original</label>
      {t.pessoas.length > 0 && <><h3>Pessoas e vínculos propostos</h3><p>Marque só o que você confirma. Nada entra na árvore sem a sua aprovação.</p>
        <ul className="proposta">{t.pessoas.map((p, i) => { const s = separar(p.nome), ja = parecidas(fichaCitada(t, p), pessoas), sel = escolhas[i];
          return (<li key={i}><label className="marcar"><input type="checkbox" checked={sel !== undefined} onChange={e => { const x = { ...escolhas }; if (e.target.checked) x[i] = ja[0]?.v.nivel === 'forte' ? ja[0].p.id : ''; else delete x[i]; setEscolhas(x); }} />
            <input aria-label="Nome" value={p.nome} onChange={e => mt({ pessoas: t.pessoas.map((q, j) => j === i ? { ...q, nome: e.target.value } : q) })} /></label>
            <select aria-label={`Papel de ${p.nome}`} value={p.papel} onChange={e => mt({ pessoas: t.pessoas.map((q, j) => j === i ? { ...q, papel: e.target.value as typeof p.papel } : q) })}>{Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            {sel !== undefined && <select aria-label={`Ficha de ${p.nome}`} value={sel} onChange={e => setEscolhas({ ...escolhas, [i]: e.target.value })}><option value="">criar ficha nova</option>{ja.map(({ p: x, v }) => <option key={x.id} value={x.id}>é {nomeDe(x)}, da árvore ({NIVEIS[v.nivel].toLowerCase()})</option>)}{pessoas.filter(x => !ja.some(j => j.p.id === x.id)).map(x => <option key={x.id} value={x.id}>é {nomeDe(x)}, da árvore</option>)}</select>}
            {sel && ja.some(j => j.p.id === sel) && <Evidencias v={ja.find(j => j.p.id === sel)!.v} />}
            <p>{[p.idade && `idade: ${p.idade}`, p.profissao, p.nacionalidade, p.origem, !daFamilia(p) && 'não cria parentesco'].filter(Boolean).join('; ')} <button className="link" onClick={() => procurar(s)}>Buscar</button></p></li>); })}</ul>
        <button disabled={!Object.keys(escolhas).length} onClick={incluir}>Aprovar e gravar na árvore</button></>}
      <p role="status" className="aviso-linha">{aviso}</p></div>}
    {documentos.length > 0 && <><h3>Documentos guardados</h3><ul>{documentos.map(d => <li key={d.id}><button className="link" onClick={() => abrir(d)}>{d.t.tipo || 'Documento'}</button> {new Date(d.quando).toLocaleDateString('pt-BR')}{d.conferida && ', conferido'}. <button className="link" onClick={() => { if (confirm('Apagar este documento do navegador?')) { guardarDocs(documentos.filter(x => x.id !== d.id)); if (doc?.id === d.id) { setDoc(null); setImagem(''); } } }}>Apagar</button></li>)}</ul></>}
  </section>);
}
