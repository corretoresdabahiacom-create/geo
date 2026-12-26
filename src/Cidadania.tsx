import { useState } from 'react';
import { ancestrais, linhaDireta, nomeDe, type Pessoa } from './familia';
import { analisar, CONSULTADO_EM, nomeGeracao, type PaisCidadania, REGRAS } from './nacionalidade';

const ROTULO = { contra: 'Obstáculo', verificar: 'Verificar', favor: 'A favor' };
export function Cidadania({ pessoas, inicial }: { pessoas: Pessoa[]; inicial?: { pais: string; eu: string; origem: string } }) {
  const [pais, setPais] = useState((inicial?.pais ?? 'PT') as PaisCidadania), [quem, setQuem] = useState(inicial?.eu ?? ''), [origem, setOrigem] = useState(inicial?.origem ?? '');
  const mapa = new Map(pessoas.map(p => [p.id, p])), eu = mapa.get(quem), acima = eu ? [...ancestrais(eu.id, mapa)].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]) : [];
  const linha = eu && origem && acima.some(([id]) => id === origem) ? linhaDireta(origem, eu.id, mapa) : null, a = linha && analisar(pais, linha);
  return (<section>
    <h2>Cidadania por descendência</h2>
    <p>Escolha quem pede e o antepassado estrangeiro. A análise usa a sua árvore, aponta indícios e lista os documentos que faltam.</p>
    <p className="nota">Não é parecer jurídico e não declara direito. Regras consultadas em {CONSULTADO_EM}; confirme no consulado ou com advogado.</p>
    {pessoas.length < 2 ? <p>Monte na Árvore a linha entre você e o antepassado, com pai e mãe ligados.</p> : <div className="filtros">
      <label>Quem pede<select value={quem} onChange={e => { setQuem(e.target.value); setOrigem(''); }}><option value="">escolha…</option>{pessoas.map(p => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}</select></label>
      <label>Antepassado estrangeiro<select value={origem} onChange={e => setOrigem(e.target.value)} disabled={!acima.length}><option value="">{eu && !acima.length ? 'sem antepassados ligados' : 'escolha…'}</option>{acima.map(([id, n]) => <option key={id} value={id}>{nomeDe(mapa.get(id)!)} ({n} {n > 1 ? 'gerações' : 'geração'})</option>)}</select></label>
      <label>País<select value={pais} onChange={e => setPais(e.target.value as PaisCidadania)}>{Object.entries(REGRAS).map(([k, r]) => <option key={k} value={k}>{r.nome}</option>)}</select></label></div>}
    {a && linha && <>
      <h3>{nomeDe(eu!)}, {nomeGeracao(a.geracao)} de {nomeDe(linha[0])}</h3><p>Via possível em {REGRAS[pais].nome}: {a.via}.</p>
      <ul className="pontos">{a.pontos.map((p, i) => <li key={i} className={p.tipo}><b>{ROTULO[p.tipo]}</b> {p.texto}</li>)}</ul>
      <h3>Linha de transmissão</h3><ol className="tempo">{a.cronologia.map((c, i) => <li key={i} className={c.alerta ? 'alerta' : ''}><b>{c.ano ?? 's/d'}</b><span>{c.texto}</span></li>)}</ol>
      <h3>Documentos que faltam conferir</h3>{a.faltam.length ? <ul>{a.faltam.map((f, i) => <li key={i}>{f.pessoa}: {f.documento}</li>)}</ul> : <p>Todos os documentos principais estão marcados como conferidos.</p>}
      <h3>Base consultada em {CONSULTADO_EM}</h3><ul>{a.bases.map(b => <li key={b.url}><a href={b.url} target="_blank" rel="noreferrer">{b.texto}</a></li>)}</ul></>}
    <p className="nota">Outros países com transmissão por descendência ainda não têm regras aqui: consulte o consulado.</p>
  </section>);
}
