import { DOCUMENTOS, nomeDe, type Pessoa } from './familia';
import { anoDe } from './vinculo';

export const CONSULTADO_EM = '26/12/2026';
type Ponto = { tipo: 'favor' | 'contra' | 'verificar'; texto: string };
type Base = { texto: string; url: string };
/** Data comparável: 17/01/1975 vira 19750117; só o ano vira o ano inteiro, com aviso de quem usa. */
const dia = (d: string): number | undefined => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d.trim()); if (m) return +m[3] * 1e4 + +m[2] * 100 + +m[1]; const a = anoDe(d); return a && a * 1e4 + 615; };
const antes = (p: Pessoa, limite: number) => { const d = dia(p.nascimento); return d === undefined ? undefined : d < limite; };

type Regra = { nome: string; via(geracao: number): string; examinar(linha: Pessoa[], hoje: number): Ponto[]; bases: Base[] };
export type PaisCidadania = 'PT' | 'IT' | 'ES' | 'DE' | 'PL' | 'FR' | 'AT';
const G = ['', 'filho ou filha', 'neto ou neta', 'bisneto ou bisneta', 'trineto ou trineta'];
export const nomeGeracao = (n: number) => G[n] ?? `${n}ª geração`;

export const REGRAS: Record<PaisCidadania, Regra> = {
  PT: {
    nome: 'Portugal',
    via: g => g === 1 ? 'Atribuição a filho de português' : g === 2 ? 'Atribuição a neto de português originário, com requisitos adicionais desde 19/05/2026' : g === 3 ? 'Naturalização de bisneto, com cinco anos de residência legal em Portugal' : 'Sem via direta: depende de uma geração intermediária obter primeiro',
    examinar: l => { const g = l.length - 1, p: Ponto[] = [];
      if (g === 1) p.push({ tipo: 'favor', texto: 'A lei prevê a atribuição a filhos de português.' });
      if (g === 2) p.push({ tipo: 'favor', texto: 'A lei prevê a atribuição a netos de português originário.' }, { tipo: 'verificar', texto: 'Netos precisam provar língua, cultura, história e valores, e não ter condenações graves, conforme a reforma de 2026.' });
      if (g === 3) p.push({ tipo: 'contra', texto: 'A via de bisneto exige residência legal em Portugal por pelo menos cinco anos.' });
      if (g >= 3) p.push({ tipo: 'verificar', texto: `Se ${nomeDe(l[l.length - 2])} estiver viva e obtiver antes, a contagem de gerações muda.` });
      p.push({ tipo: 'verificar', texto: 'A filiação costuma precisar ter sido estabelecida na menoridade. Confira a data do reconhecimento em cada certidão.' }); return p; },
    bases: [{ texto: 'Lei 37/81, republicada pela Lei Orgânica 1/2026, de 18 de maio (artigos 1.º e 6.º)', url: 'https://testecidadania.pt/guias/lei-da-nacionalidade-atualizada-artigos' }, { texto: 'O que mudou em 2026', url: 'https://www.migalhas.com.br/depeso/459450/nova-lei-da-nacionalidade-de-2026-o-que-realmente-mudou' }]
  },
  IT: {
    nome: 'Itália',
    via: g => g <= 2 ? 'Reconhecimento por pai, mãe, avô ou avó, se atendidas as condições da Lei 74/2025' : 'Pedidos feitos após 27/03/2025 param, em regra, na segunda geração',
    examinar: l => { const g = l.length - 1, p: Ponto[] = [];
      p.push(g <= 2 ? { tipo: 'favor', texto: 'Está dentro do limite de duas gerações.' } : { tipo: 'contra', texto: 'Está além de duas gerações. Pedido apresentado até 27/03/2025 segue a regra anterior; fora disso, só com exceção.' });
      p.push({ tipo: 'verificar', texto: 'Pai, mãe, avô ou avó precisa ter, ou ter tido ao falecer, exclusivamente a cidadania italiana. Quem nasceu no Brasil ou se naturalizou costuma não cumprir isso.' },
        { tipo: 'verificar', texto: 'Alternativa: pai ou mãe italiano que morou na Itália por dois anos seguidos, depois de se tornar cidadão e antes do nascimento do filho.' });
      l.slice(0, -1).forEach((x, i) => { if (x.sexo === 'F' && antes(l[i + 1], 19480101)) p.push({ tipo: 'verificar', texto: `${nomeDe(l[i + 1])} nasceu de mãe italiana antes de 1948: esses casos correm na Justiça italiana.` }); });
      p.push({ tipo: 'verificar', texto: 'A Corte Constitucional confirmou a reforma na sentença 63/2026, mas o tema segue em discussão. Confira decisões recentes.' }); return p; },
    bases: [{ texto: 'Lei 91/1992, artigo 3-bis, incluído pelo DL 36/2025, convertido na Lei 74/2025', url: 'https://cittadinanza.com/iure-sanguinis-riforma-2025.html' }, { texto: 'Corte Constitucional, sentença 63/2026', url: 'https://www.giustiziainsieme.it/articolo/4079-cittadinanza-iure-sanguinis-un-ripensamento-della-corte-costituzionale.php' }]
  },
  ES: {
    nome: 'Espanha',
    via: g => g === 1 ? 'Filho de espanhol: origem ou opção do artigo 20 do Código Civil' : 'A via de netos da Lei de Memória Democrática fechou em outubro de 2025',
    examinar: l => { const g = l.length - 1, p: Ponto[] = [];
      if (g === 1) p.push({ tipo: 'favor', texto: 'Filho de pai ou mãe espanhol na data do nascimento é espanhol de origem.' }, { tipo: 'verificar', texto: 'Se o pai ou a mãe nasceu na Espanha e já não era espanhol, existe a opção do artigo 20.' });
      else p.push({ tipo: 'contra', texto: 'O prazo para novos pedidos pela Lei de Memória Democrática terminou em outubro de 2025. Pedidos feitos no prazo continuam em análise.' }, { tipo: 'verificar', texto: 'Netos podem ter prazo reduzido de residência na Espanha. Confirme no consulado.' });
      return p; },
    bases: [{ texto: 'Ministério de Assuntos Exteriores: Lei 20/2022 e fim do prazo', url: 'https://www.exteriores.gob.es/es/Comunicacion/Exteriores-Explica/Paginas/2026_Articulos/La-Ley-de-Memoria-Democratica.aspx' }, { texto: 'Código Civil espanhol, artigos 17, 20 e 24', url: 'https://www.boe.es/buscar/act.php?id=BOE-A-1889-4763' }]
  },
  DE: {
    nome: 'Alemanha',
    via: () => 'Transmissão por descendência, geração a geração, pela lei em vigor em cada nascimento',
    examinar: (l, hoje) => { const p: Ponto[] = [];
      const a = anoDe(l[0].nascimento); if (a && a < 1885) p.push({ tipo: 'verificar', texto: `Emigração antes de 1904: quem ficava mais de dez anos fora costumava perder a cidadania alemã, salvo inscrição no consulado. Procure a data de saída de ${nomeDe(l[0])}.` });
      l.slice(0, -1).forEach((x, i) => { const f = l[i + 1];
        if (x.sexo === 'F' && antes(f, 19750101)) p.push(antes(f, 19490524) ? { tipo: hoje <= 20261231 ? 'verificar' : 'contra', texto: `${nomeDe(f)} nasceu de mãe alemã antes de 24/05/1949: a naturalização especial para esses casos só aceita pedidos recebidos até 31/12/2026.` }
          : { tipo: 'verificar', texto: `${nomeDe(f)} nasceu de mãe alemã casada antes de 1975: pode caber a declaração do § 5 StAG, até 19/08/2031.` });
        if (x.sexo === 'M' && antes(f, 19930701)) p.push({ tipo: 'verificar', texto: `${nomeDe(f)}: se os pais não eram casados, o pai alemão não transmitia antes de julho de 1993; pode caber declaração até 19/08/2031.` });
        if (i > 0 && antes(x, 20000101) === false) p.push({ tipo: 'contra', texto: `${nomeDe(x)} nasceu fora da Alemanha depois de 1999: o filho só é alemão se o nascimento for registrado na Alemanha ou no consulado no primeiro ano.` }); });
      return p; },
    bases: [{ texto: 'StAG, § 4 e § 5: representação alemã', url: 'https://uk.diplo.de/uk-en/citizenship-by-declaration/2472178' }, { texto: 'Corte de geração para nascidos no exterior', url: 'https://port-of-spain.diplo.de/tt-en/service/1019696-1019696' }, { texto: 'Prazo de 31/12/2026 para famílias anteriores a 1949', url: 'https://www.imidaily.com/europe/german-citizenship-descent-pre-1949-deadline/' }]
  },
  PL: {
    nome: 'Polônia',
    via: () => 'Confirmação da posse da cidadania polonesa pelo voivoda, sem limite fixo de gerações',
    examinar: l => { const p: Ponto[] = [], a = anoDe(l[0].nascimento);
      if (a && a < 1920) p.push({ tipo: 'verificar', texto: `A cidadania polonesa moderna começa com a lei de 1920. É preciso mostrar que ${nomeDe(l[0])} tinha domicílio na Polônia ou era cidadão depois disso.` });
      l.slice(0, -1).forEach((x, i) => { if (x.sexo === 'F' && antes(l[i + 1], 19510119)) p.push({ tipo: 'verificar', texto: `${nomeDe(l[i + 1])} nasceu antes de 1951: filhos de pais casados seguiam a cidadania do pai.` }); });
      p.push({ tipo: 'verificar', texto: 'Pela lei de 1920, assumir outra cidadania, cargo público ou serviço militar estrangeiro sem autorização fazia perder a polonesa, inclusive para cônjuge e filhos menores.' }); return p; },
    bases: [{ texto: 'Ministério do Interior da Polônia: confirmação e perda', url: 'https://www.gov.pl/web/mswia-en/confirmation-of-possession-or-loss-of-polish-citizenship' }]
  },
  FR: {
    nome: 'França',
    via: g => g === 1 ? 'Francês por filiação, artigo 18 do Código Civil' : 'Filiação geração a geração, com o limite do artigo 30-3',
    examinar: l => { const p: Ponto[] = [];
      if (l.length === 2) p.push({ tipo: 'favor', texto: 'É francês o filho de ao menos um genitor francês.' });
      p.push({ tipo: l.length > 2 ? 'contra' : 'verificar', texto: 'Se a família viveu mais de 50 anos fora da França sem agir como francesa (passaporte, registro consular), o artigo 30-3 impede a prova por filiação.' }); return p; },
    bases: [{ texto: 'Código Civil, artigos 18 e 30-3: Senado francês', url: 'https://www.senat.fr/questions/base/2025/qSEQ250102936.html' }, { texto: 'Corte de Cassação, 21/01/2026', url: 'https://www.dalloz-actualite.fr/document/civ-1re-21-janv-2026-fs-b-n-24-13921' }]
  },
  AT: {
    nome: 'Áustria',
    via: () => 'Descendência pela lei da data de nascimento, ou § 58c para descendentes de perseguidos do nazismo',
    examinar: l => { const p: Ponto[] = [];
      l.slice(0, -1).forEach((x, i) => { if (x.sexo === 'F' && antes(l[i + 1], 19830901)) p.push({ tipo: 'contra', texto: `${nomeDe(l[i + 1])} nasceu antes de 01/09/1983: com os pais casados, só o pai austríaco transmitia.` }); });
      p.push({ tipo: 'verificar', texto: 'Descendentes diretos de perseguidos pelo nazismo podem adquirir por declaração (§ 58c), sem limite de gerações.' }, { tipo: 'verificar', texto: 'Fora do § 58c, naturalizar-se em outro país costuma fazer perder a cidadania austríaca.' }); return p; },
    bases: [{ texto: 'Governo da Áustria: aquisição por descendência', url: 'https://www.oesterreich.gv.at/en/themen/menschen_aus_anderen_staaten/staatsbuergerschaft/Seite.260410.html' }, { texto: 'Governo da Áustria: § 58c', url: 'https://www.oesterreich.gv.at/themen/menschen_aus_anderen_staaten/staatsbuergerschaft/Erwerb-durch-Anzeige/Staatsbuergerschaft_Verfolgte_Nationalsozialismus_und-direkte_Nachkommen.html' }]
  }
};

