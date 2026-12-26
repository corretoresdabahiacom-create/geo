# Mapa de tratamento de dados

**Precisa de validação por advogado.** Bases e prazos abaixo são a proposta técnica.

| Dado | Finalidade | Base proposta | Onde fica | Prazo | Quem recebe | Como apagar |
|---|---|---|---|---|---|---|
| Árvore, fotos, transcrições, investigações | Pesquisa da própria pessoa | Fora do servidor | Navegador | Até a pessoa apagar | Ninguém | Conta → Apagar tudo |
| Nomes, datas e lugares da busca | Consultar as fontes | Execução do serviço (art. 7º, V) | Memória; cache da Cloudflare | Até 1 dia no cache | Fontes consultadas | Expira |
| Foto enviada à IA | Transcrição | Execução do serviço | Não é gravada por nós | Durante a leitura | Cloudflare Workers AI; no uso de quem administra, também as IAs com chave ligada | Não há cópia |
| Registros enviados à análise por IA | Comparar registros e apontar contradições | Execução do serviço | Não é gravado por nós | Durante a análise | As mesmas da linha acima | Não há cópia |
| Chaves de IA | Uso por quem administra | Não é dado pessoal | D1, cifradas com AES-GCM; a senha do cofre é segredo do Cloudflare | Até apagar | Cada chave só vai à própria empresa | Configurações → Apagar chave |
| IP | Limites e segurança | Legítimo interesse (art. 7º, IX) | Memória | Minutos | Cloudflare | Expira |
| Código derivado do IP | Auditoria do painel | Legítimo interesse | D1 | 180 dias | Ninguém | Automático no login seguinte |
| E-mail, senha cifrada, chave do autenticador, datas de acesso | Conta | Execução de contrato | Firebase Auth | Até excluir a conta | Google | Conta → Excluir |
| E-mail e papel do membro, convites | Equipe | Execução de contrato | Firestore | Até sair, revogar ou excluir | Membros da organização | Sair ou excluir |
| E-mail e texto do pedido de titular | Atender direitos | Obrigação legal (art. 7º, II) | D1 | A definir com o jurídico | Quem administra | Manual |
| Pessoas em registros históricos | Pesquisa histórica | Legítimo interesse | Não é gravado | Cache de até 1 dia | Quem pesquisa | Pedido de oposição |

FamilySearch, se a chave for cadastrada, exige receber o IP de quem busca. Atualize a política antes de ligar.

## IAs com chave própria
Só quem entra no painel aciona ChatGPT, Gemini, Mistral, Groq, DeepSeek, Grok, OpenRouter e Claude. Cada uma ligada é mais um operador, quase sempre fora do Brasil (DeepSeek, na China). No nível gratuito do Gemini o Google usa o conteúdo para melhorar produtos, com possível leitura humana: não envie documento de pessoa viva por ele. Na prova da ligação, quem pode estar vivo é retirado antes do envio. Na leitura de documento a foto vai inteira: a escolha é de quem envia.

## Papéis e fornecedores
O dono do site é controlador. Cloudflare e Google são operadores e podem processar fora do Brasil: aceite e guarde os termos de tratamento de dados de cada um. Contratar fornecedor não transfere a responsabilidade.

## Atender um titular
1. Fontes → painel → Pedidos de titulares. O prazo registrado é de 15 dias.
2. Confirme a identidade pelo próprio e-mail da conta. Não peça documento sem necessidade.
3. Oposição a resultado: a correção definitiva é na fonte; oriente e, se preciso, desligue a fonte.
4. Responda por e-mail e marque como encerrado.

## Para o advogado decidir
- Identificação do responsável, encarregado e dados empresariais em `src/responsavel.ts`.
- Guarda de registros de acesso por seis meses (Marco Civil, art. 15): vale para pessoa jurídica com fins econômicos. Hoje o site não guarda IP. Se valer, é preciso implementar.
- ECA Digital (Lei 15.211/2025), em vigor desde 17/03/2026: avaliar se há acesso provável por menores.
- Teste de balanceamento do legítimo interesse e transferência internacional (Resolução CD/ANPD 19/2024).
- Contratos com desenvolvedores: confidencialidade e cessão de direitos. Separação entre patrimônio pessoal e da empresa.
