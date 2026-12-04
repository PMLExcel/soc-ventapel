/* Kanban do fluxo: arrastar move a SOC para a próxima etapa. */
(function () {
  const App = window.App;
  App.views = App.views || {};
  let rowsCache = [];
  let justDragged = 0;

  const view = {
    eyebrow: "Fluxo",
    title: "Kanban de compras",
    sub: "Arraste o cartão para a próxima etapa. Etapas com regra pedem confirmação.",
    actions: function () {
      return '<span class="tag">' + App.STAGES.length + " etapas</span>" + '<button class="btn" id="btn-refresh-kanban">Atualizar</button>';
    },
    render: render,
  };
  App.views.kanban = view;

  async function render(el) {
    el.innerHTML = '<div class="card"><div class="loading-line"><span class="spin"></span>Carregando quadro…</div></div>';
    const refresh = document.getElementById("btn-refresh-kanban");
    if (refresh) refresh.onclick = () => render(el);
    try {
      const rows = await App.q("fila_socs", { status: null, setor: null, criticidade: null, busca: null, dias: null });
      rowsCache = rows;
      renderBoard(el, rows);
    } catch (err) {
      console.error("[kanban]", err);
      el.innerHTML = '<div class="card"><div class="empty"><b>Não foi possível carregar o quadro</b>' + App.escape(err.message) + "</div></div>";
    }
  }

  function renderBoard(el, rows) {
    const active = rows.filter((r) => App.STAGES.includes(r.status));
    const out = rows.length - active.length;
    el.innerHTML =
      '<div class="alert-banner info" style="margin-bottom:12px"><span>Arraste um cartão para a etapa seguinte. Aprovar OC exige aprovador; rejeitar exige motivo — use a ficha da SOC.</span></div>' +
      '<div class="kanban" id="kanban">' + App.STAGES.map(function (st) {
        const cards = active.filter((r) => r.status === st);
        return '<div class="kcol" data-status="' + st + '">' +
          '<div class="kcol-head"><span class="name"><span class="badge st-' + st + '" style="padding:0;background:transparent"></span>' + App.escape(App.STATUS[st].label) + "</span>" +
          '<span class="kcol-count">' + cards.length + "</span></div>" +
          '<div class="kcol-body" data-status="' + st + '">' + cards.map(cardHtml).join("") + "</div></div>";
      }).join("") + "</div>" +
      '<p class="help" style="margin-top:2px">' + active.length + " SOC(s) no fluxo" + (out > 0 ? " · " + out + " encerrada(s) ou rejeitada(s) fora do quadro" : "") + ".</p>";

    el.querySelectorAll(".kcard").forEach(function (c) {
      c.onclick = function () {
        if (Date.now() - justDragged < 300) return;
        App.openSoc(Number(c.getAttribute("data-id")));
      };
    });

    if (window.Sortable) {
      el.querySelectorAll(".kcol-body").forEach(function (body) {
        window.Sortable.create(body, {
          group: "soc-kanban",
          animation: 140,
          ghostClass: "sortable-ghost",
          dragClass: "sortable-drag",
          onStart: function () { justDragged = Date.now(); },
          onEnd: function (evt) {
            justDragged = Date.now();
            const socId = Number(evt.item.getAttribute("data-id"));
            const target = evt.to.getAttribute("data-status");
            const soc = rowsCache.find((r) => r.id === socId);
            renderBoard(el, rowsCache);
            if (!soc || !target || soc.status === target) return;
            handleDrop(soc, target);
          },
        });
      });
    }
  }

  function cardHtml(s) {
    const alert = App.isAlert(s);
    const p = App.prazo(s.prazo_desejado);
    return '<div class="kcard' + (alert ? " alert" : "") + '" data-id="' + s.id + '">' +
      '<div class="kcard-top"><span class="kcard-soc">' + App.escape(s.numero) + "</span>" + App.crit(s.criticidade) + "</div>" +
      '<div class="kcard-equip">' + App.escape(s.equipamento || "Sem equipamento") + "</div>" +
      '<div class="kcard-sub">' + App.escape(s.solicitante_nome) + " · " + App.escape(s.setor) + "</div>" +
      '<div class="kcard-foot"><span class="stalled' + (alert ? " red" : "") + '">' + App.elapsed(s.dias_no_status) + " parado</span>" +
      '<span class="prazo ' + p.cls + '">' + App.escape(p.text) + "</span></div></div>";
  }

  function nextOf(status) {
    const i = App.STAGES.indexOf(status);
    return i >= 0 && i < App.STAGES.length - 1 ? App.STAGES[i + 1] : null;
  }

  function handleDrop(soc, target) {
    const next = nextOf(soc.status);
    if (next !== target) {
      App.toast("Etapa não permitida por arraste. Abra a SOC para registrar a mudança.", "err");
      return;
    }
    const map = {
      em_analise: "assumir",
      aprovada: "aprovar",
      em_cotacao: "iniciar_cotacao",
      cotacao_aprovada: "aprovar_cotacao",
      oc_emitida: "emitir_oc",
      oc_aprovada: "aprovar_oc",
      pedido_enviado: "enviar_pedido",
      comprado: "confirmar",
      em_transito: "transito",
      recebido: "receber",
    };
    if (soc.status === "solicitada") return App.runAction(soc, "assumir");
    if (soc.status === "em_analise") return App.quickApprove(soc);
    const key = map[soc.status];
    if (key) return App.runAction(soc, key);
    App.toast("Mudança não permitida por arraste.", "err");
  }
})();
