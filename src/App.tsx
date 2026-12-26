import { lazy, Suspense, useEffect, useState } from 'react';
import { Busca } from './Busca';
import { Leitura } from './Leitura';
import { Arvore } from './Arvore';
import { gravarArvore, lerArvore, pessoaVazia, Pessoa } from './familia';
import type { Consulta } from './tipos';

// Sem a chave, o Firebase derruba a página inteira; por isso só é carregado quando existe.
const Conta = import.meta.env.VITE_FIREBASE_API_KEY ? lazy(() => import('./Conta')) : null;
const ABAS = { busca: 'Busca', leitura: 'Ler documento', arvore: 'Árvore', conta: 'Conta' } as const;
type Aba = keyof typeof ABAS;
const VAZIA: Consulta = { nome: '', sobrenome: '', lugar: '', de: '', ate: '' };

export function App() {
  const [aba, setAba] = useState<Aba>('busca');
  const [pedido, setPedido] = useState({ consulta: VAZIA, n: 0 });
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [aviso, setAviso] = useState('');
  useEffect(() => { lerArvore().then(setPessoas).catch(() => setAviso('Este navegador não permite guardar a árvore.')); }, []);

  function guardar(l: Pessoa[]) {
    setPessoas(l);
    gravarArvore(l).catch(() => setAviso('Não foi possível guardar a árvore neste navegador. Exporte o GEDCOM para não perder.'));
  }
  function anotar(p: Partial<Pessoa>) {
    guardar([...pessoas, { ...pessoaVazia(), ...p }]);
    setAviso(`${`${p.nome ?? ''} ${p.sobrenome ?? ''}`.trim()} entrou na árvore.`);
  }
  function procurar(c: Partial<Consulta>) { setPedido({ consulta: { ...VAZIA, ...c }, n: pedido.n + 1 }); setAba('busca'); scrollTo(0, 0); }

  return (<div className="folha">
    <header>
      <h1>GeneaBrasil AI</h1>
      <p className="lema">Livro de assentos, sobrenomes e parentescos</p>
      <nav aria-label="Seções">{(Object.keys(ABAS) as Aba[]).map(a =>
        <button key={a} aria-current={a === aba ? 'page' : undefined} onClick={() => { setAba(a); setAviso(''); }}>{ABAS[a]}</button>)}</nav>
    </header>
    <main>
      <p role="status" className="aviso">{aviso}</p>
      <div hidden={aba !== 'busca'}><Busca key={pedido.n} inicial={pedido.consulta} anotar={anotar} /></div>
      <div hidden={aba !== 'leitura'}><Leitura anotar={anotar} procurar={procurar} /></div>
      {aba === 'arvore' && <Arvore pessoas={pessoas} guardar={guardar} procurar={procurar} />}
      {aba === 'conta' && (Conta ? <Suspense fallback={<p>Carregando…</p>}><Conta /></Suspense>
        : <section><h2>Conta</h2><p>O login ainda não foi ligado neste site. A busca, a leitura de documentos e a árvore funcionam sem ele.</p></section>)}
    </main>
    <footer>Fontes: IBGE (Censo 2022), Wikidata, Wikipédia e Internet Archive. Confira sempre o documento original antes de afirmar um parentesco.</footer>
  </div>);
}

/** Separa "João Bezerra Cavalcanti" em nome e último sobrenome. */
export function separar(completo: string) {
  const p = completo.trim().split(/\s+/);
  return p.length > 1 ? { nome: p.slice(0, -1).join(' '), sobrenome: p[p.length - 1] } : { nome: completo.trim(), sobrenome: '' };
}
