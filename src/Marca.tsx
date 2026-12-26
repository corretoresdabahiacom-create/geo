/** O mesmo desenho de public/icon.svg e da abertura em index.html, com os ramos separados para a animação. */
export const Marca = () => <svg className="marca" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" /><path d="M32 12v14" /><path d="M32 26H20v10M32 26h12v10" /><path d="M20 36v10M44 36v10" /></svg>;
/** Tira a abertura quando o aplicativo está pronto, sem cortar o desenho no meio. */
export function fimDaAbertura() {
  const a = document.getElementById('abertura'); if (!a) return;
  setTimeout(() => { a.classList.add('saindo'); setTimeout(() => a.remove(), 350); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.max(0, 1700 - performance.now()));
}
