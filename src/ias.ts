/** IAs que podem ajudar, na ordem em que são chamadas. O Claude fica por último porque confere as outras. */
export type Ia = { nome: string; empresa: string; base: string; modelo: string; prefere: RegExp; ve: boolean; chaves: string; aviso: string };
export const IAS = {
  openai: { nome: 'ChatGPT', empresa: 'OpenAI', base: 'https://api.openai.com/v1', modelo: 'gpt-6-luna', prefere: /^gpt-\d[\d.]*-(luna|mini|nano|terra)$/, ve: true, chaves: 'https://platform.openai.com/api-keys', aviso: 'Paga por uso. A assinatura do ChatGPT não inclui a API.' },
  gemini: { nome: 'Gemini', empresa: 'Google', base: 'https://generativelanguage.googleapis.com/v1beta/openai', modelo: 'gemini-3.8-flash', prefere: /^gemini-[\d.]+-flash(-lite)?$/, ve: true, chaves: 'https://aistudio.google.com/apikey', aviso: 'Tem nível gratuito, mas nele o Google usa o conteúdo para melhorar seus produtos, com possível leitura humana.' },
  mistral: { nome: 'Mistral', empresa: 'Mistral AI', base: 'https://api.mistral.ai/v1', modelo: 'mistral-small-latest', prefere: /^mistral-(small|medium)-latest$/, ve: true, chaves: 'https://console.mistral.ai/api-keys', aviso: 'Confira no site se o plano escolhido usa seus dados para treino.' },
  groq: { nome: 'Groq', empresa: 'Groq', base: 'https://api.groq.com/openai/v1', modelo: 'qwen/qwen3.8-27b', prefere: /qwen|gpt-oss-120b/, ve: true, chaves: 'https://console.groq.com/keys', aviso: 'Tem nível gratuito com limite diário pequeno.' },
  deepseek: { nome: 'DeepSeek', empresa: 'DeepSeek', base: 'https://api.deepseek.com/v1', modelo: 'deepseek-chat', prefere: /flash|chat/, ve: false, chaves: 'https://platform.deepseek.com/api_keys', aviso: 'Paga por uso. Os dados são processados na China.' },
  xai: { nome: 'Grok', empresa: 'xAI', base: 'https://api.x.ai/v1', modelo: 'grok-4.3', prefere: /^grok-[\d.]+$/, ve: true, chaves: 'https://console.x.ai', aviso: 'Paga por uso.' },
  openrouter: { nome: 'OpenRouter', empresa: 'OpenRouter', base: 'https://openrouter.ai/api/v1', modelo: 'google/gemma-4-31b-it:free', prefere: /:free$/, ve: true, chaves: 'https://openrouter.ai/keys', aviso: 'Uma chave para centenas de modelos, alguns gratuitos. A política de dados varia por modelo.' },
  claude: { nome: 'Claude', empresa: 'Anthropic', base: 'https://api.anthropic.com/v1', modelo: 'claude-haiku-5-5', prefere: /haiku/, ve: true, chaves: 'https://platform.claude.com/settings/keys', aviso: 'Paga por uso. A assinatura do Claude não inclui a API. É quem confere o trabalho das outras.' }
} satisfies Record<string, Ia>;
export type IdIa = keyof typeof IAS;
export const nomeIa = (id: string) => (IAS as Record<string, Ia>)[id]?.nome ?? (id === 'workersai' ? 'IA gratuita' : id);

export type EstadoIa = { id: IdIa; final: string; modelo: string; teto: number; ativa: boolean; hoje: number; erros: number; entrada: number; saida: number; mensagem?: string };

/** O que se manda às IAs: um alvo e registros numerados. Elas só podem se referir a eles pelo número. */
export type ItemAnalise = { titulo: string; data?: string; local?: string; texto?: string; fonte?: string };
export type Relacao = 'provavel' | 'possivel' | 'improvavel';
export type BuscaSugerida = { nome: string; sobrenome: string; lugar: string; de: string; ate: string; pais: string; motivo: string };
export type Parecer = { resumo: string; itens: { n: number; relacao: Relacao; porque: string }[]; buscas: BuscaSugerida[]; cuidados: string[] };
export type Conferencia = { ia: string; confiavel: boolean; observacao: string };
/** Linhas do fluxo de /api/analisar. */
export type EtapaAnalise = { etapa: 'inicio'; ias: string[]; conferente: string | null } | { etapa: 'ia'; ia: string; ms: number; parecer?: Parecer; erro?: string } | { etapa: 'final'; parecer: Parecer; por: string; conferencias: Conferencia[]; erro?: string } | { etapa: 'falha'; erro: string };
