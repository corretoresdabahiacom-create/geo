export type Local = { nome: string; uf: string; percent: number; frequencia: number };
export type Censo = {
  nome: string; tipo: 'nome' | 'sobrenome'; frequencia: number; rank: number; idade?: number;
  ufs: Local[]; municipios: Local[]; similares: string[]; decadas: { decada: string; total: number }[];
};

export const PAISES = {
  BR: 'Brasil', PT: 'Portugal', IT: 'Itália', ES: 'Espanha', DE: 'Alemanha', FR: 'França', PL: 'Polônia', AT: 'Áustria', US: 'Estados Unidos',
  GB: 'Reino Unido', IE: 'Irlanda', NL: 'Holanda', BE: 'Bélgica', CH: 'Suíça', SE: 'Suécia', NO: 'Noruega', UA: 'Ucrânia', RU: 'Rússia',
  JP: 'Japão', CA: 'Canadá', AR: 'Argentina', UY: 'Uruguai', PY: 'Paraguai', CL: 'Chile'
} as const;
export type Pais = keyof typeof PAISES;

export const TIPOS = {
  pessoa: 'Pessoa', civil: 'Nascimento, casamento ou óbito', cemiterio: 'Sepultamento', imigracao: 'Imigração', militar: 'Militar',
  documento: 'Documento de arquivo', jornal: 'Jornal', livro: 'Livro', pagina: 'Página da internet'
} as const;
export type Tipo = keyof typeof TIPOS;

/** De onde vem a informação. Só a própria pessoa usuária promove algo a "documental". */
export const NATUREZAS = {
  documental: 'Conferida em documento', transcrita: 'Transcrita de documento', usuario: 'Declarada por você',
  colaborativa: 'Base colaborativa', hipotese: 'Hipótese da IA', nao_verificada: 'Ainda não verificada'
} as const;
export type Natureza = keyof typeof NATUREZAS;

export type Ficha = {
  nome: string; nascimento?: string; local?: string; obito?: string; localObito?: string; sepultamento?: string; casamento?: string;
  pai?: string; mae?: string; conjuge?: string; profissao?: string; nacionalidade?: string;
};
export type Registro = {
  fonte: string; tipo: Tipo; natureza: Natureza; titulo: string; url: string; instituicao: string; pais?: Pais;
  resumo?: string; data?: string; local?: string; imagem?: string; pessoa?: Ficha;
  /** A fonte informa que a pessoa está viva: o registro não é mostrado. */
  viva?: boolean;
};
export const CAMPOS_CONSULTA = ['nome', 'sobrenome', 'lugar', 'de', 'ate', 'pai', 'mae', 'conjuge', 'casamento', 'obito', 'residencia', 'sepultamento', 'pais', 'grafias'] as const;
export type Consulta = Record<typeof CAMPOS_CONSULTA[number], string>;
/** Cada linha do fluxo de /api/buscar. */
export type Evento = { fonte: string; nome: string; estado: 'ok' | 'erro' | 'sem_chave' | 'desligada' | 'nao_se_aplica'; ms?: number; registros?: Registro[]; censo?: Censo[]; ocultos?: number; prioridade?: number };
export type EstadoFonte = {
  id: string; nome: string; instituicao: string; paises: Pais[]; dados: string; limite: string; docs: string; segredo?: string; temChave: boolean;
  ativa: boolean; prioridade: number; chamadas: number; erros: number; ms: number; entrada: number; saida: number; ultimoOk?: string; ultimoErro?: string; mensagem?: string;
};

export const PAPEIS = {
  principal: 'pessoa principal', pai: 'pai', mae: 'mãe', conjuge: 'cônjuge', avo_paterno: 'avô paterno', avo_paterna: 'avó paterna', avo_materno: 'avô materno',
  avo_materna: 'avó materna', padrinho: 'padrinho', filho: 'filho ou filha', madrinha: 'madrinha', testemunha: 'testemunha', outro: 'outro'
} as const;
export type Papel = keyof typeof PAPEIS;
export type Citada = { nome: string; papel: Papel; idade: string; profissao: string; nacionalidade: string; origem: string };
export type Transcricao = {
  tipo: string; resumo: string; literal: string; moderna: string; confianca: 'alta' | 'media' | 'baixa'; motor: string;
  evento: { data: string; lugar: string }; pessoas: Citada[]; datas: string[]; lugares: string[]; duvidas: string[];
};

/** Direitos do titular de dados, LGPD art. 18. */
export const DIREITOS = {
  acesso: 'Saber quais dados meus são tratados', correcao: 'Corrigir um dado', eliminacao: 'Apagar, bloquear ou anonimizar', oposicao: 'Não quero aparecer nos resultados', portabilidade: 'Receber meus dados', compartilhamento: 'Saber com quem são compartilhados', outro: 'Outro pedido'
} as const;
