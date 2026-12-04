/* Catálogo padronizado e fila de novos itens. */
(function () {
  const App = window.App;
  App.views = App.views || {};
  let debounce = null;
  const filt = { busca: null, categoria: null };

  const view = {
    eyebrow: "Padronização",
    title: "Catálogo de itens",
    sub: "Item padronizado é o caminho principal da solicitação. Especificação completa reduz compra errada.",
    actions: function () {
      return '<button class="btn btn-primary" data-action="novo-item">Novo item</button>';
    },
    render: render,
  };
  App.views.catalogo = view;

  async function render(el) {
    el.innerHTML = '<div class="card"><div class="loading-line"><span class="spin"></span>Carregando catálogo…</div></div>';
    const novo = document.querySelector('[data-action="novo-item"]');
    if (novo) novo.onclick = () => openForm(null);
    try {
      const [cats, novos] = await Promise.all([App.q("catalogo_categorias"), App.q("novos_itens")]);
      App.state.novoItemCount = novos.length;
      if (App.refreshTabCounts) App.refreshTabCounts();
      const rows = await App.q("catalogo", { busca: filt.busca, categoria: filt.categoria });
      renderPage(el, cats, novos, rows);
    } catch (err) {
      console.error("[catalogo]", err);
      el.innerHTML = '<div class="card"><div class="empty"><b>Não foi possível carregar o catálogo</b>' + App.escape(err.message) + "</div></div>";
    }
  }

  function renderPage(el, cats, novos, rows) {
    const total = cats.reduce((a, c) => a + Number(c.n), 0);
    const ativos = rows.filter((r) => r.ativo).length;
    const catOpts = App.CATEGORIAS.map(function (c) {
      return '<option value="' + App.escape(c) + '"' + (filt.categoria === c ? " selected" : "") + ">" + App.escape(c) + "</option>";
    }).join("");

    el.innerHTML =
      '<div class="kpi-grid" style="margin-bottom:14px">' +
      '<div class="kpi"><span class="kpi-label">Itens cadastrados</span><span class="kpi-value">' + total + '</span><span class="kpi-note">' + ativos + " ativos nesta lista</span></div>" +
      '<div class="kpi"><span class="kpi-label">Categorias</span><span class="kpi-value">' + cats.length + '</span><span class="kpi-note">padronizadas</span></div>' +
      '<div class="kpi"><span class="kpi-label">Novos itens</span><span class="kpi-value">' + novos.length + '</span><span class="kpi-note">na fila do comprador</span></div>' +
      "</div>" +
      (novos.length ? '<div class="card" style="margin-bottom:14px"><div class="card-head"><h3>Solicitações de novo item</h3><span class="meta">' + novos.length + " aguardando análise</span></div><div class=\"card-body\">" + novos.map(reqHtml).join("") + "</div></div>" : "") +
      '<div class="filter-bar"><div class="field search"><label for="cat-busca">Buscar no catálogo</label><input class="input input-search" id="cat-busca" placeholder="Código, descrição, especificação ou categoria" value="' + App.escape(filt.busca || "") + '"></div>' +
      '<div class="field"><label for="cat-cat">Categoria</label><select class="select" id="cat-cat"><option value="">Todas as categorias</option>' + catOpts + "</select></div>" +
      '<button class="btn btn-primary" id="cat-novo">Novo item</button></div>' +
      '<div class="table-wrap"><div class="table-scroll"><table class="data cat-table"><thead><tr><th>Item</th><th>Categoria</th><th>Un.</th><th>Fornecedor usual</th><th>Situação</th><th></th></tr></thead><tbody>' +
      (rows.length ? rows.map(rowHtml).join("") : '<tr><td colspan="6"><div class="empty"><b>Nenhum item encontrado</b>Ajuste a busca ou cadastre um novo item.</div></td></tr>') +
      "</tbody></table></div><div style=\"padding:8px 13px;border-top:1px solid var(--line);font-size:10.5px;color:var(--muted)\">" + rows.length + " item(ns) · limite de 300 por consulta</div></div>";

    document.getElementById("cat-novo").onclick = () => openForm(null);
    const busca = document.getElementById("cat-busca");
    busca.oninput = function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () { filt.busca = busca.value.trim() || null; render(el); }, 350);
    };
    const cat = document.getElementById("cat-cat");
    cat.onchange = function () { filt.categoria = cat.value || null; render(el); };

    el.querySelectorAll("[data-edit]").forEach(function (b) {
      b.onclick = function () {
        const item = rows.find((r) => r.id === Number(b.getAttribute("data-edit")));
        openForm(item);
      };
    });
    el.querySelectorAll("[data-toggle]").forEach(function (b) {
      b.onclick = async function () {
        const item = rows.find((r) => r.id === Number(b.getAttribute("data-toggle")));
        const ok = await App.agentdbConfirm(item.ativo
          ? "Inativar " + item.descricao + "? Ele deixa de aparecer no formulário de solicitação."
          : "Reativar " + item.descricao + "?");
        if (!ok) return;
        try {
          await App.q("toggle_catalogo", { id: item.id });
          App.toast(item.ativo ? "Item inativado." : "Item reativado.");
          render(el);
        } catch (e) { App.toast("Erro: " + e.message, "err"); }
      };
    });
    el.querySelectorAll("[data-request-approve]").forEach(function (b) {
      b.onclick = function () {
        const req = novos.find((r) => r.id === Number(b.getAttribute("data-request-approve")));
        openForm(null, req);
      };
    });
    el.querySelectorAll("[data-request-reject]").forEach(function (b) {
      b.onclick = async function () {
        const req = novos.find((r) => r.id === Number(b.getAttribute("data-request-reject")));
        const ok = await App.agentdbConfirm("Recusar a solicitação de \"" + req.descricao + "\"?");
        if (!ok) return;
        try {
          await App.q("resolver_solicitacao_item", { id: req.id, status: "Recusado" });
          App.toast("Solicitação recusada.");
          render(el);
        } catch (e) { App.toast("Erro: " + e.message, "err"); }
      };
    });
  }

  function reqHtml(r) {
    return '<div class="req-item"><div class="req-head"><div><div class="req-name">' + App.escape(r.descricao) + '</div><div class="req-meta">' + App.escape(r.solicitante) + " · " + App.escape(r.categoria) + " · " + App.fmtDate(r.criado_em) + '</div></div><span class="tag">Pendente</span></div>' +
      (r.especificacao ? '<div class="req-spec">' + App.escape(r.especificacao) + "</div>" : "") +
      '<div class="req-actions"><button class="btn btn-sm btn-primary" data-request-approve="' + r.id + '">Criar item no catálogo</button><button class="btn btn-sm btn-danger" data-request-reject="' + r.id + '">Recusar</button></div></div>';
  }

  function rowHtml(r) {
    return '<tr data-id="' + r.id + '">' +
      '<td data-label="Item"><div class="cell-main cat-desc">' + App.escape(r.descricao) + '</div><div class="cat-code">' + App.escape(r.codigo) + ' <span class="tag example">' + (r.exemplo ? "exemplo" : "catálogo") + '</span></div><div class="cat-spec">' + App.escape(r.especificacao) + "</div></td>" +
      '<td data-label="Categoria"><span class="tag">' + App.escape(r.categoria) + "</span></td>" +
      '<td data-label="Unidade" class="num">' + App.escape(r.unidade) + "</td>" +
      '<td data-label="Fornecedor">' + App.escape(r.fornecedor_usual || "—") + "</td>" +
      '<td data-label="Situação"><span class="tag ' + (r.ativo ? "on" : "off") + '">' + (r.ativo ? "Ativo" : "Inativo") + "</span></td>" +
      '<td data-label="Ações" class="cell-actions" style="white-space:nowrap;text-align:right"><button class="btn btn-xs" data-edit="' + r.id + '">Editar</button> <button class="btn btn-xs btn-ghost" data-toggle="' + r.id + '">' + (r.ativo ? "Inativar" : "Ativar") + "</button></td>" +
      "</tr>";
  }

  function openForm(item, request) {
    const editing = !!item;
    const d = item || {};
    const body =
      '<div class="form-grid">' +
      App.field("Código interno", "codigo", d.codigo || "", { required: true, placeholder: "PF-M8X40" }) +
      App.field("Unidade", "unidade", d.unidade || "UN", { type: "select", options: App.UNIDADES, required: true }) +
      App.field("Descrição padrão", "descricao", d.descricao || (request ? request.descricao : ""), { required: true, span: true, placeholder: "Parafuso sextavado M8 x 40 mm" }) +
      App.field("Categoria", "categoria", d.categoria || (request ? request.categoria : "Parafuso/Fixação"), { type: "select", options: App.CATEGORIAS, required: true }) +
      App.field("Fornecedor usual", "fornecedor", d.fornecedor_usual || "", {}) +
      App.field("Especificação técnica", "especificacao", d.especificacao || (request ? request.especificacao : ""), { type: "textarea", required: true, span: true, placeholder: "Dimensões, rosca, material, classe de resistência e norma." }) +
      App.field("Foto da peça (link)", "foto", d.foto_url || "", { span: true, placeholder: "https://…" }) +
      "</div>" +
      (request ? '<div class="alert-line warn" style="margin-top:12px">Ao salvar, o item entra no catálogo e a solicitação de ' + App.escape(request.solicitante) + " é marcada como aprovada.</div>" : "");
    App.modal({
      title: editing ? "Editar item" : "Novo item do catálogo",
      subtitle: editing ? d.codigo : "Padronize antes de usar no formulário",
      body: body,
      submitLabel: editing ? "Salvar alterações" : "Criar item",
      onSubmit: async function (form) {
        const payload = {
          codigo: App.val(form, "codigo"), descricao: App.val(form, "descricao"),
          categoria: App.val(form, "categoria"), especificacao: App.val(form, "especificacao"),
          unidade: App.val(form, "unidade"), fornecedor: App.val(form, "fornecedor"),
          foto: App.val(form, "foto"),
        };
        if (editing) {
          await App.q("edit_catalogo", Object.assign({ id: item.id }, payload));
        } else {
          await App.q("add_catalogo", payload);
          if (request) await App.q("resolver_solicitacao_item", { id: request.id, status: "Aprovado" });
        }
        App.toast(editing ? "Item atualizado." : "Item criado no catálogo.");
        const el = document.getElementById("view");
        if (el) render(el);
      },
    });
  }
})();
