import { lazy, Suspense, useState } from 'react';

// O Firebase só é carregado se a pessoa abrir a janela, e só existe quando o site tem a chave.
const Excluir = import.meta.env.VITE_FIREBASE_API_KEY ? lazy(() => import('./Excluir')) : null;
/** O mesmo rodapé em todas as telas, antes e depois de entrar. */
export function Rodape({ texto, legal }: { texto: string; legal: () => void }) {
  const [aberta, setAberta] = useState(false);
  return (<footer>Cada resultado mostra sua fonte e o grau de verificação. Confira sempre o documento original antes de afirmar um parentesco. Lugares do mapa: Open-Meteo e GeoNames, CC BY 4.0. <button className="link" onClick={legal}>{texto}</button>
    {Excluir && <p><button className="perigo" onClick={() => setAberta(true)}>Excluir conta e dados</button></p>}
    {Excluir && aberta && <Suspense fallback={null}><Excluir fechar={() => setAberta(false)} /></Suspense>}</footer>);
}
