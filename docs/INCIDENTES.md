# Resposta a incidentes

Vale para vazamento, acesso indevido, perda ou alteração de dados. Preencha: responsável técnico ______, jurídico ou encarregado ______.

## Primeira hora
1. Anote a hora em que soube. É dela que corre o prazo.
2. Contenha: `npm run painel` troca a senha do painel; troque também a senha da conta administradora; em Fontes, encerre as sessões; desligue a fonte afetada; `npx wrangler rollback` volta a versão. Chave de IA exposta: revogue no fornecedor e cadastre outra em Configurações. Se o `COFRE` vazou, revogue todas, troque com `npx wrangler secret put COFRE` e cadastre de novo.
3. Preserve: exporte a auditoria antes de mexer (`npx wrangler d1 export geneabrasil --remote --output=incidente.sql`) e guarde telas e horários.

## Gravidade
| Nível | Exemplo | Ação |
|---|---|---|
| Alta | Dados de contas ou pedidos expostos | Jurídico na hora |
| Média | Entrada no painel, sem dado pessoal | Conter e investigar no dia |
| Baixa | Tentativa barrada | Registrar |

## Comunicação
Se puder causar risco ou dano relevante, comunique ANPD e titulares em **3 dias úteis** (Resolução CD/ANPD 15/2024), com complemento em até 20 dias úteis. Agente de pequeno porte tem prazo em dobro: confirme o enquadramento com o jurídico. Não espere a investigação terminar. Nada é enviado automaticamente.

**À ANPD** (formulário no site): o que houve e quando, quando soube, dados e número de titulares, riscos, medidas tomadas, contato do encarregado, motivo de eventual demora.

**Ao titular:**
> Em [data] identificamos [o que houve]. Foram afetados estes dados seus: [quais]. O que isso pode causar: [riscos]. O que já fizemos: [medidas]. O que recomendamos: [trocar a senha, atenção a mensagens falsas]. Dúvidas: [contato].

## Registro
Guarde por **no mínimo 5 anos**, mesmo se não comunicado: data, descrição, dados e titulares, avaliação de risco, medidas, comunicação ou motivo de não comunicar.

## Depois
Causa raiz, correção com teste que falhe sem ela, e data da próxima revisão.
