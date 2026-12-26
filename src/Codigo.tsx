import { useState } from 'react';

const seis = (t: string) => t.replace(/\D/g, '').slice(0, 6);
/** Campo dos seis algarismos do autenticador, com botão de colar. */
export function Codigo({ valor, mudar, obrigatorio = true }: { valor: string; mudar: (c: string) => void; obrigatorio?: boolean }) {
  const [aviso, setAviso] = useState('');
  async function colar() { const c = seis(await navigator.clipboard?.readText().catch(() => '') ?? ''); mudar(c); setAviso(c.length === 6 ? '' : 'Não achei um código de 6 números para colar. Copie no autenticador ou digite.'); }
  return (<><label>Código do autenticador<input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" title="Seis algarismos do aplicativo autenticador" value={valor} onChange={e => mudar(seis(e.target.value))} required={obrigatorio} /></label>
    <button type="button" className="link" onClick={colar}>Colar código</button>{aviso && <p role="alert" className="err">{aviso}</p>}</>);
}
