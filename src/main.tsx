import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { fimDaAbertura } from './Marca';
import './style.css';
// Depois de uma publicação, uma aba antiga pede arquivos que não existem mais: recarregar resolve.
addEventListener('vite:preloadError', () => location.reload());
// Quem já tinha o site aberto recebe a versão nova na hora, e não só na visita seguinte. Na primeira visita não há o que trocar.
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
const Entrada = import.meta.env.VITE_FIREBASE_API_KEY ? lazy(() => import('./Entrada')) : null;
if (!Entrada) fimDaAbertura();
createRoot(document.getElementById('root')!).render(Entrada ? <Suspense fallback={null}><Entrada><App /></Entrada></Suspense> : <App />);
