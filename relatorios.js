/* Relatórios: tempo por etapa, SOCs paradas, itens, gasto e rejeição. */
(function () {
  const App = window.App;
  App.views = App.views || {};

  const view = {
    eyebrow: "Gestão",
    title: "Relatórios",
    sub: "Tempo por etapa, gargalos, itens mais pedidos, gasto e rejeição.",
    actions: function () {
      return '<button class="btn" id="btn-refresh-rel">Atualizar</button>';
    },
    render: render,
  };
  App.views.relatorios = view;

  async function render(el) {
    const refresh = document.getElementById("btn-refresh-rel");
    if (refresh) refresh.onclick = () => render(el);
    el.innerHTML =
      '<div class="report-grid" style="margin-bottom:14px">' +
      card("rep-resumo", "Resumo da operação", "SOCs abertas, valor em OC e idade média.") +
      card("rep-rejeicao", "Rejeição", "Taxa sobre as SOCs abertas e motivos registrados.") +
      "</div>" +
      '<div class="report-grid" style="margin-bottom:14px">' +
      card("rep-etapas", "Tempo médio por etapa", "Média entre entradas no histórico, em dias.") +
      card("rep-paradas", "SOCs paradas", "Acima do limite de dias no mesmo status.") +
      "</div>" +
      '<div class="report-grid">' +
      card("rep-top", "Itens mais pedidos", "Ranking por número de SOCs.") +
      card("rep-categoria", "Gasto por categoria", "SOCs com OC emitida, pela categoria do item principal.") +
      "</div>" +
      '<div style="margin-top:14px">' + card("rep-equip", "Gasto por equipamento", "SOCs com OC emitida.") + "</div>";

    const tasks = [
      { id: "rep-resumo", load: () => Promise.all([App.q("rel_kpis"), App.q("rel_rejeicao")]), render: renderResumo },
      { id: "rep-rejeicao", load: () => Promise.all([App.q("rel_rejeicao"), App.q("rel_rejeicao_motivos")]), render: renderRejeicao },
      { id: "rep-etapas", load: () => App.q("rel_etapas"), render: renderEtapas },
      { id: "rep-paradas", load: () => App.q("rel_paradas", { dias: App.state.alertasDias }), render: renderParadas },
      { id: "rep-top", load: () => App.q("rel_top_itens"), render: renderTop },
      { id: "rep-categoria", load: () => App.q("rel_gasto_categoria"), render: renderCategoria },
      { id: "rep-equip", load: () => App.q("rel_gasto_equipamento"), render: renderEquip },
    ];
    const started = tasks.map((t) => ({ t: t, p: t.load() }));
    for (let i = 0; i < started.length; i++) {
      const item = started[i];
      const body = document.querySelector("#" + item.t.id + " .rep-body");
      if (!body) continue;
      body.innerHTML = '<div class="loading-line"><span class="spin"></span>Carregando…</div>';
      try {
        const data = await item.p;
        item.t.render(body, data);
      } catch (err) {
        console.error("[relatorio " + item.t.id + "]", err);
        body.innerHTML = '<div class="empty" style="padding:20px 6px"><b>Falha ao carregar</b>' + App.escape(err.message) +
          '<div style="margin-top:10px"><button class="btn btn-sm" data-retry="' + item.t.id + '">Tentar novamente</button></div></div>';
        const btn = body.querySelector("[data-retry]");
        if (btn) btn.onclick = () => render(el);
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  function card(id, title, sub) {
    return '<div class="card" id="' + id + '"><div class="card-head"><div><h3>' + title + '</h3><div class="card-sub">' + sub + '</div></div></div><div class="card-body rep-body"><div class="loading-line"><span class="spin"></span>Carregando…</div></div></div>';
  }

  function renderResumo(body, data) {
    const k = data[0][0] || {};
    const r = data[1][0] || {};
    body.innerHTML = '<div class="report-kpi">' +
      '<div class="rk"><div class="rk-label">SOCs abertas</div><div class="rk-value">' + (k.em_aberto || 0) + "</div></div>" +
      '<div class="rk"><div class="rk-label">Total de SOCs</div><div class="rk-value">' + (k.total || 0) + "</div></div>" +
      '<div class="rk"><div class="rk-label">Valor em OC</div><div class="rk-value">' + App.money(k.valor_oc) + "</div></div>" +
      '<div class="rk"><div class="rk-label">Idade média</div><div class="rk-value">' + (k.idade_media || 0) + " <small>dias</small></div></div>" +
      "</div>" +
      '<p class="help" style="margin-top:14px">' + (r.aprovadas || 0) + " SOC(s) aprovada(s) ou em compra · " + (r.rejeitadas || 0) + " rejeitada(s).</p>";
  }

  function renderRejeicao(body, data) {
    const r = data[0][0] || { taxa: 0, rejeitadas: 0, total: 0 };
    const motivos = data[1] || [];
    body.innerHTML = '<div class="report-kpi" style="margin-bottom:12px">' +
      '<div class="rk"><div class="rk-label">Taxa de rejeição</div><div class="rk-value">' + (r.taxa || 0) + ' <small>%</small></div></div>' +
      '<div class="rk"><div class="rk-label">Rejeitadas</div><div class="rk-value">' + (r.rejeitadas || 0) + "</div></div>" +
      '<div class="rk"><div class="rk-label">Base</div><div class="rk-value">' + (r.total || 0) + " <small>SOCs</small></div></div></div>" +
      (motivos.length ? '<div class="rank-list">' + motivos.map(function (m) {
        return '<div class="rank-item"><span class="rank-n">—</span><span class="rank-name" title="' + App.escape(m.motivo) + '">' + App.escape(m.motivo) + '</span><span class="rank-qty">' + m.n + "</span></div>";
      }).join("") + "</div>" : '<p class="help">Nenhuma rejeição registrada até agora.</p>');
  }

  function renderEtapas(body, rows) {
    if (!rows.length) { body.innerHTML = '<p class="help">Ainda não há histórico suficiente.</p>'; return; }
    const max = Math.max.apply(null, rows.map((r) => Number(r.dias) || 0)) || 1;
    body.innerHTML = rows.map(function (r) {
      const meta = App.STATUS[r.status] || { label: r.status };
      const w = Math.max(2, Math.round((Number(r.dias) / max) * 100));
      return '<div class="bar-row"><span class="bar-label">' + App.escape(meta.label) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + w + '%"></span></span><span class="bar-value">' + r.dias + ' d</span></div>' +
        '<div style="font-size:10px;color:var(--muted-2);margin:-2px 0 5px 0;padding-left:2px">' + r.passagens + " passagem(ns)</div>";
    }).join("");
  }

  function renderParadas(body, rows) {
    body.innerHTML =
      '<div style="display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap"><div class="field" style="max-width:190px"><label for="rep-dias">Parada há mais de</label><select class="select" id="rep-dias">' +
      [2, 3, 5, 7].map((d) => '<option value="' + d + '"' + (App.state.alertasDias === d ? " selected" : "") + ">" + d + " dias</option>").join("") +
      "</select></div><span class=\"cell-sub\">" + rows.length + " SOC(s)</span></div>" +
      (rows.length ? '<div class="table-scroll"><table class="data"><thead><tr><th>SOC</th><th>Equipamento</th><th>Status</th><th>Parada</th></tr></thead><tbody>' +
        rows.map(function (s) {
          const alert = s.criticidade === "Parada de máquina";
          return '<tr class="' + (alert ? "row-alert" : "") + '" data-soc="' + s.id + '"><td data-label="SOC"><div class="cell-soc">' + App.escape(s.numero) + '</div><div class="cell-sub">' + App.escape(s.solicitante_nome) + "</div></td>" +
            '<td data-label="Equipamento">' + App.escape(s.equipamento || "—") + "</td>" +
            '<td data-label="Status">' + App.badge(s.status) + "</td>" +
            '<td data-label="Parada"><span class="stalled ' + (alert ? "red" : "") + '">' + Math.floor(Number(s.dias)) + " d</span></td></tr>";
        }).join("") + "</tbody></table></div>" : '<p class="help">Nenhuma SOC parada acima do limite.</p>');

    const sel = body.querySelector("#rep-dias");
    sel.onchange = function () {
      App.state.alertasDias = Number(sel.value);
      body.innerHTML = '<div class="loading-line"><span class="spin"></span>Atualizando…</div>';
      App.q("rel_paradas", { dias: App.state.alertasDias }).then((r) => renderParadas(body, r)).catch((e) => {
        body.innerHTML = '<p class="help">Erro: ' + App.escape(e.message) + "</p>";
      });
    };
    body.querySelectorAll("tr[data-soc]").forEach(function (tr) {
      tr.onclick = function () { App.openSoc(Number(tr.getAttribute("data-soc"))); };
    });
  }

  function renderTop(body, rows) {
    if (!rows.length) { body.innerHTML = '<p class="help">Nenhum item registrado.</p>'; return; }
    body.innerHTML = '<div class="rank-list">' + rows.map(function (r, i) {
      return '<div class="rank-item"><span class="rank-n">' + String(i + 1).padStart(2, "0") + '</span><span class="rank-name" title="' + App.escape(r.descricao) + '">' + App.escape(r.descricao) +
        '</span><span class="rank-qty">' + r.pedidos + " SOC · " + Number(r.qtd) + " " + App.escape(r.unidade) + "</span></div>";
    }).join("") + "</div>";
  }

  function bars(rows, nameKey, valueKey, money) {
    const list = rows.filter((r) => Number(r[valueKey]) > 0);
    if (!list.length) return '<p class="help">Sem valores registrados.</p>';
    const max = Math.max.apply(null, list.map((r) => Number(r[valueKey]))) || 1;
    const total = list.reduce((a, r) => a + Number(r[valueKey]), 0);
    return '<div style="margin-bottom:12px;font-size:11px;color:var(--muted)">Total: <b style="color:var(--ink);font-family:var(--mono)">' + (money ? App.money(total) : total) + "</b></div>" +
      list.map(function (r) {
        const w = Math.max(2, Math.round((Number(r[valueKey]) / max) * 100));
        return '<div class="bar-row"><span class="bar-label" title="' + App.escape(r[nameKey]) + '">' + App.escape(r[nameKey]) + '</span><span class="bar-track"><span class="bar-fill alt" style="width:' + w + '%"></span></span><span class="bar-value">' + (money ? App.money(r[valueKey]) : r[valueKey]) + "</span></div>";
      }).join("");
  }

  function renderCategoria(body, rows) {
    body.innerHTML = bars(rows, "categoria", "total", true);
  }

  function renderEquip(body, rows) {
    body.innerHTML = bars(rows, "equipamento", "total", true);
  }
})();
