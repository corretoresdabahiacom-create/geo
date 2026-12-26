# GeneaBrasil AI

Busca genealógica em várias fontes, leitura de manuscritos por IA e árvore da família.

## Como funciona
- `worker/conectores/`: um adaptador por fonte. Para acrescentar uma fonte, crie um objeto `Conector` e inclua em `ABERTOS` ou `COM_CHAVE`.
- `worker/painel.ts`: saúde, ligar e desligar fontes (D1). `worker/ia.ts`: Workers AI para todos; Claude só para quem administra.
- `src/nomes.ts`, `src/grafias.ts`, `src/vinculo.ts`: comparação de nomes, grafias e cruzamento de registros.
- `src/familia.ts`, `src/gedcom.ts`, `src/nacionalidade.ts`: árvore, GEDCOM 5.5.1, 7 e X, e regras de nacionalidade com fonte e data.
- `src/prova.ts`: cadeia documental entre antepassado e descendente.
- `worker/acesso.ts`: segundo fator, sessão e auditoria do painel.
- Inventário das fontes em `AUDITORIA.md`. Segurança em `docs/SEGURANCA.md`, dados pessoais em `docs/LGPD.md`, incidentes em `docs/INCIDENTES.md`.
- Banco: `npx wrangler d1 migrations apply geneabrasil --remote`.

## Segredos (nunca no código)
```
npm run painel                              # cria a senha e o segundo fator do painel em Fontes
npx wrangler secret put ANTHROPIC_API_KEY   # opcional; cobrado por uso pela Anthropic
```
`LIMITE_IA_DIA`, `LIMITE_CLAUDE_DIA` e `MODELO_CLAUDE` ficam em `wrangler.jsonc`.

## Publicar no Cloudflare
1. Workers & Pages → `geoneologia` → Settings → Build: conecte este repositório.
2. Build command `npm run build`; deploy command `npx wrangler deploy`.
3. Cada push na branch principal publica. O Workers AI e os limites de uso já estão em `wrangler.jsonc`.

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
