import { type FormEvent, useState } from 'react';
import { api } from './api';
import { Codigo } from './Codigo';

export function EntrarPainel({ entrou }: { entrou: () => unknown }) {
  const [senha, setSenha] = useState(''), [codigo, setCodigo] = useState(''), [erro, setErro] = useState(''), [ver, setVer] = useState(false);
  async function entrar(e: FormEvent) { e.preventDefault(); setErro(''); try { await api('entrar', { senha: senha.trim(), codigo }); setSenha(''); await entrou(); } catch (x) { setErro((x as Error).message); } setCodigo(''); }
  return (<form className="card" onSubmit={entrar}><h3>Painel de administração</h3>
    <p className="nota">São dois acessos diferentes. Aqui valem a senha criada por npm.cmd run painel e o código da conta <b>PAINEL GeneaBrasil</b> do autenticador, não a senha nem o código do seu e-mail. Cada vez que o comando roda, a senha e o código anteriores deixam de valer.</p>
    <label>Senha do painel<input type={ver ? 'text' : 'password'} autoComplete="off" value={senha} onChange={e => setSenha(e.target.value)} required /></label>
    <label className="marcar"><input type="checkbox" checked={ver} onChange={e => setVer(e.target.checked)} /><span>Mostrar a senha</span></label>
    <Codigo valor={codigo} mudar={setCodigo} />
    {erro && <p role="alert" className="err">{erro}</p>}<button>Entrar</button>
    <details><summary>Primeira vez? Onde está o QR Code</summary><p>Por segurança, ele não aparece no site: quem o visse poderia entrar. No computador, abra o PowerShell na pasta do projeto e rode <b>npm.cmd run painel</b>. Uma página abre com a senha e o QR Code para o aplicativo autenticador.</p></details></form>);
}
