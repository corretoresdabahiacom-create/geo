# Auditoria e inventário (26/12/2026)

## Sistema
React 18 e Vite no navegador, Cloudflare Worker na API, Workers AI, D1 para saúde das fontes, Firebase para login. A árvore, os documentos e as investigações ficam no IndexedDB do navegador.

## O que existia antes desta versão
| Integração | Situação encontrada | O que mudou |
|---|---|---|
| IBGE, Wikidata, Internet Archive, Wikipédia | Reais e funcionando, mas em um arquivo só e entregues juntas no fim | Um adaptador por fonte, entrega progressiva, nova tentativa, limite e medição |
| Workers AI | Real e funcionando | Confiança, papéis familiares, correção humana. ChatGPT, Gemini e outras seis com chave própria, com o Claude conferindo |
| Firebase | Configurado; regras do Firestore ainda não publicadas | Sem mudança |
| Links externos | 8 acervos | 58 acervos, 24 países, filtrados por país e tipo |

Não havia integração simulada nem dado fictício. Problemas: sem painel de saúde, sem cruzamento de registros e sem proteção de pessoas vivas nos resultados.

## Conectores automáticos
| Fonte | Endereço | Autenticação | Dados | Limitação |
|---|---|---|---|---|
| IBGE | servicodados.ibge.gov.br/api/v3/nomes/2022 | Não | Nomes e sobrenomes | Usado pelo site oficial, sem documentação pública encontrada |
| Wikidata | wikidata.org/w/api.php | Não | Pessoas notáveis e filiação | Colaborativa |
| Wikipédia | pt.wikipedia.org/w/api.php | Não | Famílias e pessoas | Colaborativa |
| Internet Archive | archive.org/advancedsearch.php | Não | Livros e inventários | Catálogo |
| Arquivo.pt | arquivo.pt/textsearch | Não | Páginas portuguesas preservadas | Páginas, não registros |
| Biblioteca Digital Alemã | api.deutsche-digitale-bibliothek.de/2 | Respondeu sem chave | Processos nominais de emigração | Pode voltar a exigir chave gratuita |
| GND | lobid.org/gnd | Não | Pessoas, datas, profissão | Notáveis e autores |
| Riksarkivet | data.riksarkivet.se/api | Não | Catálogo sueco | Catálogo |
| Open Archives | api.openarch.nl/1.1 | Não | Registros civis transcritos | Sem resposta no dia do teste; formato conforme a documentação |
| The National Archives | discovery.nationalarchives.gov.uk/API | Não | Catálogo britânico | Sem resposta no dia do teste; formato conforme a documentação |

## Conectores prontos que esperam credencial
Escritos conforme a documentação e **ainda não testados com chave real**.
| Fonte | Segredo no Cloudflare | Como obter | Custo |
|---|---|---|---|
| Europeana | EUROPEANA_KEY | apis.europeana.eu | Gratuita |
| DPLA | DPLA_KEY | pro.dp.la/developers | Gratuita |
| NARA | NARA_KEY | archives.gov/research/catalog/help/api | Gratuita |
| FamilySearch | FAMILYSEARCH_KEY | Programa de parceiros em developers.familysearch.org | Exige aprovação |

`npx wrangler secret put NOME_DO_SEGREDO`, depois Fontes → Testar conexão.

## Sem integração automática, com pesquisa externa
- Recusam robôs ou não oferecem API aberta: SIAN, Hemeroteca, Digitarq, Antenati, PARES, Gallica, Find a Grave, BillionGraves, Geneanet, WikiTree, Library of Congress.
- Pagos: Ancestry e MyHeritage.
- Registro Civil (ON-RCPN, CRC Nacional, SIRC): acesso restrito a cartórios, órgãos públicos e convênios. O cidadão pede certidão em registrocivil.org.br.

## Avaliado e não adotado
PostgreSQL, OpenSearch, pgvector, Queues, KV e R2: não há base própria de registros para indexar nem processamento longo. Tesseract não lê manuscrito; Transkribus é por créditos. Reavaliar se o site passar a guardar documentos no servidor.
