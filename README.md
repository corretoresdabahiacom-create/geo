# GeneaBrasil AI

Busca genealógica em várias fontes, leitura de manuscritos por IA e árvore da família.

## Como funciona
- `worker/`: API no Cloudflare Worker. `GET /api/buscar` consulta IBGE (Censo 2022), Wikidata, Internet Archive e Wikipédia ao mesmo tempo. `POST /api/transcrever` e `POST /api/orientar` usam Workers AI.
- `src/`: página em React. A árvore fica no IndexedDB do navegador e entra e sai em GEDCOM.
- Login, organizações e equipe usam Firebase e só carregam se `VITE_FIREBASE_API_KEY` existir no build.

Nenhuma fonte da busca exige chave. O endpoint `api/v3/nomes/2022` do IBGE é o que o site oficial Nomes no Brasil usa, mas não achamos documentação pública dele: pode mudar sem aviso.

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
npm run test:rules                  # regras do Firestore; exige Java 11+
```
