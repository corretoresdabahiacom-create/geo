import { lazy, Suspense, useEffect, useState } from 'react';
import { Busca } from './Busca';
import { Leitura } from './Leitura';
import { Arvore } from './Arvore';
import { Cidadania } from './Cidadania';
import { Fontes } from './Fontes';
import { Privacidade } from './Privacidade';
import { type Documento, gravarArvore, gravarDocumentos, lerArvore, lerDocumentos, lerHistorico, type Mudanca, nomeDe, type Pessoa, pessoaVazia } from './familia';
import { CAMPOS_CONSULTA, type Consulta } from './tipos';

// Sem a chave, o Firebase derruba a página inteira; por isso só é carregado quando existe.
const Conta = import.meta.env.VITE_FIREBASE_API_KEY ? lazy(() => import('./Conta')) : null;
const ABAS = { busca: 'Busca', leitura: 'Ler documento', arvore: 'Árvore', cidadania: 'Cidadania', fontes: 'Fontes', conta: 'Conta' } as const;
type Aba = keyof typeof ABAS;
export const VAZIA = Object.fromEntries(CAMPOS_CONSULTA.map(k => [k, ''])) as Consulta;
export type Guardar = (l: Pessoa[], acao: string) => void;

export function App() {
  const [aba, setAba] = useState<Aba>('busca');
  const [pedido, setPedido] = useState({ consulta: VAZIA, n: 0 });
  const [pessoas, setPessoas] = useState<Pessoa[]>([]), [historico, setHistorico] = useState<Mudanca[]>([]), [documentos, setDocumentos] = useState<Documento[]>([]);
  const [aviso, setAviso] = useState('');
  useEffect(() => { Promise.all([lerArvore().then(setPessoas), lerHistorico().then(setHistorico), lerDocumentos().then(setDocumentos)]).catch(() => setAviso('Este navegador não permite guardar a árvore.')); }, []);

  const guardar: Guardar = (l, acao) => {
    const antes = pessoas; setPessoas(l);
    gravarArvore(l, acao, antes).then(setHistorico).catch(() => setAviso('Não foi possível guardar a árvore neste navegador. Exporte o GEDCOM para não perder.'));
  };
  const guardarDocs = (l: Documento[]) => { setDocumentos(l); gravarDocumentos(l).catch(() => setAviso('Sem espaço para guardar o documento neste navegador.')); };
  function anotar(p: Partial<Pessoa>) { const x = { ...pessoaVazia(), ...p }; guardar([...pessoas, x], `Incluiu ${nomeDe(x)}`); setAviso(`${nomeDe(x)} entrou na árvore.`); }
  function procurar(c: Partial<Consulta>) { setPedido({ consulta: { ...VAZIA, ...c }, n: pedido.n + 1 }); setAba('busca'); scrollTo(0, 0); }

  return (<div className="folha">
    <header>
      <h1>GeneaBrasil AI</h1>
      <p className="lema">Livro de assentos, sobrenomes e parentescos</p>
      <nav aria-label="Seções">{(Object.keys(ABAS) as Aba[]).map(a => <button key={a} aria-current={a === aba ? 'page' : undefined} onClick={() => { setAba(a); setAviso(''); }}>{ABAS[a]}</button>)}</nav>
    </header>
    <main>
      <p role="status" className="aviso">{aviso}</p>
      <div hidden={aba !== 'busca'}><Busca key={pedido.n} inicial={pedido.consulta} anotar={anotar} pessoas={pessoas} /></div>
      <div hidden={aba !== 'leitura'}><Leitura pessoas={pessoas} guardar={guardar} documentos={documentos} guardarDocs={guardarDocs} procurar={procurar} /></div>
      {aba === 'arvore' && <Arvore pessoas={pessoas} guardar={guardar} procurar={procurar} historico={historico} documentos={documentos} />}
      {aba === 'cidadania' && <Cidadania pessoas={pessoas} />}
      {aba === 'fontes' && <Fontes />}
      {aba === 'conta' && <>{Conta ? <Suspense fallback={<p>Carregando…</p>}><Conta /></Suspense>
        : <section><h2>Conta</h2><p>O login ainda não foi ligado neste site. O restante funciona sem ele.</p></section>}<Privacidade /></>}
    </main>
    <footer>Cada resultado mostra sua fonte e o grau de verificação. Confira sempre o documento original antes de afirmar um parentesco. Lugares do mapa: Open-Meteo e GeoNames, CC BY 4.0.</footer>
  </div>);
}
