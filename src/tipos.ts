export type Local = { nome: string; uf: string; percent: number; frequencia: number };
export type Censo = {
  nome: string; tipo: 'nome' | 'sobrenome'; frequencia: number; rank: number; idade?: number;
  ufs: Local[]; municipios: Local[]; similares: string[]; decadas: { decada: string; total: number }[];
};
export type Achado = { titulo: string; url: string; resumo: string; ano?: string };
export type Biografia = Achado & { nascimento?: string; local?: string; obito?: string; pai?: string; mae?: string };
export type Resultado = { censo: Censo[]; pessoas: Biografia[]; obras: Achado[]; artigos: Achado[]; falhas: string[] };
export type Consulta = { nome: string; sobrenome: string; lugar: string; de: string; ate: string };
export type Transcricao = {
  tipo: string; resumo: string; literal: string; moderna: string;
  pessoas: { nome: string; papel: string }[]; datas: string[]; lugares: string[]; duvidas: string[];
};
