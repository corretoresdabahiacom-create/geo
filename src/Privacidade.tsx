import { type ChangeEvent, type FormEvent, useState } from 'react';
import { api } from './api';
import { apagarTudo, cacheSet, copiarTudo } from './cache';
import { moldarFotos } from './fotos';
import { baixar, moldarArvore, moldarDocumentos } from './familia';
import { DIREITOS } from './tipos';

export function Privacidade() {
  const [m, setM] = useState('');
  async function restaurar(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (d?.geneabrasil !== 1) throw 0;
      // Só entra o que tem a forma esperada; o resto do arquivo é ignorado.
      const arvore = moldarArvore(d.arvore), documentos = moldarDocumentos(d.documentos);
      if (!confirm(`Trocar o que está neste navegador por esta cópia, com ${arvore.length} pessoas e ${documentos.length} documentos?`)) return;
      await cacheSet('arvore', arvore); await cacheSet('eu', typeof d.eu === 'string' ? d.eu : ''); await cacheSet('fotos', moldarFotos(d.fotos)); await cacheSet('documentos', documentos); location.reload();
    } catch { setM('Este arquivo não é uma cópia do GeneaBrasil.'); }
  }
  return (<section><h2>Seus dados</h2>
    <p>Árvore, documentos e investigações ficam só neste navegador. Baixe uma cópia de vez em quando: limpar os dados do navegador apaga tudo.</p>
    <div className="acoes"><button onClick={() => copiarTudo().then(t => baixar(`geneabrasil-copia-${new Date().toISOString().slice(0, 10)}.json`, t, 'application/json'), () => setM('Não foi possível ler os dados deste navegador.'))}>Baixar meus dados</button>
      <label className="arquivo">Restaurar cópia<input type="file" accept=".json" onChange={restaurar} /></label>
      <button onClick={() => { if (confirm('Apagar deste navegador a árvore, os documentos, o histórico e as investigações? Não dá para desfazer.')) apagarTudo().then(() => location.reload(), () => setM('Não foi possível apagar. Limpe os dados do site nas configurações do navegador.')); }}>Apagar tudo deste navegador</button></div>
    <p className="nota">A cópia contém dados de pessoas vivas e as imagens dos documentos. Guarde em lugar seguro.</p><p role="status">{m}</p></section>);
}

/** Pedido de titular de dados, para quem tem conta ou não. */
export function Titular() {
  const [tipo, setTipo] = useState<keyof typeof DIREITOS>('acesso'), [contato, setContato] = useState(''), [mensagem, setMensagem] = useState(''), [r, setR] = useState<{ protocolo: string; prazo: string } | null>(null), [erro, setErro] = useState('');
  async function enviar(e: FormEvent) { e.preventDefault(); setErro(''); try { setR(await api('titular', { tipo, contato, mensagem })); } catch (x) { setErro((x as Error).message); } }
  if (r) return <p role="status">Pedido recebido. Protocolo <b>{r.protocolo}</b>: anote. A resposta vai para o seu e-mail até {new Date(`${r.prazo}T12:00`).toLocaleDateString('pt-BR')}.</p>;
  return (<form className="card" onSubmit={enviar}><h3>Fazer um pedido sobre dados pessoais</h3>
    <label>Pedido<select value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>{Object.entries(DIREITOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <label>E-mail para resposta<input type="email" autoComplete="email" maxLength={254} value={contato} onChange={e => setContato(e.target.value)} required /></label>
    <label>Descreva o pedido<textarea rows={4} minLength={10} maxLength={2000} value={mensagem} onChange={e => setMensagem(e.target.value)} required /></label>
    <p className="nota">Não envie documentos por aqui. Se for preciso confirmar quem você é, pediremos por e-mail.</p>
    {erro && <p role="alert" className="err">{erro}</p>}<button>Enviar pedido</button></form>);
}
