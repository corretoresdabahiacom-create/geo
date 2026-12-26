import { type FormEvent, useState } from 'react';
import { api } from './api';
import { Codigo } from './Codigo';

export function EntrarPainel({ entrou }: { entrou: () => unknown }) {
  const [senha, setSenha] = useState(''), [codigo, setCodigo] = useState(''), [erro, setErro] = useState('');
  async function entrar(e: FormEvent) { e.preventDefault(); setErro(''); try { await api('entrar', { senha, codigo }); setSenha(''); await entrou(); } catch (x) { setErro((x as Error).message); } setCodigo(''); }
  return (<form className="card" onSubmit={entrar}><h3>Painel de administração</h3>
    <label>Senha do painel<input type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required /></label>
    <Codigo valor={codigo} mudar={setCodigo} />
    {erro && <p role="alert" className="err">{erro}</p>}<button>Entrar</button>
    <details><summary>Primeira vez? Onde está o QR Code</summary><p>Por segurança, ele não aparece no site: quem o visse poderia entrar. No computador, abra o PowerShell na pasta do projeto e rode <b>npm.cmd run painel</b>. Uma página abre com a senha e o QR Code para o aplicativo autenticador.</p></details></form>);
}
