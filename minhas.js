/* Painel do solicitante: minhas SOCs, pendências e prazo. */
(function () {
  const App = window.App;
  App.views = App.views || {};

  const view = {
    eyebrow: "Solicitante",
    title: "Minhas solicitações",
    sub: "Acompanhe o status, o prazo e com quem está a SOC.",
    actions: function () {
      return '<button class="btn" id="btn-refresh-minhas">Atualizar</button>';
    },
    render: render,
  };
  App.views.minhas = view;

  async function render(el) {
    el.innerHTML = '<div class="card"><div class="loading-line"><span class="spin"></span>Carregando suas SOCs…</div></div>';
    const refresh = document.getElementById("btn-refresh-minhas");
    if (refresh) refresh.onclick = () => render(el);
    try {
      if (!App.state.solicitantes) {
        const rows = await App.q("solicitantes");
        App.state.solicitantes = rows.map((r) => r.solicitante_nome);
      }
      const nomes = App.state.solicitantes || [];
      if (!App.state.minhasNome && nomes.length) App.state.minhasNome = nomes.includes("Carlos Menezes") ? "Carlos Menezes" : nomes[0];
      const rows = await App.q("meus_socs", { nome: App.state.minhasNome || "" });
      renderPanel(el, nomes, rows);
    } catch (err) {
      console.error("[minhas]", err);
      el.innerHTML = '<div class="card"><div class="empty"><b>Não foi possível carregar</b>' + App.escape(err.message) + "</div></div>";
    }
  }

  function renderPanel(el, nomes, rows) {
    const nome = App.state.minhasNome;
    const options = nomes.map(function (n) {
      return '<option value="' + App.escape(n) + '"' + (n === nome ? " selected" : "") + ">" + App.escape(n) + "</option>";
    }).join("");

    const abertas = rows.filter((r) => App.isActive(r.status)).length;
    const aguardando = rows.filter((r) => ["solicitada", "em_analise"].includes(r.status)).length;
    const andamento = rows.filter((r) => ["aprovada", "em_cotacao", "cotacao_aprovada", "oc_emitida", "oc_aprovada", "pedido_enviado", "comprado", "em_transito"].includes(r.status)).length;
    const recebidas = rows.filter((r) => r.status === "recebido").length;
    const rejeitadas = rows.filter((r) => r.status === "rejeitada").length;
    const alertas = rows.filter((r) => App.isAlert(r));

    const kpis = [
      { label: "Abertas", value: abertas, note: "em andamento" },
      { label: "Aguardando comprador", value: aguardando, note: "triagem" },
      { label: "Em compra", value: andamento, note: "cotação e OC" },
      { label: "Recebidas", value: recebidas, note: "concluídas" },
      { label: "Rejeitadas", value: rejeitadas, note: "revisar" },
    ].map(function (k) {
      return '<div class="kpi"><span class="kpi-label">' + k.label + '</span><span class="kpi-value">' + k.value + '</span><span class="kpi-note">' + k.note + "</span></div>";
    }).join("");

    el.innerHTML =
      '<div class="card" style="margin-bottom:14px"><div class="card-body" style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap">' +
      '<div class="field" style="min-width:240px;max-width:340px"><label for="minhas-nome">Ver como solicitante</label><select class="select" id="minhas-nome">' + options + "</select></div>" +
      '<p class="help" style="max-width:420px">Esta visão mostra apenas as SOCs abertas em seu nome. Comentários e a linha do tempo ficam em cada SOC.</p></div></div>' +
      (alertas.length ? '<div class="alert-banner danger"><span><b>' + alertas.length + " SOC(s) crítica(s) parada(s) há mais de 2 dias.</b> Cobrança registrada no canal de comentários da SOC.</span></div>" : "") +
      '<div class="kpi-grid" style="margin-bottom:14px">' + kpis + "</div>" +
      (rows.length ? '<div class="mylist">' + rows.map(card).join("") + "</div>" : '<div class="card"><div class="empty"><b>Nenhuma SOC em seu nome</b>Use o formulário do grupo de manutenção para abrir uma solicitação.</div></div>');

    const sel = document.getElementById("minhas-nome");
    if (sel) sel.onchange = function () {
      App.state.minhasNome = sel.value;
      render(el);
    };
    el.querySelectorAll("[data-soc]").forEach(function (c) {
      c.onclick = function () { App.openSoc(Number(c.getAttribute("data-soc"))); };
    });
  }

  function progress(status) {
    let idx = App.STAGES.indexOf(status);
    if (idx < 0) idx = status === "rejeitada" ? 1 : 0;
    let html = '<div class="progress" aria-hidden="true">';
    for (let i = 0; i < App.STAGES.length; i++) {
      const cls = i < idx ? "done" : i === idx ? (status === "rejeitada" ? "stop" : "now") : "";
      html += '<span class="' + cls + '"></span>';
    }
    html += "</div>";
    return html;
  }

  function card(s) {
    const meta = App.STATUS[s.status] || {};
    const alert = App.isAlert(s);
    const p = App.prazo(s.prazo_desejado);
    return '<div class="mycard' + (alert ? " alert" : "") + '" data-soc="' + s.id + '">' +
      '<div class="mycard-top"><span class="cell-soc">' + App.escape(s.numero) + "</span>" + App.badge(s.status) + "</div>" +
      '<div class="mycard-equip">' + App.escape(s.equipamento || "Sem equipamento") + "</div>" +
      '<div class="mycard-items">' + s.itens_count + " item(ns) · " + App.escape(s.itens_resumo || "—") + "</div>" +
      progress(s.status) +
      '<div class="mycard-foot"><span class="owner">Pendente com: <b>' + App.escape(meta.owner || "—") + "</b></span>" +
      '<span class="prazo ' + p.cls + '">Prazo: ' + App.escape(p.text) + "</span></div>" +
      '<div class="mycard-foot" style="border-top:0;padding-top:0"><span class="cell-sub">Atualizado ' + App.fmtDateTime(s.status_desde) + "</span><span class=\"cell-sub\">Desde " + App.fmtDate(s.aberta_em) + "</span></div>" +
      "</div>";
  }
})();
