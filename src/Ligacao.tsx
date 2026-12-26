import { useState } from 'react';
import { Analise } from './Analise';
import type { Procurar } from './App';
import { ancestrais, DOCUMENTOS, linhaDireta, nomeDe, type Pessoa, podeEstarViva } from './familia';
import { equivalentes } from './nomes';
import { ESTADOS_PROVA, type EstadoProva, estrangeiro, provar } from './prova';

const SELO: Record<EstadoProva, string> = { conferido: 'forte', transcrito: 'possivel', indicio: 'fraca', falta: 'fraca', conflito: 'incompativel' };
const VEREDITO: Record<EstadoProva, string> = {
  conferido: 'Todos os elos têm documento que você conferiu.', transcrito: 'Todos os elos têm documento, mas falta conferir alguns com o original.', indicio: 'Há elo apoiado só em indício. Ainda não é prova.',
  falta: 'Falta documento em pelo menos um elo.', conflito: 'Há documentos que se contradizem. Resolva isso antes de seguir.'
};
const Selo = ({ e }: { e: EstadoProva }) => <span className={`selo ${SELO[e]}`}>{ESTADOS_PROVA[e]}</span>;

/** Mostra, elo por elo, o que liga um antepassado à pessoa central e o que ainda falta achar. */
export function Ligacao({ pessoas, pessoa, procurar }: { pessoas: Pessoa[]; pessoa: Pessoa; procurar: Procurar }) {
  const [origem, setOrigem] = useState(''), mapa = new Map(pessoas.map(p => [p.id, p]));
  const acima = [...ancestrais(pessoa.id, mapa)].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!acima.length) return <p>Ligue {nomeDe(pessoa)} ao pai ou à mãe para montar a prova da ligação. Em Ler documento, a leitura de um batismo ou casamento propõe esses vínculos.</p>;
  const de = acima.some(([id]) => id === origem) ? origem : (acima.find(([id]) => estrangeiro(mapa.get(id)!)) ?? acima[0])[0], linha = linhaDireta(de, pessoa.id, mapa)!, c = provar(linha), ok = c.elos.filter(e => e.estado === 'conferido').length;
  const outros = equivalentes(linha[0].nome);
  // Quem pode estar vivo não vai às IAs, nem o nome.
  const mortos = linha.filter(p => !podeEstarViva(p, pessoas)), itens = mortos.flatMap(p => p.fontes.map(f => ({ titulo: `${nomeDe(p)}: ${DOCUMENTOS[f.tipo]}`, data: f.data, local: f.lugar, texto: [f.texto, ...Object.entries({ nome: f.ficha.nome, pai: f.ficha.pai, mãe: f.ficha.mae, cônjuge: f.ficha.conjuge, nascimento: f.ficha.nascimento, origem: f.ficha.local }).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('; ') })));
  return (<>
    <div className="filtros"><label>Antepassado<select value={de} onChange={e => setOrigem(e.target.value)}>{acima.map(([id, n]) => <option key={id} value={id}>{nomeDe(mapa.get(id)!)} ({n} {n > 1 ? 'gerações' : 'geração'})</option>)}</select></label></div>
    <h3>{linha.map(nomeDe).join(' → ')}</h3>
    <p><Selo e={c.estado} /> {VEREDITO[c.estado]} {ok} de {c.elos.length} elos provados.</p>
    <ol className="cadeia">{c.elos.map((e, i) => <li key={i}><h4>{e.titulo} <Selo e={e.estado} /></h4>
      <ul className="evidencias">{e.provas.map(x => <li key={x} className="favor">{x}</li>)}{e.contra.map(x => <li key={x} className="contra">{x}</li>)}</ul>
      {e.proximo && <p>{e.proximo.texto} {e.estado !== 'transcrito' && <button className="link" onClick={() => procurar(e.proximo!.busca.consulta, e.proximo!.busca.tipo)}>Procurar agora</button>}</p>}</li>)}</ol>
    {outros.length > 0 && <p className="nota">No exterior e nos navios, {linha[0].nome.split(' ')[0]} pode aparecer como {outros.slice(0, 6).map(n => n[0].toUpperCase() + n.slice(1)).join(', ')}.</p>}
    <p className="nota">Achou um registro em site que não permite consulta automática? Baixe ou fotografe a página e use Ler documento: ao aprovar, ele entra nesta cadeia.</p>
    {itens.length > 0 && <><h3>Análise das IAs</h3><p>Elas procuram contradições entre os documentos e o que ainda falta. Pessoas que podem estar vivas não são enviadas.</p>
      <Analise key={linha.map(p => p.id).join()} alvo={`Provar por documentos a linha ${mortos.map(nomeDe).join(' → ')}`} itens={itens} procurar={procurar} pronto /></>}
    <div className="acoes"><button onClick={() => print()}>Imprimir ou salvar em PDF</button></div>
  </>);
}
