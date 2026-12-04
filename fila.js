/* Fila de compras: contadores, filtros e lista de SOCs. */
(function () {
  const App = window.App;
  App.views = App.views || {};

  const TILE_ORDER = App.STAGES.concat(["rejeitada"]);
  let debounce = null;

  const view = {
    eyebrow: "Operação",
    title: "Fila de compras",
    sub: "Todas as SOCs em andamento, por criticidade e tempo parado.",
    actions: function () {
      return '<button class="btn" id="btn-refresh-fila">Atualizar</button>';
    },
    render: render,
  };
  App.views.fila = view;

  function kpiSkeleton() {
    let html = '<div class="kpi-grid">';
    for (let i = 0; i < 12; i++) html += '<div class="skeleton" style="height:72px"></div>';
    return html + "</div>";
  }

  async function render(el) {
    el.innerHTML = '<div id="fila-alert"></div><div id="fila-kpis">' + kpiSkeleton() + '</div><div id="fila-filters"></div><div id="fila-table"><div class="card"><div class="loading-line"><span class="spin"></span>Carregando fila…</div></div></div>';
    const refreshBtn = document.getElementById("btn-refresh-fila");
    if (refreshBtn) refreshBtn.onclick = () => render(el);
    try {
      const [counts, alertas] = await Promise.all([
        App.q("status_counts"),
        App.q("alertas_count"),
      ]);
      const map = {};
      counts.forEach((r) => { map[r.status] = Number(r.n); });
      App.state.counts = map;
      renderKpis(map);
      renderAlert(alertas.length ? Number(alertas[0].n) : 0);
      await loadTable(el);
    } catch (err) {
      console.error("[fila]", err);
      el.innerHTML = '<div class="card"><div class="empty"><b>Não foi possível carregar a fila</b>' + App.escape(err.message) + '<div style="margin-top:12px"><button class="btn" onclick="App.views.fila.render(document.getElementById(\'view\'))">Tentar novamente</button></div></div></div>';
    }
  }

  function renderAlert(n) {
    const el = document.getElementById("fila-alert");
    if (!el) return;
    el.innerHTML = n > 0
      ? '<div class="alert-banner danger" style="margin-bottom:12px"><span><b>' + n + (n === 1 ? " SOC crítica parada" : " SOCs críticas paradas") + " há mais de 2 dias.</b> Priorize a análise ou registre o motivo da espera.</span></div>"
      : "";
  }

  function renderKpis(map) {
    const el = document.getElementById("fila-kpis");
    if (!el) return;
    const active = App.state.filters.status;
    const tiles = TILE_ORDER.filter((s) => s !== "cancelada" && s !== "devolvida").map(function (s) {
      const meta = App.STATUS[s];
      const n = map[s] || 0;
      return '<button class="kpi' + (active === s ? " is-active" : "") + '" data-status="' + s + '" aria-pressed="' + (active === s) + '">' +
        '<span class="kpi-label"><span class="kpi-dot st-' + s + '"></span>' + App.escape(meta.label) + "</span>" +
        '<span class="kpi-value">' + n + "</span>" +
        '<span class="kpi-note">' + App.escape(meta.owner) + "</span></button>";
    }).join("");
    el.innerHTML = '<div class="kpi-grid">' + tiles + "</div>";
    el.querySelectorAll(".kpi").forEach(function (b) {
      b.onclick = function () {
        const s = b.getAttribute("data-status");
        App.state.filters.status = App.state.filters.status === s ? null : s;
        renderKpis(map);
        const sel = document.getElementById("f-status");
        if (sel) sel.value = App.state.filters.status || "";
        loadTable(document.getElementById("view"));
      };
    });
  }

  function filterTemplate() {
    const f = App.state.filters;
    const statusOpts = Object.keys(App.STATUS).map(function (k) {
      return '<option value="' + k + '"' + (f.status === k ? " selected" : "") + ">" + App.escape(App.STATUS[k].label) + "</option>";
    }).join("");
    const setores = App.state.setores || [];
    const setorOpts = setores.map(function (s) {
      return '<option value="' + App.escape(s) + '"' + (f.setor === s ? " selected" : "") + ">" + App.escape(s) + "</option>";
    }).join("");
    const critOpts = App.CRITICIDADES.map(function (c) {
      return '<option value="' + App.escape(c) + '"' + (f.criticidade === c ? " selected" : "") + ">" + App.escape(c) + "</option>";
    }).join("");
    const periodos = [
      { v: "", l: "Todo o período" }, { v: "7", l: "Últimos 7 dias" },
      { v: "30", l: "Últimos 30 dias" }, { v: "90", l: "Últimos 90 dias" },
    ].map(function (p) {
      return '<option value="' + p.v + '"' + (String(f.dias || "") === p.v ? " selected" : "") + ">" + p.l + "</option>";
    }).join("");

    return '<div class="filter-bar">' +
      '<div class="field search"><label for="f-busca">Buscar</label><input class="input input-search" id="f-busca" placeholder="Nº da SOC, item, equipamento ou solicitante" value="' + App.escape(f.busca || "") + '"></div>' +
      '<div class="field"><label for="f-status">Status</label><select class="select" id="f-status"><option value="">Todos os status</option>' + statusOpts + "</select></div>" +
      '<div class="field"><label for="f-setor">Setor</label><select class="select" id="f-setor"><option value="">Todos os setores</option>' + setorOpts + "</select></div>" +
      '<div class="field"><label for="f-crit">Criticidade</label><select class="select" id="f-crit"><option value="">Todas</option>' + critOpts + "</select></div>" +
      '<div class="field"><label for="f-dias">Abertura</label><select class="select" id="f-dias">' + periodos + "</select></div>" +
      '<button class="btn btn-ghost" id="f-limpar">Limpar</button>' +
      "</div>";
  }

  async function loadTable() {
    const el = document.getElementById("fila-table");
    if (!el) return;
    const f = App.state.filters;
    if (!App.state.setores) {
      const setores = await App.q("setores");
      App.state.setores = setores.map((r) => r.setor);
    }
    const placeholder = document.getElementById("fila-filters");
    if (placeholder && !placeholder.innerHTML) placeholder.innerHTML = filterTemplate();
    bindFilters();

    el.innerHTML = '<div class="card"><div class="loading-line"><span class="spin"></span>Atualizando…</div></div>';
    const rows = await App.q("fila_socs", {
      status: f.status || null, setor: f.setor || null, criticidade: f.criticidade || null,
      busca: f.busca || null, dias: f.dias ? Number(f.dias) : null,
    });
    App.state.lastFila = rows;
    renderTable(rows);
  }

  function bindFilters() {
    const busca = document.getElementById("f-busca");
    const status = document.getElementById("f-status");
    const setor = document.getElementById("f-setor");
    const crit = document.getElementById("f-crit");
    const dias = document.getElementById("f-dias");
    const limpar = document.getElementById("f-limpar");
    if (!busca) return;
    busca.oninput = function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () {
        App.state.filters.busca = busca.value.trim() || null;
        loadTable();
      }, 350);
    };
    status.onchange = function () {
      App.state.filters.status = status.value || null;
      renderKpis(App.state.counts || {});
      loadTable();
    };
    setor.onchange = function () { App.state.filters.setor = setor.value || null; loadTable(); };
    crit.onchange = function () { App.state.filters.criticidade = crit.value || null; loadTable(); };
    dias.onchange = function () { App.state.filters.dias = dias.value || null; loadTable(); };
    limpar.onclick = function () {
      App.state.filters = { status: null, setor: null, criticidade: null, busca: null, dias: null };
      document.getElementById("fila-filters").innerHTML = filterTemplate();
      bindFilters();
      renderKpis(App.state.counts || {});
      loadTable();
    };
  }

  function renderTable(rows) {
    const el = document.getElementById("fila-table");
    if (!el) return;
    if (!rows.length) {
      el.innerHTML = '<div class="card"><div class="empty"><b>Nenhuma SOC encontrada</b>Ajuste os filtros ou aguarde novas solicitações.</div></div>';
      return;
    }
    const body = rows.map(function (s) {
      const alert = App.isAlert(s);
      const p = App.prazo(s.prazo_desejado);
      const next = App.actionsFor(s.status);
      let quick = "";
      if (s.status === "em_analise") {
        quick = '<div class="row-actions"><button class="btn btn-sm btn-primary" data-approve="' + s.id + '">Aprovar</button>' +
          '<button class="btn btn-sm btn-danger" data-reject="' + s.id + '">Rejeitar</button></div>';
      } else if (next.length) {
        quick = '<div class="row-actions"><span class="cell-sub">' + App.escape(next[0].label) + "</span></div>";
      }
      return '<tr class="' + (alert ? "row-alert" : "") + '" data-id="' + s.id + '">' +
        '<td data-label="SOC"><div class="cell-soc">' + App.escape(s.numero) + '</div><div class="cell-sub">' + App.fmtDate(s.aberta_em) + "</div></td>" +
        '<td data-label="Solicitante"><div class="cell-main">' + App.escape(s.solicitante_nome) + '</div><div class="cell-sub">' + App.escape(s.setor) + " · " + App.escape(s.tipo_demanda) + "</div></td>" +
        '<td data-label="Equipamento"><div class="cell-main">' + App.escape(s.equipamento || "—") + '</div><div class="cell-sub">' + (s.tag ? App.escape(s.tag) : "&nbsp;") + "</div></td>" +
        '<td data-label="Itens"><div class="cell-main">' + s.itens_count + (s.itens_count === 1 ? " item" : " itens") + '</div><div class="cell-sub" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + App.escape(s.itens_resumo || "—") + "</div></td>" +
        '<td data-label="Criticidade">' + App.crit(s.criticidade) + "</td>" +
        '<td data-label="Status">' + App.badge(s.status) + "</td>" +
        '<td data-label="Parado"><span class="stalled ' + (alert ? "red" : "") + '">' + App.elapsed(s.dias_no_status) + "</span></td>" +
        '<td data-label="Prazo"><span class="prazo ' + p.cls + '">' + App.escape(p.text) + "</span></td>" +
        '<td data-label="Ações" class="cell-actions">' + quick + "</td>" +
        "</tr>";
    }).join("");

    el.innerHTML = '<div class="table-wrap"><div class="table-scroll"><table class="data"><thead><tr>' +
      "<th>SOC</th><th>Solicitante</th><th>Equipamento</th><th>Itens</th><th>Criticidade</th><th>Status</th><th>Parado</th><th>Prazo</th><th></th>" +
      "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<div style="padding:8px 13px;border-top:1px solid var(--line);font-size:10.5px;color:var(--muted)">' + rows.length + " SOC(s) · limite de 200 por consulta</div></div>";

    el.querySelectorAll("tbody tr").forEach(function (tr) {
      tr.onclick = function () { App.openSoc(Number(tr.getAttribute("data-id"))); };
    });
    el.querySelectorAll("[data-approve]").forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        const soc = rows.find((r) => r.id === Number(b.getAttribute("data-approve")));
        App.runAction(soc, "aprovar");
      };
    });
    el.querySelectorAll("[data-reject]").forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        const soc = rows.find((r) => r.id === Number(b.getAttribute("data-reject")));
        App.runAction(soc, "rejeitar");
      };
    });
  }
})();
