import { type FormEvent, useState } from 'react';
import { api } from './api';

export function EntrarPainel({ entrou }: { entrou: () => unknown }) {
  const [senha, setSenha] = useState(''), [codigo, setCodigo] = useState(''), [erro, setErro] = useState('');
  async function entrar(e: FormEvent) { e.preventDefault(); setErro(''); try { await api('entrar', { senha, codigo }); setSenha(''); await entrou(); } catch (x) { setErro((x as Error).message); } setCodigo(''); }
  return (<form className="card" onSubmit={entrar}><h3>Painel de administração</h3>
    <label>Senha do painel<input type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required /></label>
    <label>Código do autenticador<input inputMode="numeric" autoComplete="one-time-code" pattern="\d{3} ?\d{3}" maxLength={7} title="Seis algarismos do aplicativo autenticador" value={codigo} onChange={e => setCodigo(e.target.value)} required /></label>
    {erro && <p role="alert" className="err">{erro}</p>}<button>Entrar</button></form>);
}
