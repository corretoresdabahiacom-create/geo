import type { Consulta, Evento, Pais, Registro } from '../../src/tipos';
import { grafias } from '../../src/grafias';
import { ABERTOS } from './abertos';
import { type Conector, type Pedido, podeEstarViva, type Saida, type Segredos } from './base';
import { COM_CHAVE } from './comchave';

export const CONECTORES: Conector[] = [...ABERTOS, ...COM_CHAVE];
export const pedido = (c: Consulta, ip: string): Pedido => ({ ...c, ip, sobrenomes: [c.sobrenome, ...(c.grafias ? grafias(c.sobrenome).slice(0, 3).map(g => g.grafia) : [])].filter(Boolean) });

export function limpar(s: Saida, p: Pedido): { registros: Registro[]; ocultos: number } {
  const validos = (s.registros ?? []).filter(r => r.titulo && /^https?:\/\//.test(r.url ?? ''));
  const publicos = validos.filter(r => !r.viva && (!r.pessoa || !podeEstarViva(r.pessoa, r.data)));
  const ano = (d?: string) => +(/(?<!\d)(\d{4})(?!\d)/.exec(d ?? '')?.[1] ?? NaN);
  // Fora do período só sai quem tem ano de nascimento conhecido; sem data, fica e a comparação avisa.
  const noPeriodo = publicos.filter(r => { const n = ano(r.pessoa?.nascimento); return Number.isNaN(n) || (n >= +(p.de || 0) - 5 && n <= +(p.ate || 9999) + 5); });
  return { registros: noPeriodo, ocultos: validos.length - publicos.length };
}

export type Medida = { ms: number; erro?: string };
/** Dispara todas as fontes juntas e entrega cada uma assim que responde. A queda de uma não afeta as outras. */
export async function buscarEmTodas(p: Pedido, s: Segredos, ajustes: Map<string, { ativa: boolean; prioridade: number; parada?: boolean }>, livre: (id: string) => Promise<boolean>, entregar: (e: Evento) => void, medir: (id: string, m: Medida) => void) {
  await Promise.all(CONECTORES.map(async c => {
    const ev = (e: Omit<Evento, 'fonte' | 'nome'>) => entregar({ fonte: c.id, nome: c.nome, prioridade: ajustes.get(c.id)?.prioridade, ...e });
    if (ajustes.get(c.id)?.ativa === false) return ev({ estado: 'desligada' });
    if (c.segredo && !s[c.segredo]) return ev({ estado: 'sem_chave' });
    if ((p.pais && c.paises.length && !c.paises.includes(p.pais as Pais)) || (c.aceita && !c.aceita(p))) return ev({ estado: 'nao_se_aplica' });
    const t = Date.now();
    try {
      if (!(await livre(c.id))) throw new Error('Limite por minuto desta fonte atingido');
      // Fonte parada continua sendo consultada, mas não segura a busca por nove segundos.
      const saida = await (ajustes.get(c.id)?.parada ? Promise.race([c.buscar(p, s), new Promise<never>((_, nao) => setTimeout(() => nao(new Error('Fonte parada, ainda sem resposta')), 2500))]) : c.buscar(p, s)), ms = Date.now() - t;
      medir(c.id, { ms }); ev({ estado: 'ok', ms, censo: saida.censo, ...limpar(saida, p) });
    } catch (x) { const ms = Date.now() - t; console.error(c.id, (x as Error).message); medir(c.id, { ms, erro: (x as Error).message }); ev({ estado: 'erro', ms }); }
  }));
}
