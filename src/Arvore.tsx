import { ChangeEvent, FormEvent, useState } from 'react';
import { deGedcom, descendentes, nomeDe, paraGedcom, Pessoa, pessoaVazia } from './familia';
import type { Consulta } from './tipos';

type Props = { pessoas: Pessoa[]; guardar: (l: Pessoa[]) => void; procurar: (c: Partial<Consulta>) => void };
const CAMPOS = [['nome', 'Nome'], ['sobrenome', 'Sobrenome'], ['nascimento', 'Nascimento'], ['local', 'Lugar de nascimento'], ['obito', 'Falecimento']] as const;

export function Arvore({ pessoas, guardar, procurar }: Props) {
  const [raiz, setRaiz] = useState(''); const [edicao, setEdicao] = useState<Pessoa | null>(null); const [erro, setErro] = useState('');
  const mapa = new Map(pessoas.map(p => [p.id, p]));
  const inicio = mapa.get(raiz) ?? pessoas[0];

  // O caminho impede laço infinito em GEDCOM importado com erro.
  function ramo(p: Pessoa, papel: string, caminho: string[]) {
    const pais = [['pai', mapa.get(p.pai)], ['mãe', mapa.get(p.mae)]] as const;
    return (<li key={papel}><button className="pessoa" onClick={() => setEdicao(p)}><small>{papel}</small>{nomeDe(p)}
      <small>{[p.nascimento, p.local].filter(Boolean).join(', ')}</small></button>
      {caminho.length < 6 && pais.some(([, x]) => x && !caminho.includes(x.id)) &&
        <ul>{pais.map(([n, x]) => x && !caminho.includes(x.id) && ramo(x, n, [...caminho, x.id]))}</ul>}</li>);
  }
  function salvar(e: FormEvent) {
    e.preventDefault(); if (!edicao) return;
    guardar(mapa.has(edicao.id) ? pessoas.map(p => p.id === edicao.id ? edicao : p) : [...pessoas, edicao]); setEdicao(null);
  }
  function apagar(id: string) {
    if (!confirm('Apagar esta pessoa da árvore?')) return;
    guardar(pessoas.filter(p => p.id !== id).map(p => ({ ...p, pai: p.pai === id ? '' : p.pai, mae: p.mae === id ? '' : p.mae }))); setEdicao(null);
  }
  function exportar() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([paraGedcom(pessoas)], { type: 'text/plain' }));
    a.download = 'arvore.ged'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function importar(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    const novas = deGedcom(await f.text());
    setErro(novas.length ? '' : 'Nenhuma pessoa encontrada. O arquivo precisa ser GEDCOM (.ged) em UTF-8.');
    if (novas.length) { guardar([...pessoas, ...novas]); setRaiz(novas[0].id); }
  }
  const proibidos = edicao ? descendentes(edicao.id, pessoas) : new Set<string>();
  const genitor = (k: 'pai' | 'mae', rotulo: string) => <label>{rotulo}<select value={edicao![k]} onChange={e => setEdicao({ ...edicao!, [k]: e.target.value })}>
    <option value="">não sei</option>{pessoas.filter(p => !proibidos.has(p.id)).map(p => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}</select></label>;

  return (<section>
    <h2>Árvore da família</h2>
    <p className="nota">Fica guardada só neste navegador. Exporte de vez em quando para não perder.</p>
    <div className="acoes"><button onClick={() => setEdicao(pessoaVazia())}>Nova pessoa</button>
      <label className="arquivo">Importar GEDCOM<input type="file" accept=".ged,.gedcom" onChange={importar} /></label>
      {pessoas.length > 0 && <button onClick={exportar}>Exportar GEDCOM</button>}</div>
    {erro && <p role="alert" className="err">{erro}</p>}
    {edicao && <form className="card ficha" onSubmit={salvar}>
      <h3>{mapa.has(edicao.id) ? nomeDe(edicao) : 'Nova pessoa'}</h3>
      {CAMPOS.map(([k, r]) => <label key={k}>{r}<input value={edicao[k]} required={k === 'nome'} onChange={e => setEdicao({ ...edicao, [k]: e.target.value })} /></label>)}
      {genitor('pai', 'Pai')}{genitor('mae', 'Mãe')}
      <label className="larga">Notas e fontes<textarea rows={3} value={edicao.notas} onChange={e => setEdicao({ ...edicao, notas: e.target.value })} /></label>
      <div className="acoes larga"><button>Salvar</button>
        {edicao.sobrenome && <button type="button" onClick={() => procurar({ nome: edicao.nome, sobrenome: edicao.sobrenome })}>Procurar registros</button>}
        <button type="button" className="link" onClick={() => setEdicao(null)}>Fechar</button>
        {mapa.has(edicao.id) && <button type="button" className="link" onClick={() => apagar(edicao.id)}>Apagar</button>}</div>
    </form>}
    {inicio ? <><label>Começar por<select value={inicio.id} onChange={e => setRaiz(e.target.value)}>{pessoas.map(p => <option key={p.id} value={p.id}>{nomeDe(p)}</option>)}</select></label>
      <ul className="ramos">{ramo(inicio, 'início', [inicio.id])}</ul></>
      : <p>Comece por você: crie sua ficha, depois a dos seus pais, e ligue um ao outro.</p>}
  </section>);
}
