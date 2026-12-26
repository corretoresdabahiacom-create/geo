# Atualização das fontes e varredura trimestral

## Regra que não muda
**Nenhuma fonte é excluída, desligada ou trocada sem a autorização do dono do site.** Fonte parada continua na busca, com espera curta. Quem fizer a varredura propõe e espera a resposta.

## O que roda sozinho, a cada 6 horas (`worker/vigia.ts`)
- Pergunta a cada fonte conectada, sem cache, e compara o formato da resposta com o anterior.
- Confere uma parte dos endereços dos acervos externos por vez.
- Anota as mudanças em `/api/fontes` (`vigia` e `mudancas`). Nada pessoal é usado.

## Toda semana
1. Leia `/api/fontes`. Sem mudança aberta nem fonte com 3 falhas seguidas ou mais, pare aqui.
2. Confirme no site ou na documentação oficial da fonte. Só API ou exportação pública e permitida: nada de endpoint privado, credencial de terceiros, contorno de bloqueio ou raspagem contra os termos.
3. Corrija o conector em `worker/conectores/`, com teste. Endereço de acervo que mudou: corrija em `src/mundo.ts` ou `src/acervos.ts`.
4. `npm ci && npm run build && npm test && npm run auditar`. Só envie se tudo passar.

## A cada três meses
1. Tudo da lista semanal, para todas as fontes, com ou sem aviso.
2. Fontes novas: arquivos nacionais e estaduais, igrejas, imigração, jornais e bases abertas, no Brasil e nos países de origem. Inclua só as gratuitas, com acesso público permitido, testadas de verdade. Atualize `AUDITORIA.md`.
3. Regras de nacionalidade em `src/nacionalidade.ts`: confira cada uma na fonte oficial e atualize a data.
4. Segurança: `npm run auditar`, `npm run test:rules`, `tests/unit/ataques.test.ts`, cabeçalhos do site no ar, histórico do Git sem segredos, validade das ações do GitHub, modelos de IA aposentados em `src/ias.ts`, textos de privacidade iguais ao que o sistema faz.
5. Relatório ao dono: o que mudou, o que foi corrigido, o que não foi testado e a lista de propostas que esperam resposta, inclusive exclusões.
