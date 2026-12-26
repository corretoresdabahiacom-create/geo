import { type FormEvent, useEffect, useState } from 'react';
import { api } from './api';

/** O servidor confere a conta aberta no site; a senha do painel é a segunda porta. */
export function EntrarPainel({ entrou }: { entrou: () => unknown }) {
  const [email, setEmail] = useState(''), [senha, setSenha] = useState(''), [erro, setErro] = useState(''), [ver, setVer] = useState(false);
  const conta = async () => import.meta.env.VITE_FIREBASE_API_KEY ? (await import('./firebase')).auth.currentUser : null;
  useEffect(() => { conta().then(u => setEmail(u?.email ?? '')).catch(() => {}); }, []);
  async function entrar(e: FormEvent) { e.preventDefault(); setErro(''); try { await api('entrar', { senha: senha.trim(), login: await (await conta())?.getIdToken(true) }); setSenha(''); await entrou(); } catch (x) { setErro((x as { code?: string }).code ? 'Sem conexão com a sua conta. Verifique a internet e tente de novo.' : (x as Error).message); } }
  return (<form className="card" onSubmit={entrar}><h3>Painel de administração</h3>
    <p className="nota">Só para quem administra o site. O painel usa a conta em que você já entrou e pede a senha do painel, que é diferente da senha do e-mail.</p>
    <label>E-mail da sua conta<input type="email" autoComplete="username" value={email} readOnly /></label>
    <label>Senha do painel<input type={ver ? 'text' : 'password'} autoComplete="off" value={senha} onChange={e => setSenha(e.target.value)} required /></label>
    <label className="marcar"><input type="checkbox" checked={ver} onChange={e => setVer(e.target.checked)} /><span>Mostrar a senha</span></label>
    {erro && <p role="alert" className="err">{erro}</p>}<button>Entrar no painel</button>
    <details><summary>Não tem a senha do painel?</summary><p>No computador, abra o PowerShell na pasta do projeto e rode <b>npm.cmd run painel</b>. Uma página mostra a senha nova. A anterior deixa de valer.</p></details></form>);
}
