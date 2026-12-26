import { useState } from 'react';

/** Acha os seis algarismos no que foi colado. Uma chave de configuração também tem algarismos soltos: ela não é código. */
export function lerCodigo(texto: string): { codigo: string; aviso: string } {
  const m = /(?:^|\D)(\d{3})[\s-]?(\d{3})(?!\d)/.exec(texto);
  if (m) return { codigo: m[1] + m[2], aviso: '' };
  if (/^(otpauth:|[A-Z2-7\s]{16,}$)/i.test(texto.trim())) return { codigo: '', aviso: 'Você copiou a chave, não o código. Cole a chave no aplicativo autenticador. Ele vai mostrar 6 números: copie esses números e volte aqui.' };
  return { codigo: '', aviso: 'O que está copiado não é um código de 6 números. No aplicativo autenticador, toque nos 6 números para copiar, ou digite aqui.' };
}
/** Campo dos seis algarismos do autenticador, com botão de colar. */
export function Codigo({ valor, mudar, obrigatorio = true }: { valor: string; mudar: (c: string) => void; obrigatorio?: boolean }) {
  const [aviso, setAviso] = useState('');
  const receber = (t: string) => { const r = lerCodigo(t); mudar(r.codigo); setAviso(r.aviso); };
  const digitar = (t: string) => { if (/[a-z]/i.test(t)) return receber(t); mudar(t.replace(/\D/g, '').slice(0, 6)); setAviso(''); };
  async function colar() { try { receber(await navigator.clipboard.readText()); } catch { setAviso('O navegador não deixou colar por aqui. Segure o dedo no campo e escolha Colar, ou digite os 6 números.'); } }
  return (<><label>Código do autenticador (6 números)<input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" title="Seis algarismos do aplicativo autenticador" value={valor} onChange={e => digitar(e.target.value)} required={obrigatorio} /></label>
    <button type="button" className="link" onClick={colar}>Colar código</button>{aviso && <p role="alert" className="err">{aviso}</p>}</>);
}
