# GeneaBrasil AI

Busca genealógica em várias fontes, leitura de manuscritos por IA e árvore da família.

## Como funciona
- `worker/conectores/`: um adaptador por fonte. Para acrescentar uma fonte, crie um objeto `Conector` e inclua em `ABERTOS` ou `COM_CHAVE`.
- `worker/painel.ts`: saúde, ligar e desligar fontes (D1). `worker/ia.ts`: Workers AI para todos; as outras só para quem administra.
- `src/ias.ts`, `worker/cofre.ts`, `worker/conselho.ts`: catálogo das IAs, cofre das chaves e a rodada em que ChatGPT, Gemini e as outras respondem e o Claude confere.
- `worker/vigia.ts`: confere as fontes a cada 6 horas e anota mudanças. Regras em `docs/VARREDURA.md`.
- `public/tema.js` e o fim de `src/style.css`: quatro estilos, claro e escuro.
- `src/nomes.ts`, `src/grafias.ts`, `src/vinculo.ts`: comparação de nomes, grafias e cruzamento de registros.
- `src/familia.ts`, `src/gedcom.ts`, `src/nacionalidade.ts`: árvore, GEDCOM 5.5.1, 7 e X, e regras de nacionalidade com fonte e data.
- `src/Quadro.tsx`, `src/dicas.ts`: quadro que cresce a partir da pessoa, dicas, tarefas e aviso de caminho de cidadania.
- `src/sobrenomes.ts`: de onde veio cada sobrenome, irmãos com sobrenomes diferentes e o nome provável de quem falta.
- `src/prova.ts`: cadeia documental entre antepassado e descendente.
- `worker/acesso.ts`: conta administradora, sessão e auditoria do painel.
- Inventário das fontes em `AUDITORIA.md`. Segurança em `docs/SEGURANCA.md`, dados pessoais em `docs/LGPD.md`, incidentes em `docs/INCIDENTES.md`.
- Banco: `npx wrangler d1 migrations apply geneabrasil --remote`.

## Segredos (nunca no código)
```
npm run painel                              # cria a senha do painel e o cofre das chaves de IA
npx wrangler secret put ADMIN_EMAIL         # conta do site que pode abrir o painel; precisa de autenticador
```
As chaves das IAs são cadastradas no site, em Configurações, e ficam cifradas no D1. `LIMITE_IA_DIA`, da IA gratuita, fica em `wrangler.jsonc`.

## Publicar no Cloudflare
Do computador: `npm run build`, `npx wrangler d1 migrations apply geneabrasil --remote`, `npx wrangler deploy`.

Automático: com o segredo `CLOUDFLARE_API_TOKEN` no GitHub (Settings → Secrets and variables → Actions), cada push na `main` que passar nos testes é publicado por `.github/workflows/seguranca.yml`. Sem o segredo, essa etapa é pulada.

## Login (Firebase, projeto `geneabrasil`)
A configuração web está em `.env.production`, que o build lê sozinho; não é preciso cadastrar variáveis no Cloudflare. Ela é pública: a proteção está em `firestore.rules`.
1. Authentication → Método de login: ative E-mail/senha. Em Configurações → Domínios autorizados, inclua o domínio do site.
2. Publique as regras com `npx firebase deploy --only firestore:rules`.

## Desenvolvimento
```
npm install
npm run build && npx wrangler dev   # página e API; a IA pede login no Cloudflare
npm test                            # motor de busca, GEDCOM e grafias
npm run test:rules                  # regras, invasões e conta nos emuladores; exige Java 25
```
