import { type FormEvent, type MutableRefObject, type ReactNode, useEffect, useReducer, useRef, useState } from 'react';
import { createUserWithEmailAndPassword, deleteUser, multiFactor, type MultiFactorResolver, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, TotpMultiFactorGenerator, type TotpSecret, type User } from 'firebase/auth';
import qrcode from 'qrcode-generator';
import { Codigo } from './Codigo';
import { DOIS_FATORES } from './doisFatores';
import { pedidoDeCodigo, responder } from './fator';
import { auth } from './firebase';
import { Legal } from './Legal';
import { fimDaAbertura, Marca } from './Marca';
import { createPersonalOrg } from './orgs';
import { Rodape } from './Rodape';
import { mensagemDaConta, MINIMO, problemaDaSenha } from './senha';

const SESSAO = 30 * 864e5; // o mesmo prazo de firestore.rules
const codigoDe = (e: unknown) => (e as { code?: string })?.code ?? '';
type Modo = 'entrar' | 'criar' | 'recuperar';
const TEXTO = { entrar: ['Entrar', 'Entrar'], criar: ['Criar conta', 'Criar conta'], recuperar: ['Recuperar a senha', 'Enviar o link'] } as const;

function Acesso({ criando, criada }: { criando: MutableRefObject<boolean>; criada: () => void }) {
  const [modo, setModo] = useState<Modo>('entrar'), [email, setEmail] = useState(''), [senha, setSenha] = useState(''), [aceito, setAceito] = useState(false);
  const [desafio, setDesafio] = useState<MultiFactorResolver | null>(null), [codigo, setCodigo] = useState('');
  const [msg, setMsg] = useState(''), [err, setErr] = useState(''), [ocupado, setOcupado] = useState(false);
  const trocar = (m: Modo) => { setModo(m); setErr(''); setMsg(''); setSenha(''); setDesafio(null); };
  async function enviar(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg(''); setOcupado(true);
    try {
      if (desafio) await responder(desafio, codigo);
      else if (modo === 'entrar') await signInWithEmailAndPassword(auth, email, senha).catch(x => setDesafio(pedidoDeCodigo(x)));
      else if (modo === 'criar') {
        const p = await problemaDaSenha(senha, email); if (p) throw new Error(p);
        criando.current = true; // o cadastro só aparece como pronto depois de a organização existir
        const c = await createUserWithEmailAndPassword(auth, email, senha);
        try { await createPersonalOrg(c.user.uid, c.user.email!, 'Minha organização'); } catch (x) { await deleteUser(c.user).catch(() => {}); throw x; } // as regras comparam com o e-mail do token
        await sendEmailVerification(c.user).catch(() => {}); // a próxima tela tem o botão de reenviar
        criando.current = false; return criada();
      } else { await sendPasswordResetEmail(auth, email).catch(x => { if (x.code !== 'auth/user-not-found') throw x; }); setMsg('Se houver conta com este e-mail, enviamos o link. Veja também a caixa de spam.'); }
    } catch (x) { setErr(mensagemDaConta(x)); }
    criando.current = false; setCodigo(''); setOcupado(false);
  }
  if (desafio) return (<form onSubmit={enviar}><h2>Confirme que é você</h2><p>Abra o aplicativo autenticador e use o código da conta GeneaBrasil.</p>
    <Codigo valor={codigo} mudar={setCodigo} />{err && <p role="alert" className="err">{err}</p>}
    <div className="acoes"><button disabled={ocupado}>Entrar</button><button type="button" className="link" onClick={() => trocar('entrar')}>Voltar</button></div></form>);
  return (<form onSubmit={enviar}><h2>{TEXTO[modo][0]}</h2>
    <label>E-mail<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} required /></label>
    {modo !== 'recuperar' && <label>Senha{modo === 'criar' && ` (${MINIMO} caracteres ou mais)`}<input type="password" autoComplete={modo === 'criar' ? 'new-password' : 'current-password'} value={senha} onChange={e => setSenha(e.target.value)} minLength={modo === 'criar' ? MINIMO : 6} required /></label>}
    {modo === 'criar' && <label className="marcar"><input type="checkbox" checked={aceito} onChange={e => setAceito(e.target.checked)} required /><span>Tenho 18 anos ou mais e li os Termos de uso e a Política de privacidade, abaixo.</span></label>}
    {err && <p role="alert" className="err">{err}</p>}{msg && <p role="status">{msg}</p>}
    <div className="acoes"><button disabled={ocupado}>{TEXTO[modo][1]}</button></div>
    <p>{modo !== 'entrar' && <button type="button" className="link" onClick={() => trocar('entrar')}>Já tenho conta</button>}
      {modo !== 'criar' && <button type="button" className="link" onClick={() => trocar('criar')}>Criar conta</button>}
      {modo !== 'recuperar' && <button type="button" className="link" onClick={() => trocar('recuperar')}>Esqueci minha senha</button>}</p></form>);
}

