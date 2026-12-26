import { type FormEvent, useEffect, useState } from 'react';
import { deleteUser, multiFactor } from 'firebase/auth';
import { apagarTudo, copiarTudo } from './cache';
import { Codigo } from './Codigo';
import { baixar } from './familia';
import { confirmarIdentidade } from './fator';
import { auth } from './firebase';
import { Janela } from './Janela';
import { apagarDadosDaConta, listOrgs } from './orgs';
import { mensagemDaConta } from './senha';

/** Exclusão definitiva. A conta sai primeiro: se ela falhar, nada do navegador é apagado. */
export default function Excluir({ fechar }: { fechar: () => void }) {
  const user = auth.currentUser, fator = user && multiFactor(user).enrolledFactors.length > 0;
  const [senha, setSenha] = useState(''), [codigo, setCodigo] = useState(''), [navegador, setNavegador] = useState(true), [ciente, setCiente] = useState(false), [minhas, setMinhas] = useState(''), [err, setErr] = useState(''), [ocupado, setOcupado] = useState(false);
  useEffect(() => { if (user) listOrgs(user.uid).then(r => setMinhas(r.orgs.filter(o => o.role === 'owner').map(o => o.name).join(', '))).catch(() => {}); }, []);
  async function excluir(e: FormEvent) {
    e.preventDefault(); setErr(''); setOcupado(true);
    try {
      if (user) { await confirmarIdentidade(user, senha, codigo); await apagarDadosDaConta(user.uid, user.email!, user.emailVerified); await deleteUser(user); }
      if (navegador || !user) await apagarTudo();
      return location.reload();
    } catch (x) { setErr(mensagemDaConta(x)); }
    setCodigo(''); setOcupado(false);
  }
  return (<Janela titulo={user ? 'Excluir conta e dados' : 'Excluir os dados deste navegador'} fechar={fechar}><form className="rapida" onSubmit={excluir}>
    {user ? <p>A conta <b>{user.email}</b> será apagada para sempre.{minhas && ` Estas organizações somem para todos os membros: ${minhas}.`}</p>
      : <p>Você não entrou em nenhuma conta. Para excluir a conta, entre primeiro e toque de novo neste botão. Daqui dá para apagar a árvore, as fotos e os documentos guardados neste navegador.</p>}
    <button type="button" className="link" onClick={() => copiarTudo().then(t => baixar('geneabrasil-copia.json', t, 'application/json'), () => setErr('Não foi possível ler os dados deste navegador.'))}>Baixar uma cópia antes</button>
    {user && <label>Senha atual<input type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required /></label>}
    {fator && <Codigo valor={codigo} mudar={setCodigo} />}
    {user && <label className="marcar"><input type="checkbox" checked={navegador} onChange={e => setNavegador(e.target.checked)} /><span>Apagar também a árvore, as fotos e os documentos deste navegador</span></label>}
    <label className="marcar"><input type="checkbox" checked={ciente} onChange={e => setCiente(e.target.checked)} required /><span>Entendo que não dá para desfazer</span></label>
    {err && <p role="alert" className="err">{err}</p>}
    <button className="perigo" disabled={ocupado}>{user ? 'Excluir para sempre' : 'Apagar os dados deste navegador'}</button></form></Janela>);
}