export type Analise = { geracao: number; via: string; pontos: Ponto[]; cronologia: { ano?: number; texto: string; alerta?: boolean }[]; faltam: { pessoa: string; documento: string }[]; bases: Base[] };
/** `linha` vai do antepassado estrangeiro (primeiro) até quem pede (último). Aponta indícios; não declara direito. */
export function analisar(pais: PaisCidadania, linha: Pessoa[], hoje = new Date()): Analise {
  const r = REGRAS[pais], pontos: Ponto[] = [], h = hoje.getFullYear() * 1e4 + (hoje.getMonth() + 1) * 100 + hoje.getDate();
  linha.slice(0, -1).forEach((x, i) => { const f = linha[i + 1], n = dia(x.naturalizacao), nf = dia(f.nascimento);
    if (n && nf && n < nf) pontos.push({ tipo: 'contra', texto: `${nomeDe(x)} se naturalizou em ${x.naturalizacao}, antes do nascimento de ${nomeDe(f)}: a transmissão pode ter sido interrompida.` });
    else if (n) pontos.push({ tipo: nf ? 'favor' : 'verificar', texto: nf ? `${nomeDe(f)} nasceu antes da naturalização de ${nomeDe(x)}.` : `Falta a data de nascimento de ${nomeDe(f)} para comparar com a naturalização de ${nomeDe(x)}.` });
    else if (i === 0) pontos.push({ tipo: 'verificar', texto: `Não há naturalização registrada para ${nomeDe(x)}. Peça a Certidão Negativa de Naturalização ao Ministério da Justiça.` }); });
  linha.forEach(x => { if (!x.nascimento) pontos.push({ tipo: 'verificar', texto: `Falta a data de nascimento de ${nomeDe(x)}.` }); });
  linha.slice(0, -1).forEach(x => { if (!x.sexo) pontos.push({ tipo: 'verificar', texto: `Informe o sexo de ${nomeDe(x)}: algumas leis antigas tratavam pai e mãe de modo diferente.` }); });
  pontos.push(...r.examinar(linha, h));
  const cronologia = linha.flatMap((x, i) => [{ data: x.nascimento, texto: `Nasce ${nomeDe(x)}${x.local ? `, ${x.local}` : ''}` }, { data: x.casamento, texto: `Casamento de ${nomeDe(x)}` }, { data: x.naturalizacao, texto: `Naturalização de ${nomeDe(x)}`, alerta: i < linha.length - 1 }, { data: x.obito, texto: `Falece ${nomeDe(x)}` }])
    .filter(e => e.data).map(e => ({ d: dia(e.data) ?? 99999999, ano: anoDe(e.data), texto: e.texto, alerta: e.alerta })).sort((a, b) => a.d - b.d).map(({ d: _, ...e }) => e);
  const tem = (x: Pessoa, t: keyof typeof DOCUMENTOS) => x.fontes.some(f => f.tipo === t && f.natureza === 'documental');
  const faltam = linha.flatMap((x, i) => { const u = i === linha.length - 1; return ([['nascimento', true], ['casamento', !u || !!x.casamento], ['obito', !u && !!x.obito], ['naturalizacao', i === 0]] as const).filter(([t, precisa]) => precisa && !tem(x, t)).map(([t]) => ({ pessoa: nomeDe(x), documento: t === 'naturalizacao' ? 'certidão negativa (ou positiva) de naturalização' : `certidão de ${DOCUMENTOS[t]}` })); });
  const ordem = { contra: 0, verificar: 1, favor: 2 };
  return { geracao: linha.length - 1, via: r.via(linha.length - 1), pontos: pontos.sort((a, b) => ordem[a.tipo] - ordem[b.tipo]), cronologia, faltam, bases: r.bases };
}
