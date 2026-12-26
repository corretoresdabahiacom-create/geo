import { createRoot } from 'react-dom/client';
import { App } from './App';
import './style.css';
// Depois de uma publicação, uma aba antiga pede arquivos que não existem mais: recarregar resolve.
addEventListener('vite:preloadError', () => location.reload());
createRoot(document.getElementById('root')!).render(<App />);
