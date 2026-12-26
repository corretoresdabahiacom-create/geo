import { useEffect, useState } from 'react';
import { fluxo } from './api';
import type { Procurar } from './App';
import { type EtapaAnalise, type ItemAnalise, nomeIa, type Relacao } from './ias';
import { NATUREZAS, type Pais, PAISES } from './tipos';

const RELACAO: Record<Relacao, [string, string]> = { provavel: ['Provável', 'forte'], possivel: ['Possível', 'possivel'], improvavel: ['Improvável', 'fraca'] };
type De<E> = Extract<EtapaAnalise, { etapa: E }>;

/** Mostra cada IA trabalhando, o que a conferente disse de cada uma e o resultado. */
export function Analise({ alvo, itens, pronto, procurar, sozinha }: { sozinha?: string; alvo: string; itens: (ItemAnalise & { url?: string })[]; pronto: boolean; procurar: Procurar }) {
  const [etapas, setEtapas] = useState<EtapaAnalise[]>([]), [enviados, setEnviados] = useState(itens), [rodando, setRodando] = useState(false), [erro, setErro] = useState('');
  async function rodar() {
    setEtapas([]); setErro(''); setRodando(true); setEnviados(itens);
    try { await fluxo<EtapaAnalise>('analisar', e => setEtapas(l => [...l, e]), { alvo, itens: itens.map(({ url: _, ...x }) => x) }); } catch (e) { setErro((e as Error).message); }
    setRodando(false);
  }
  // Com `sozinha`, roda quando o assunto muda, depois de uma pausa para não chamar as IAs a cada tecla.
  useEffect(() => { if (!sozinha || !pronto) return; const t = setTimeout(rodar, 1500); return () => clearTimeout(t); }, [sozinha]);
  const inicio = etapas.find((e): e is De<'inicio'> => e.etapa === 'inicio'), final = etapas.find((e): e is De<'final'> => e.etapa === 'final'), falha = etapas.find((e): e is De<'falha'> => e.etapa === 'falha'), ias = etapas.filter((e): e is De<'ia'> => e.etapa === 'ia');
  return (<>
    <div className="acoes"><button onClick={rodar} disabled={rodando || !pronto}>{rodando ? 'Analisando…' : final ? 'Analisar de novo' : 'Pedir análise'}</button></div>
    <div aria-live="polite">
      {inicio && <ul className="evidencias">{inicio.ias.map(id => { const r = ias.find(x => x.ia === id), c = final?.conferencias.find(x => x.ia === id); return <li key={id} className={!r ? '' : r.erro || c?.confiavel === false ? 'contra' : 'favor'}>{nomeIa(id)}: {!r ? 'lendo os registros…' : r.erro ?? `respondeu em ${(r.ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} s`}{c && `. ${nomeIa(inicio.conferente!)} conferiu: ${c.observacao}`}</li>; })}
        {inicio.conferente && <li className={!final ? '' : final.por === inicio.conferente ? 'favor' : 'contra'}>{nomeIa(inicio.conferente)}: {final ? final.erro ?? 'conferiu tudo com os registros' : ias.length < inicio.ias.length ? 'espera as outras para conferir' : 'conferindo com os registros…'}</li>}</ul>}
      {(erro || falha) && <p role="alert" className="err">{erro || falha!.erro}</p>}
      {final && <>
        <p>{final.parecer.resumo}</p>
        {final.parecer.itens.length > 0 && <ul className="achados">{[...final.parecer.itens].sort((a, b) => Object.keys(RELACAO).indexOf(a.relacao) - Object.keys(RELACAO).indexOf(b.relacao)).map(i => { const x = enviados[i.n - 1]; return <li key={i.n}><span className={`selo ${RELACAO[i.relacao][1]}`}>{RELACAO[i.relacao][0]}</span> {x?.url ? <a href={x.url} target="_blank" rel="noreferrer">{x.titulo}</a> : x?.titulo}<p>{i.porque}</p></li>; })}</ul>}
        {final.parecer.cuidados.length > 0 && <><h3>Cuidados</h3><ul>{final.parecer.cuidados.map(c => <li key={c}>{c}</li>)}</ul></>}
        {final.parecer.buscas.length > 0 && <><h3>Próximas buscas</h3><ul>{final.parecer.buscas.map((b, i) => <li key={i}><button className="link" onClick={() => procurar({ nome: b.nome, sobrenome: b.sobrenome, lugar: b.lugar, de: b.de, ate: b.ate, pais: b.pais, grafias: '1' })}>{[`${b.nome} ${b.sobrenome}`.trim(), b.lugar, b.pais && PAISES[b.pais as Pais], (b.de || b.ate) && `${b.de || '?'} a ${b.ate || '?'}`].filter(Boolean).join(', ')}</button><p>{b.motivo}</p></li>)}</ul></>}
        <p className="nota">{NATUREZAS.hipotese}. {final.por === 'maioria' ? 'Resultado pela opinião da maioria.' : `Texto final: ${nomeIa(final.por)}.`} Confira os documentos antes de anotar na árvore.</p></>}
    </div></>);
}
