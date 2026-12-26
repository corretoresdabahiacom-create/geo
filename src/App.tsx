import { lazy, Suspense, useEffect, useState } from 'react';
import { Busca } from './Busca';
import { Leitura } from './Leitura';
import { Arvore } from './Arvore';
import { Cidadania } from './Cidadania';
import { Fontes } from './Fontes';
import { Privacidade } from './Privacidade';
import { Legal } from './Legal';
import { Icone } from './Icone';
import { Marca } from './Marca';
import { Configuracoes } from './Configuracoes';
import { type Documento, gravarArvore, gravarDocumentos, juntar, lerArvore, lerDocumentos, lerHistorico, type Mudanca, nomeDe, type Pessoa, pessoaVazia } from './familia';
import { CAMPOS_CONSULTA, type Consulta, type Pais, type Registro, type Tipo } from './tipos';

// Sem a chave, o Firebase derruba a página inteira; por isso só é carregado quando existe.
const Conta = import.meta.env.VITE_FIREBASE_API_KEY ? lazy(() => import('./Conta')) : null;
const ABAS = { busca: 'Busca', leitura: 'Ler documento', arvore: 'Árvore', cidadania: 'Cidadania', fontes: 'Fontes', conta: 'Conta', config: 'Configurações' } as const;
type Aba = keyof typeof ABAS | 'legal';
export const VAZIA = Object.fromEntries(CAMPOS_CONSULTA.map(k => [k, ''])) as Consulta;
export type Guardar = (l: Pessoa[], acao: string) => void;
export type Procurar = (c: Partial<Consulta>, tipo?: Tipo | '') => void;

export function App() {
  const [aba, setAba] = useState<Aba>('busca');
  const [pedido, setPedido] = useState<{ consulta: Consulta; tipo: Tipo | ''; n: number }>({ consulta: VAZIA, tipo: '', n: 0 });
  const [pessoas, setPessoas] = useState<Pessoa[]>([]), [historico, setHistorico] = useState<Mudanca[]>([]), [documentos, setDocumentos] = useState<Documento[]>([]);
  const [aviso, setAviso] = useState(''), [rumo, setRumo] = useState<{ pais: Pais; eu: string; origem: string }>();
  useEffect(() => { Promise.all([lerArvore().then(setPessoas), lerHistorico().then(setHistorico), lerDocumentos().then(setDocumentos)]).catch(() => setAviso('Este navegador não permite guardar a árvore.')); }, []);

  const guardar: Guardar = (l, acao) => {
    const antes = pessoas; setPessoas(l);
    gravarArvore(l, acao, antes).then(setHistorico).catch(() => setAviso('Não foi possível guardar a árvore neste navegador. Exporte o GEDCOM para não perder.'));
  };
  const guardarDocs = (l: Documento[]) => { setDocumentos(l); gravarDocumentos(l).catch(() => setAviso('Sem espaço para guardar o documento neste navegador.')); };
  function anotar(p: Partial<Pessoa>) { const x = { ...pessoaVazia(), ...p }; guardar([...pessoas, x], `Incluiu ${nomeDe(x)}`); setAviso(`${nomeDe(x)} entrou na árvore.`); }
  function juntarA(id: string, r: Registro) { const x = pessoas.find(p => p.id === id); if (!x) return; guardar(pessoas.map(p => p.id === id ? juntar(p, r) : p), `Juntou um registro a ${nomeDe(x)}`); setAviso(`Registro juntado a ${nomeDe(x)}. Veja em Árvore, Prova da ligação.`); }
  function procurar(c: Partial<Consulta>, tipo: Tipo | '' = '') { setPedido({ consulta: { ...VAZIA, ...c }, tipo, n: pedido.n + 1 }); setAba('busca'); scrollTo(0, 0); }

  return (<div className="folha">
    <header>
      <Marca />
      <h1>GeneaBrasil AI</h1>
      <p className="lema">Livro de assentos, sobrenomes e parentescos</p>
      <nav aria-label="Seções">{(Object.keys(ABAS) as (keyof typeof ABAS)[]).map(a => <button key={a} aria-current={a === aba ? 'page' : undefined} onClick={() => { setAba(a); setAviso(''); setRumo(undefined); }}><Icone nome={a} />{ABAS[a]}</button>)}</nav>
    </header>
    <main>
      <p role="status" className="aviso">{aviso}</p>
      <div hidden={aba !== 'busca'}><Busca key={pedido.n} inicial={pedido.consulta} tipoInicial={pedido.tipo} anotar={anotar} juntar={juntarA} procurar={procurar} pessoas={pessoas} /></div>
      <div hidden={aba !== 'leitura'}><Leitura pessoas={pessoas} guardar={guardar} documentos={documentos} guardarDocs={guardarDocs} procurar={procurar} /></div>
      {aba === 'arvore' && <Arvore pessoas={pessoas} guardar={guardar} procurar={procurar} historico={historico} documentos={documentos} lerDocumento={() => { setAba('leitura'); scrollTo(0, 0); }} cidadania={(pais, eu, origem) => { setRumo({ pais, eu, origem }); setAba('cidadania'); scrollTo(0, 0); }} />}
      {aba === 'cidadania' && <Cidadania pessoas={pessoas} inicial={rumo} />}
      {aba === 'fontes' && <Fontes />}
      {aba === 'conta' && <><p className="nota">Você administra o site? O login com senha e autenticador fica em <button className="link" onClick={() => setAba('config')}>Configurações</button></p>{Conta ? <Suspense fallback={<p>Carregando…</p>}><Conta /></Suspense>
        : <section><h2>Conta</h2><p>O login ainda não foi ligado neste site. O restante funciona sem ele.</p></section>}<Privacidade /></>}
      {aba === 'config' && <Configuracoes />}
      {aba === 'legal' && <Legal />}
    </main>
    <footer>Cada resultado mostra sua fonte e o grau de verificação. Confira sempre o documento original antes de afirmar um parentesco. Lugares do mapa: Open-Meteo e GeoNames, CC BY 4.0. <button className="link" onClick={() => { setAba('legal'); setAviso(''); scrollTo(0, 0); }}>Privacidade, termos e cookies</button></footer>
  </div>);
}
