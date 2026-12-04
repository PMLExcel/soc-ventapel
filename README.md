# Ventapel · Compras SOC

Dois aplicativos do workspace **Ventapel SOC - Solicitacao de Compras** (AgentBase):

- **Painel de Compras SOC** (`painel/`) — uso interno do comprador. Fila, kanban, cotações, aprovação, OC, recebimento, catálogo e relatórios.
- **Solicitar compra** (`formulario/`) — formulário público mobile-first, aberto pelo link do workspace e divulgado no grupo de WhatsApp.

O objetivo é tirar a solicitação de compra do WhatsApp solto: todo pedido entra com número, itens padronizados do catálogo, prazo, criticidade e histórico auditável.

## Estrutura

```
painel/
  index.html            shell do painel (sidebar, topo, drawer)
  styles.css            design system (claro/escuro)
  core.js               estado, queries, status, modais, ações
  main.js               navegação entre abas
  section-runner.js     carregamento sob demanda das seções
  sections/
    fila.js             fila com filtros e ações rápidas
    kanban.js           quadro por etapa
    minhas.js           solicitações por solicitante
    catalogo.js         CRUD do catálogo de itens
    relatorios.js       KPIs, etapas, paradas, gastos
    detalhe.js          drawer da SOC: resumo, itens, cotações, histórico, comentários
formulario/
  index.html            três etapas (identificação, itens, detalhes)
  styles.css            layout mobile, sem dependências
  form.js               catálogo, carrinho local, validação e envio
testes/
  test-form.js          fluxo do formulário (jsdom, ponte de dados simulada)
  test-internal.js      painel: abas, drawer, aprovação com valor, bloqueio de OC
docs/
  queries.md            catálogo das consultas registradas em cada app
package.json            script de teste (jsdom)
```

## Como os apps rodam

Não é um site estático: os arquivos são **views do workspace** e dependem do runtime do AgentBase, que injeta a ponte de dados (`App.q` → consultas nomeadas executadas no PostgreSQL do workspace). Abrir o `index.html` direto no navegador mostra a tela, mas sem dados.

- Sem build, sem bundler, sem framework: HTML + CSS + JS puro.
- Fontes: `Archivo` e `IBM Plex Sans` no painel; o formulário usa a pilha do sistema para carregar rápido em 4G.
- Tema claro e escuro por `prefers-color-scheme`.

## Modelo de dados

| Tabela | Papel |
| --- | --- |
| `socs` | cabeçalho da solicitação (número, solicitante, setor, equipamento, criticidade, status, prazo, valor aprovado, dados de OC e recebimento) |
| `soc_itens` | itens pedidos, com vínculo opcional ao catálogo e especificação copiada no momento do pedido |
| `soc_historico` | trilha de auditoria: status anterior, status novo, autor e comentário |
| `soc_cotacoes` | fornecedores consultados, preço, prazo, frete e vencedora |
| `soc_comentarios` | conversa interna por SOC |
| `catalogo_itens` | catálogo padronizado (código, descrição, categoria, especificação, unidade) |
| `solicitacoes_itens` | pedidos de cadastro de item novo, feitos pelo formulário |

Numeração no formato `SOC-AAAA-NNNN`, gerada por sequence no banco.

## Fluxo de status

```
solicitada → em_analise → aprovada → em_cotacao → cotacao_aprovada
→ oc_emitida → oc_aprovada → pedido_enviado → comprado
→ em_transito → recebido
```

Estados laterais: `rejeitada`, `cancelada`, `devolvida`.

Regras aplicadas no app:

- rejeição exige motivo;
- aprovação grava **valor aprovado** (obrigatório), que vira teto da compra;
- OC acima do valor aprovado é bloqueada;
- aprovação de cotação exige 3 fornecedores ou justificativa de cotação única, com a vencedora marcada;
- aprovação de OC exige nome do aprovador;
- toda mudança de status grava histórico com autor e comentário;
- SOC com criticidade "Parada de máquina" há mais de 2 dias aparece em alerta.

## Formulário

Três etapas: identificação (nome, setor), itens (catálogo com busca ou descrição livre) e detalhes.

- Campos removidos ao longo do projeto: matrícula, TAG, turno e descrição do anexo.
- "Detalhes" é texto livre, sem mínimo de caracteres.
- O catálogo é a fonte principal; item fora do catálogo entra como pedido de cadastro e o comprador resolve depois.
- Ao concluir, o formulário mostra o número da SOC, copia o resumo e abre o grupo de WhatsApp.

## WhatsApp

O botão **Enviar no grupo** abre o link do grupo e copia o resumo da SOC no mesmo toque. O texto chega completo, mas o envio é concluído colando na conversa.

Limitação do WhatsApp: link de grupo não carrega texto embutido (o `wa.me` só abre o seletor de conversa). Envio 100% automático exigiria a API oficial do WhatsApp Business, com número dedicado e custo por mensagem.

## Consultas

As consultas ficam registradas no workspace, não no repositório. O catálogo completo, com parâmetros e finalidade, está em [`docs/queries.md`](docs/queries.md).

## Testes

Os testes rodam em jsdom, com a ponte de dados simulada — não precisam de banco nem do workspace:

```bash
npm install
npm test
```

Cobrem o fluxo do formulário (carrinho, validação, envio, resumo do WhatsApp) e o painel (abas, drawer, aprovação com valor aprovado, bloqueio de OC acima do teto).

## Versionamento

Cada app é publicado por versão dentro do workspace; este repositório guarda o código-fonte correspondente. Ao alterar, publique e atualize o README/CHANGELOG se o comportamento mudar.

## Próximos passos sugeridos

- validar o fluxo com RH, Manutenção e ADM;
- ampliar o catálogo para itens de escritório e RH;
- avaliar WhatsApp Business API para envio automático ao grupo.