function ConfirmarEmail({ user, conferido }: { user: User; conferido: () => void }) {
  const [msg, setMsg] = useState('');
  async function conferir(avisar: boolean) { try { await user.reload(); if (user.emailVerified) { await user.getIdToken(true); conferido(); } else if (avisar) setMsg('Ainda não recebemos a confirmação. Abra o link do e-mail e tente de novo.'); } catch (x) { if (avisar) setMsg(mensagemDaConta(x)); } }
  // Quem volta do aplicativo de e-mail já encontra a tela seguinte.
  useEffect(() => { const f = () => { conferir(false); }; addEventListener('focus', f); return () => removeEventListener('focus', f); }, []);
  return (<><h2>Confirme seu e-mail</h2><p>Enviamos um link para <b>{user.email}</b>. Abra o link e volte aqui. Se não achar, veja a caixa de spam.</p>
    <div className="acoes"><button onClick={() => conferir(true)}>Já confirmei</button><button className="link" onClick={() => sendEmailVerification(user).then(() => setMsg('E-mail reenviado.'), x => setMsg(mensagemDaConta(x)))}>Reenviar e-mail</button><button className="link" onClick={() => signOut(auth)}>Sair</button></div>
    <p role="status">{msg}</p></>);
}

function Autenticador({ user, pronto, seguir }: { user: User; pronto: () => void; seguir: () => void }) {
  const [segredo, setSegredo] = useState<TotpSecret | null>(null), [codigo, setCodigo] = useState(''), [err, setErr] = useState(''), [falhou, setFalhou] = useState(''), [ocupado, setOcupado] = useState(false), [copiado, setCopiado] = useState('Copiar chave');
  useEffect(() => { multiFactor(user).getSession().then(s => TotpMultiFactorGenerator.generateSecret(s)).then(setSegredo).catch(e => {
    // Sem o recurso ligado no Firebase, ou sem internet, ninguém pode ficar trancado para fora.
    if (['auth/operation-not-allowed', 'auth/network-request-failed'].includes(codigoDe(e))) seguir(); else setFalhou(codigoDe(e) || 'erro');
  }); }, []);
  async function ligar(e: FormEvent) {
    e.preventDefault(); setErr(''); setOcupado(true);
    try { await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(segredo!, codigo), 'Autenticador'); return pronto(); } catch (x) { setErr(mensagemDaConta(x)); }
    setCodigo(''); setOcupado(false);
  }
  if (falhou) return (<><h2>Autenticador</h2><p>{falhou === 'auth/requires-recent-login' ? 'Para ligar o autenticador, entre de novo.' : 'O QR Code não pôde ser criado agora.'}</p><div className="acoes"><button onClick={() => signOut(auth)}>Entrar de novo</button>{falhou !== 'auth/requires-recent-login' && <button className="link" onClick={seguir}>Continuar sem ele desta vez</button>}</div></>);
  if (!segredo) return <p role="status">Preparando o QR Code…</p>;
  const endereco = segredo.generateQrCodeUrl(user.email!, 'GeneaBrasil'), qr = qrcode(0, 'M'); qr.addData(endereco); qr.make();
  // No celular não dá para fotografar a própria tela: o caminho de copiar a chave já vem aberto.
  return (<form onSubmit={ligar}><h2>Leia o QR Code</h2><h3>1. Cadastre no aplicativo autenticador</h3><p>No Google Authenticator, toque em <b>+</b>, em <b>Ler QR code</b>, e aponte para a imagem.</p>
    <img className="qr" src={qr.createDataURL(6, 24)} alt="QR Code para o aplicativo autenticador" />
    <details open={matchMedia('(pointer: coarse)').matches}><summary>Está neste mesmo celular?</summary>
      <ol><li>Toque em copiar a chave:<br /><code>{segredo.secretKey.match(/.{1,4}/g)!.join(' ')}</code><br /><button type="button" onClick={() => navigator.clipboard.writeText(segredo.secretKey).then(() => setCopiado('Chave copiada. Agora abra o autenticador'), () => setCopiado('Selecione a chave e copie'))}>{copiado}</button></li>
        <li>Abra o Google Authenticator, toque em <b>+</b> e em <b>Inserir chave de configuração</b>.</li><li>Em nome, escreva GeneaBrasil. Em chave, cole. Toque em <b>Adicionar</b>.</li></ol>
      <p className="nota">Não recarregue esta página no meio: a chave muda. Usa outro aplicativo? <a href={endereco}>Abrir no autenticador do aparelho</a></p></details>
    <h3>2. Traga os 6 números de lá</h3><p>O aplicativo mostra 6 números para GeneaBrasil, que mudam a cada 30 segundos. Toque neles para copiar e volte aqui.</p>
    <Codigo valor={codigo} mudar={setCodigo} />{err && <p role="alert" className="err">{err}</p>}
    <div className="acoes"><button disabled={ocupado}>Confirmar e entrar</button><button type="button" className="link" onClick={() => signOut(auth)}>Sair</button></div></form>);
}

