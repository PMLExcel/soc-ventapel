# Consultas registradas

Cada app executa SQL apenas por consultas nomeadas, registradas no workspace e parametrizadas (`$1`, `$2`, …). O código no repositório chama o nome e envia os parâmetros; nenhuma consulta é montada por concatenação de string na tela.

## Painel interno

### Leitura

| Consulta | Para que serve | Parâmetros |
| --- | --- | --- |
| `status_counts` | contadores por status para as abas e o topo | — |
| `fila_socs` | fila principal com filtros de status, setor, criticidade, busca e dias parados | `status`, `setor`, `criticidade`, `busca`, `dias` |
| `setores` | lista de setores existentes para o filtro | — |
| `solicitantes` | lista de solicitantes para o filtro | — |
| `soc_detalhe` | cabeçalho completo da SOC e tempo no status | `id` |
| `soc_itens_list` | itens da SOC | `soc_id` |
| `soc_historico_list` | linha do tempo | `soc_id` |
| `soc_cotacoes_list` | cotações, ordenadas por preço | `soc_id` |
| `soc_comentarios_list` | comentários internos | `soc_id` |
| `meus_socs` | solicitações de um solicitante | `nome` |
| `catalogo` | catálogo com busca e categoria | `busca`, `categoria` |
| `catalogo_categorias` | categorias e contagem de itens | — |
| `novos_itens` | pedidos de cadastro de item novo | — |
| `alertas_count` | SOCs críticas paradas | — |

### Relatórios

| Consulta | Para que serve | Parâmetros |
| --- | --- | --- |
| `rel_kpis` | totais, atrasos, tempo médio e volume comprado | — |
| `rel_etapas` | tempo médio em cada etapa (a partir do histórico) | — |
| `rel_paradas` | SOCs paradas há mais dias | `dias` |
| `rel_top_itens` | itens mais pedidos | — |
| `rel_gasto_categoria` | gasto por categoria (valor da OC, categoria do item de maior quantidade) | — |
| `rel_gasto_equipamento` | gasto por equipamento | — |
| `rel_rejeicao` | taxa de rejeição | — |
| `rel_rejeicao_motivos` | motivos de rejeição mais frequentes | — |

### Escrita

| Consulta | Para que serve | Parâmetros |
| --- | --- | --- |
| `registrar_historico` | grava um evento na linha do tempo | `soc_id`, `status_anterior`, `status_novo`, `usuario`, `comentario` |
| `mudar_status` | troca o status e reinicia o contador | `id`, `status` |
| `rejeitar` | rejeita com motivo | `id`, `motivo` |
| `cancelar` | cancela com motivo | `id`, `motivo` |
| `registrar_devolucao` | devolve ao fornecedor com motivo | `id`, `motivo` |
| `aprovar_soc` | aprova gravando o valor aprovado | `id`, `valor` |
| `set_valor_aprovado` | edita o valor aprovado | `id`, `valor` |
| `set_oc` | registra a OC emitida | `id`, `numero`, `fornecedor`, `valor`, `data` |
| `aprovar_oc` | registra a aprovação da OC | `id`, `aprovador`, `data` |
| `confirmar_fornecimento` | fornecedor confirmou o pedido | `id`, `data` |
| `registrar_transito` | despacho e previsão de entrega | `id`, `transportadora`, `despacho`, `previsao` |
| `registrar_recebimento` | recebimento, nota fiscal e divergência | `id`, `data`, `recebido_por`, `nota_fiscal`, `divergencia`, `obs` |
| `set_cotacao_unica` | justificativa para cotar com menos de 3 fornecedores | `id`, `justificativa` |
| `add_cotacao` | inclui fornecedor na cotação | `soc_id`, `fornecedor`, `preco`, `prazo`, `condicao`, `frete`, `observacao` |
| `selecionar_cotacao` | marca a vencedora | `soc_id`, `cotacao_id` |
| `del_cotacao` | remove uma cotação | `id`, `soc_id` |
| `add_comentario` | comentário interno | `soc_id`, `autor`, `texto` |
| `add_catalogo` | cria item no catálogo | `codigo`, `descricao`, `categoria`, `especificacao`, `unidade`, `fornecedor`, `foto` |
| `edit_catalogo` | edita item do catálogo | `id` + campos acima |
| `toggle_catalogo` | ativa/desativa item | `id` |
| `resolver_solicitacao_item` | marca pedido de novo item como resolvido | `id`, `status` |

## Formulário público

Estas consultas podem ser executadas por visitantes (sem login). Textos digitados por visitante passam por sanitização antes de serem gravados.

| Consulta | Para que serve | Parâmetros |
| --- | --- | --- |
| `form_catalogo` | lista de itens ativos para escolha | — |
| `form_criar_soc` | cria a SOC com número gerado | `nome`, `matricula`, `setor`, `turno`, `equipamento`, `tag`, `tipo`, `criticidade`, `justificativa`, `prazo`, `anexo_url`, `anexo_desc` |
| `form_historico` | primeiro evento da linha do tempo | `soc_id`, `usuario` |
| `form_add_item` | grava cada item pedido | `soc_id`, `catalogo_item_id`, `descricao`, `especificacao`, `quantidade`, `unidade`, `observacao`, `novo` |
| `form_novo_item` | registra pedido de cadastro de item novo | `solicitante`, `descricao`, `categoria`, `especificacao`, `unidade`, `soc_id` |

`matricula`, `turno`, `tag` e `anexo_desc` continuam existindo no banco por causa das SOCs antigas, mas o formulário envia sempre `null`.
