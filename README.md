# GeneaBrasil AI — Fase 1 (Fundação)

## Rodar
1. `cp .env.example .env` e preencher com os dados do app web do Firebase (projeto no plano **Spark**, sem cartão).
2. No console do Firebase: Authentication → ativar **E-mail/senha**; Firestore → criar banco; publicar `firestore.rules` (`firebase deploy --only firestore:rules`).
3. `npm install && npm run dev`

## Deploy automático (Cloudflare, sem cartão)
Cloudflare → Workers & Pages → Create → conectar este repositório GitHub.
Build: `npm run build` · Deploy: `npx wrangler deploy`. Variáveis `VITE_FIREBASE_*` nas configurações de build. Cada push na branch principal publica.
No Firebase Auth, adicionar o domínio `*.workers.dev` em "Domínios autorizados".

## Estado
Implementado e compilando: login, cadastro, recuperação de senha, exclusão de conta, organização pessoal + vínculo (membership), regras Firestore com isolamento, PWA, cache IndexedDB, contador local de cotas.
**Implementado (Fase 1, parte 2):** convites por e-mail (validade 7 dias, exigem e-mail verificado), papéis owner/admin/editor/viewer, alterar papel (dono), remover/sair, revogar convite.
**Pendente (não declarado pronto):** testes das regras (exigem emulador Firebase), testes E2E, perfil/preferências, verificação da instalação PWA.

## Testes das regras do Firestore
Requisitos: Node 18+ e **Java 11+** (o emulador do Firestore roda em Java).
```
npm install
npm run test:rules
```
O script sobe o emulador, roda `tests/firestore.rules.test.ts` (organização, convites, aceite, papéis, remoção, isolamento) e encerra. Estes testes foram escritos e checados quanto a tipos, **mas ainda não foram executados**; rode e corrija o que falhar antes de publicar as regras.
