# Segurança: situação, evidências e riscos (26/12/2026)

Arquitetura: página estática e API em Cloudflare Workers, medidas e auditoria em D1, login e equipes em Firebase. Não há Supabase nem PostgreSQL: onde o requisito fala em RLS, valem as regras do Firestore (`firestore.rules`).

## Situação por requisito
APROVADO só quando houve teste executado.

| Requisito | Situação | Evidência | Pendência |
|---|---|---|---|
| Isolamento (RLS) | APROVADO no emulador | `npm run test:rules`: 36 testes de regras e invasões | Regras publicadas em 26/12/2026; leitura e escrita sem login recusadas no banco real (403) |
| Senhas | PARCIAL | Hash feito pelo Firebase; 12 caracteres e checagem de vazamento na tela, testadas | Exigir 12 no console: a tela pode ser contornada, e o servidor hoje aceita 6 |
| Recuperação de conta | PARCIAL | Mensagem única; tokens de uso único são do Firebase | Testar no projeto real |
| Sessões | APROVADO no emulador | 30 dias no servidor; trocar a senha derruba a antiga; painel com 1 hora e revogação | Lista de aparelhos da conta exige servidor com Admin SDK |
| Acesso ao painel | APROVADO em teste local | Exige login do Firebase da conta administradora, com e-mail confirmado, mais a senha do painel. O autenticador está desligado (ver MFA das contas). Assinatura, projeto e prazo conferidos no servidor; 14 logins falsos recusados | O e-mail fica no segredo `ADMIN_EMAIL`, fora do código |
| MFA das contas | DESLIGADO a pedido, em 26/12/2026 | O dono do site pediu para desligar por enquanto. O código continua pronto, com testes | Risco aceito: quem descobrir a senha entra na conta. Para religar: `DOIS_FATORES = true` em `src/doisFatores.ts`, publicar, e `state: ENABLED` em `mfa.providerConfigs` no projeto |
| APIs | APROVADO | `tests/unit/ataques.test.ts` e 440 pedidos hostis simultâneos no servidor local | |
| Cabeçalhos HTTP | APROVADO | `public/_headers`, sem violação de CSP no navegador | |
| Segredos | APROVADO | Histórico do Git verificado; a única chave é a web do Firebase, pública por natureza | |
| Cofre das chaves de IA | APROVADO em teste local | AES-GCM com o nome da IA autenticado, chave nunca devolvida à tela, erro do fornecedor nunca repassado (`tests/unit/ias.test.ts`) | Nenhuma chave verdadeira foi usada nos testes |
| Auditoria do painel | APROVADO | Gatilhos impedem editar ou apagar antes de 180 dias; IP pseudonimizado | Quem administra a conta Cloudflare ainda pode alterar o banco |
| Exclusão de conta | APROVADO no emulador | `tests/conta.rules.test.ts`: nada resta no banco nem no login | |
| LGPD | PARCIAL | `docs/LGPD.md`, política, pedidos com protocolo | Identificar o responsável; validação jurídica |
| Cookies | NÃO APLICÁVEL (banner) | Só há armazenamento necessário; política publicada | |
| Incidentes | PARCIAL | `docs/INCIDENTES.md` | Nomear responsáveis e simular |
| Backups | PARCIAL | Cópia e restauração da árvore testadas no navegador; D1 tem Time Travel | Firestore no plano gratuito não tem backup agendado |
| Pagamentos e contratação | NÃO APLICÁVEL | O site não cobra | Rever se houver plano pago |
| Dependências | APROVADO em produção | `npm audit --omit=dev`: 0 | 9 moderadas em ferramentas de desenvolvimento, sem correção publicada |

## O que foi encontrado e corrigido
| Gravidade | Problema | Correção |
|---|---|---|
| Alta | Membro removido voltava com o convite antigo | Convite é gasto na mesma operação |
| Alta | Registros do servidor guardavam a URL da busca, com nomes | `invocation_logs: false` |
| Alta | Excluir a conta deixava e-mail e organização | Exclusão completa, com senha |
| Alta | Painel só com senha, guardada no navegador | Conta com autenticador mais senha, cookie HttpOnly, bloqueio progressivo |
| Média | Mensagem de erro podia gravar trecho de documento no D1 | Mensagem fixa |
| Média | Teto da IA furado por pedidos simultâneos | Reserva atômica no banco |
| Média | IPv6 contornava limites | Limite por bloco /64 |
| Média | Outro site podia usar a API | Conferência de `Origin` e `Sec-Fetch-Site`, só JSON |
| Média | Pessoas vivas vindas da Wikipédia | Filtro pela categoria da própria Wikipédia |
| Média | Sem CSP, HSTS nem antiquadro | `_headers` |
| Média | 36 pacotes vulneráveis, 6 críticos | Atualizados |
| Média | Batismo do filho contava como certidão do pai | Documento só prova o fato de quem é o principal |
| Baixa | Convite sem prazo máximo, campos livres na organização, erros crus do Firebase | Regras e mensagens |

## Riscos que continuam
- A árvore fica sem cifra no navegador: quem usa o mesmo computador vê.
- Muitos IPs diferentes ainda podem esgotar a cota gratuita da IA no dia. O teto evita custo, não a indisponibilidade.
- Páginas e documentos sem data de nascimento podem citar pessoa viva.
- O bloqueio de força bruta das contas é o do Firebase.
- Quem tiver acesso à conta Cloudflare pode publicar código que abra o cofre das IAs. Crie chaves só para este site, com teto de gasto no fornecedor.
- Um documento pode trazer texto que tenta dar ordens à IA. As respostas são só texto mostrado como hipótese, registros inexistentes são descartados e nada é gravado sem a pessoa.
- A entrada obrigatória é da tela: a API de busca continua respondendo sem conta, com limite de uso, e só devolve registros públicos. Depois de ligar o TOTP, exigir `sign_in_second_factor` nas regras do Firestore fecha o caminho de quem contornar a tela.
- Não houve teste de invasão por terceiro independente.

## Manutenção
- A cada push: testes, CodeQL e auditoria de pacotes (`.github/workflows/seguranca.yml`). Dependabot semanal.
- A cada 6 horas o servidor confere as fontes (`worker/vigia.ts`). A varredura trimestral segue `docs/VARREDURA.md`.
- Todo mês: ver sessões, auditoria e pedidos em Fontes. Trimestral: `npm run painel` para trocar o acesso, rever membros do GitHub, Cloudflare e Firebase. Anual: teste externo.
- Indicadores: tentativas de entrada sem sucesso, dias com teto de IA atingido, pedidos de titular fora do prazo, pacotes com falha alta.
- Voltar atrás: `npx wrangler rollback`. A migração 0002 só cria tabelas novas; para desfazer, apague `sessao`, `codigo_usado`, `auditoria` e `pedido_titular`. A 0003 também: `ia`, `vigia` e `mudanca`.