/** Tudo o que vem antes do aplicativo: entrar, criar conta, recuperar a senha, confirmar o e-mail e ligar o autenticador. */
export default function Entrada({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined), [semFator, setSemFator] = useState(false), [legal, setLegal] = useState(false), [, redesenhar] = useReducer((n: number) => n + 1, 0), criando = useRef(false);
  useEffect(() => onAuthStateChanged(auth, async u => {
    const t = u && await u.getIdTokenResult().catch(() => null);
    if (t && Date.now() - Date.parse(t.authTime) > SESSAO) return void signOut(auth);
    setSemFator(false); if (!criando.current) setUser(u);
  }), []);
  useEffect(() => { if (user !== undefined) fimDaAbertura(); }, [user]);
  if (user === undefined) return null;
  const falta = !user ? <Acesso criando={criando} criada={() => setUser(auth.currentUser)} /> : !user.emailVerified ? <ConfirmarEmail user={user} conferido={redesenhar} />
    : DOIS_FATORES && !multiFactor(user).enrolledFactors.length && !semFator ? <Autenticador user={user} pronto={redesenhar} seguir={() => setSemFator(true)} /> : null;
  if (!falta) return <>{children}</>;
  return (<div className={legal ? 'folha' : 'folha entrada'}><header><Marca /><h1>GeneaBrasil AI</h1><p className="lema">Livro de assentos, sobrenomes e parentescos</p></header>
    <main><div hidden={legal}>{falta}</div>{legal && <Legal />}</main>
    <Rodape texto={legal ? 'Voltar' : 'Privacidade, termos e cookies'} legal={() => { setLegal(!legal); scrollTo(0, 0); }} /></div>);
}
