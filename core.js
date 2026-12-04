/* Núcleo: estado, formato, componentes e transições de status. */
(function () {
  const App = (window.App = window.App || {});
  const USER = (App.user = "Renata Alves - Comprador");

  App.state = {
    tab: "fila",
    filters: { status: null, setor: null, criticidade: null, busca: null, dias: null },
    counts: {},
    detailId: null,
    detailTab: "resumo",
    minhasNome: null,
    alertasDias: 2,
    novoItemCount: 0,
    busy: false,
  };

  App.STATUS = {
    solicitada: { label: "Solicitada", owner: "Comprador", desc: "Aguardando triagem do comprador" },
    em_analise: { label: "Em análise", owner: "Comprador", desc: "Em análise do comprador" },
    aprovada: { label: "Aprovada", owner: "Comprador", desc: "Aprovada — abrir cotação" },
    rejeitada: { label: "Rejeitada", owner: "Solicitante", desc: "Devolvida ao solicitante" },
    em_cotacao: { label: "Em cotação", owner: "Comprador", desc: "Cotação em andamento" },
    cotacao_aprovada: { label: "Cotação aprovada", owner: "Comprador", desc: "Aguardando emissão da OC" },
    oc_emitida: { label: "OC emitida", owner: "Aprovação", desc: "Aguardando aprovação da OC" },
    oc_aprovada: { label: "OC aprovada", owner: "Comprador", desc: "OC aprovada — enviar pedido" },
    pedido_enviado: { label: "Pedido enviado", owner: "Fornecedor", desc: "Aguardando confirmação do fornecedor" },
    comprado: { label: "Comprado", owner: "Fornecedor", desc: "Fornecedor confirmou o pedido" },
    em_transito: { label: "Em trânsito", owner: "Transportadora", desc: "Material em transporte" },
    recebido: { label: "Recebido", owner: "Almoxarifado", desc: "Recebido no almoxarifado" },
    cancelada: { label: "Cancelada", owner: "—", desc: "SOC cancelada" },
    devolvida: { label: "Devolvida", owner: "Comprador", desc: "Material devolvido ao fornecedor" },
  };

  App.STAGES = [
    "solicitada", "em_analise", "aprovada", "em_cotacao", "cotacao_aprovada",
    "oc_emitida", "oc_aprovada", "pedido_enviado", "comprado", "em_transito", "recebido",
  ];

  App.CATEGORIAS = [
    "Parafuso/Fixação", "Broca/Ferramenta de corte", "Rolamento", "Vedação/Retentor",
    "Elétrica", "Hidráulica/Pneumática", "EPI", "Lubrificante", "Material de consumo",
    "Serviço", "Outros",
  ];
  App.UNIDADES = ["UN", "PC", "CX", "KG", "M", "L", "PAR"];
  App.SETORES = ["Produção", "Manutenção", "Utilidades", "RH", "ADM", "Almoxarifado", "Outros"];
  App.TURNOS = ["Turno A", "Turno B", "Turno C", "Administrativo"];
  App.TIPOS = ["Corretiva", "Preventiva", "Preditiva", "Melhoria", "Reposição de estoque", "Serviço"];
  App.CRITICIDADES = ["Parada de máquina", "Alta", "Normal", "Baixa"];

  App.isActive = (s) => !["recebido", "cancelada", "devolvida", "rejeitada"].includes(s);

  App.escape = function (v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };
  const esc = App.escape;

  App.fmtDate = function (v) {
    if (!v) return "—";
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const p = v.split("-");
      return p[2] + "/" + p[1] + "/" + p[0];
    }
    const d = new Date(v);
    if (isNaN(d)) return "—";
    return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  };

  App.fmtDateTime = function (v) {
    if (!v) return "—";
    const d = new Date(v);
    if (isNaN(d)) return "—";
    return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) + " " +
      d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  };

  App.dateValue = function (v) {
    if (!v) return "";
    return String(v).slice(0, 10);
  };

  App.todayValue = function () {
    const d = new Date();
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    return p;
  };

  App.elapsed = function (dias) {
    const n = Number(dias || 0);
    if (n < 1) return Math.max(1, Math.round(n * 24)) + " h";
    return Math.floor(n) + " d";
  };

  App.prazo = function (dateStr) {
    if (!dateStr) return { text: "—", cls: "" };
    const p = String(dateStr).slice(0, 10).split("-");
    if (p.length !== 3) return { text: "—", cls: "" };
    const target = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const d = Math.round((target - today) / 86400000);
    if (d < 0) return { text: "Atrasado " + Math.abs(d) + " d", cls: "late" };
    if (d === 0) return { text: "Hoje", cls: "today" };
    if (d === 1) return { text: "Amanhã", cls: "" };
    return { text: "em " + d + " d", cls: "" };
  };

  App.money = function (v) {
    if (v === null || v === undefined || v === "") return "—";
    return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  };

  App.badge = function (status) {
    const s = App.STATUS[status] || { label: status };
    return '<span class="badge st-' + esc(status) + '">' + esc(s.label) + "</span>";
  };

  App.crit = function (c) {
    const cls = { "Parada de máquina": "crit-parada", "Alta": "crit-alta", "Normal": "crit-normal", "Baixa": "crit-baixa" }[c] || "crit-normal";
    return '<span class="crit ' + cls + '">' + esc(c) + "</span>";
  };

  App.isAlert = function (soc) {
    const dias = soc ? Number(soc.dias_no_status !== undefined ? soc.dias_no_status : soc.dias_status || 0) : 0;
    return soc && soc.criticidade === "Parada de máquina" && App.isActive(soc.status) && dias > 2;
  };

  App.agentdbConfirm = function (msg) {
    return window.agentdb.confirm(msg, { danger: true, confirmLabel: "Confirmar", cancelLabel: "Cancelar" });
  };

  App.q = async function (name, params) {
    const res = await window.agentdb.executeQuery(name, params || {});
    return res.rows || [];
  };

  App.toast = function (msg, type) {
    const root = document.getElementById("toast-root");
    const el = document.createElement("div");
    el.className = "toast " + (type === "err" ? "err" : "ok");
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .25s"; }, 3200);
    setTimeout(() => el.remove(), 3600);
  };

  App.modal = function (opts) {
    const root = document.getElementById("modal-root");
    const submitCls = opts.submitClass || "btn-primary";
    root.innerHTML =
      '<div class="modal-overlay">' +
      '<form class="modal" novalidate>' +
      '<div class="modal-head"><h3>' + esc(opts.title) + "</h3>" + (opts.subtitle ? "<p>" + esc(opts.subtitle) + "</p>" : "") + "</div>" +
      '<div class="modal-body">' + opts.body + '<div class="err" id="modal-err" hidden></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-cancel>' + esc(opts.cancelLabel || "Cancelar") + "</button>" +
      '<button type="submit" class="btn ' + submitCls + '">' + esc(opts.submitLabel || "Confirmar") + "</button></div>" +
      "</form></div>";
    const overlay = root.querySelector(".modal-overlay");
    const form = root.querySelector("form");
    const errEl = root.querySelector("#modal-err");
    const submit = root.querySelector('button[type="submit"]');

    function close() { root.innerHTML = ""; document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    root.querySelector("[data-cancel]").onclick = close;
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      errEl.hidden = true;
      submit.disabled = true;
      const original = submit.textContent;
      submit.innerHTML = '<span class="spin"></span>Salvando';
      try {
        await opts.onSubmit(form);
        close();
      } catch (err) {
        console.error("[action]", err);
        errEl.textContent = err.message || String(err);
        errEl.hidden = false;
        submit.disabled = false;
        submit.textContent = original;
      }
    });
    const first = form.querySelector("input:not([type=hidden]), select, textarea");
    if (first) setTimeout(() => first.focus(), 40);
    return { close: close };
  };

  App.field = function (label, name, value, opts) {
    opts = opts || {};
    const req = opts.required ? ' required' : "";
    const ph = opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "";
    if (opts.type === "textarea") {
      return '<div class="field' + (opts.span ? " span-2" : "") + '"><label for="f-' + name + '">' + esc(label) + (opts.required ? ' <span class="req">*</span>' : "") + "</label>" +
        '<textarea class="textarea" id="f-' + name + '" name="' + name + '"' + req + ph + ">" + esc(value || "") + "</textarea>" +
        (opts.help ? '<div class="help">' + esc(opts.help) + "</div>" : "") + "</div>";
    }
    if (opts.type === "select") {
      const choices = (opts.options || []).map(function (o) {
        const val = typeof o === "string" ? o : o.value;
        const lab = typeof o === "string" ? o : o.label;
        return '<option value="' + esc(val) + '"' + (String(value) === String(val) ? " selected" : "") + ">" + esc(lab) + "</option>";
      }).join("");
      return '<div class="field' + (opts.span ? " span-2" : "") + '"><label for="f-' + name + '">' + esc(label) + (opts.required ? ' <span class="req">*</span>' : "") + "</label>" +
        '<select class="select" id="f-' + name + '" name="' + name + '"' + req + ">" + (opts.placeholder ? '<option value="">' + esc(opts.placeholder) + "</option>" : "") + choices + "</select></div>";
    }
    return '<div class="field' + (opts.span ? " span-2" : "") + '"><label for="f-' + name + '">' + esc(label) + (opts.required ? ' <span class="req">*</span>' : "") + "</label>" +
      '<input class="input" id="f-' + name + '" name="' + name + '" type="' + (opts.type || "text") + '" value="' + esc(value || "") + '"' + req + ph + (opts.step ? ' step="' + opts.step + '"' : "") + (opts.min !== undefined ? ' min="' + opts.min + '"' : "") + ">" +
      (opts.help ? '<div class="help">' + esc(opts.help) + "</div>" : "") + "</div>";
  };

  App.val = function (form, name) {
    const el = form.elements[name];
    if (!el) return null;
    if (el.type === "checkbox") return el.checked;
    const v = String(el.value || "").trim();
    return v === "" ? null : v;
  };

  App.actionsFor = function (status) {
    switch (status) {
      case "solicitada": return [{ key: "assumir", label: "Assumir e analisar", cls: "btn-primary" }];
      case "em_analise": return [
        { key: "aprovar", label: "Aprovar", cls: "btn-primary" },
        { key: "rejeitar", label: "Rejeitar", cls: "btn-danger" },
      ];
      case "aprovada": return [{ key: "iniciar_cotacao", label: "Iniciar cotação", cls: "btn-primary" }];
      case "em_cotacao": return [{ key: "aprovar_cotacao", label: "Aprovar cotação", cls: "btn-primary" }];
      case "cotacao_aprovada": return [{ key: "emitir_oc", label: "Emitir OC", cls: "btn-primary" }];
      case "oc_emitida": return [{ key: "aprovar_oc", label: "Aprovar OC", cls: "btn-primary" }];
      case "oc_aprovada": return [{ key: "enviar_pedido", label: "Pedido enviado", cls: "btn-primary" }];
      case "pedido_enviado": return [{ key: "confirmar", label: "Fornecedor confirmou", cls: "btn-primary" }];
      case "comprado": return [{ key: "transito", label: "Registrar despacho", cls: "btn-primary" }];
      case "em_transito": return [{ key: "receber", label: "Registrar recebimento", cls: "btn-primary" }];
      case "recebido": return [{ key: "devolver", label: "Registrar devolução", cls: "btn-danger" }];
      case "rejeitada": return [{ key: "reabrir", label: "Reabrir SOC", cls: "btn-primary" }];
      default: return [];
    }
  };

  App.canCancel = function (status) {
    return ["solicitada", "em_analise", "aprovada", "em_cotacao", "cotacao_aprovada", "oc_emitida", "oc_aprovada", "pedido_enviado", "comprado", "em_transito"].includes(status);
  };

  async function history(soc, status, comment) {
    await App.q("registrar_historico", {
      soc_id: soc.id, status_anterior: soc.status, status_novo: status,
      usuario: USER, comentario: comment,
    });
  }

  async function finish(soc, msg) {
    App.toast(msg || "Status atualizado.", "ok");
    if (App.notifyChange) await App.notifyChange(soc.id);
  }

  function valorAtual(soc) {
    return soc && soc.valor_aprovado !== null && soc.valor_aprovado !== undefined && soc.valor_aprovado !== ""
      ? Number(soc.valor_aprovado) : null;
  }

  App.quickApprove = function (soc) {
    const atual = valorAtual(soc);
    App.modal({
      title: "Aprovar SOC",
      subtitle: soc.numero + (soc.equipamento ? " · " + soc.equipamento : ""),
      body: '<div class="alert-line info">Informe o valor máximo autorizado para esta compra. Ele vira o teto das cotações e fica visível na ficha da SOC.</div>' +
        '<div class="form-grid">' +
        App.field("Valor aprovado (R$)", "valor", atual !== null ? atual : "", { type: "number", step: "0.01", min: 0, required: true, placeholder: "0,00" }) +
        App.field("Comentário", "comentario", "Aprovada na triagem do comprador.", { type: "textarea", span: true, required: true }) +
        "</div>",
      submitLabel: "Aprovar SOC",
      onSubmit: async function (form) {
        const valor = Number(String(App.val(form, "valor") || "").replace(",", "."));
        if (!isFinite(valor) || valor <= 0) throw new Error("Informe o valor aprovado maior que zero.");
        const comentario = App.val(form, "comentario") || "Aprovada na triagem do comprador.";
        await App.q("aprovar_soc", { id: soc.id, valor: valor });
        await history(soc, "aprovada", comentario + " Valor aprovado: " + App.money(valor) + ".");
        await finish(soc, "SOC " + soc.numero + " aprovada.");
      },
    });
  };

  App.editValorAprovado = function (soc) {
    const atual = valorAtual(soc);
    App.modal({
      title: "Valor aprovado",
      subtitle: soc.numero + " · teto para as cotações",
      body: '<div class="alert-line info">Este valor é o limite autorizado para a compra. A OC não pode ser emitida acima dele.</div>' +
        App.field("Valor aprovado (R$)", "valor", atual !== null ? atual : "", { type: "number", step: "0.01", min: 0, required: true, placeholder: "0,00" }),
      submitLabel: "Salvar valor",
      onSubmit: async function (form) {
        const valor = Number(String(App.val(form, "valor") || "").replace(",", "."));
        if (!isFinite(valor) || valor <= 0) throw new Error("Informe um valor maior que zero.");
        await App.q("set_valor_aprovado", { id: soc.id, valor: valor });
        App.toast("Valor aprovado atualizado.");
        if (App.notifyChange) await App.notifyChange(soc.id);
      },
    });
  };

  App.runAction = async function (soc, key) {
    if (key === "aprovar") return App.quickApprove(soc);
    const cur = App.STATUS[soc.status] || {};
    const commentField = App.field("Comentário obrigatório", "comentario", "", {
      type: "textarea", required: true, span: true,
      placeholder: "Registre o que motivou esta mudança. Fica no histórico da SOC.",
    });

    if (key === "assumir") {
      return App.modal({
        title: "Assumir SOC", subtitle: soc.numero + " · " + cur.label,
        body: '<div class="alert-line warn">A SOC entra em análise do comprador. O solicitante passa a ver você como responsável.</div>' + commentField,
        submitLabel: "Assumir",
        onSubmit: async function (form) {
          const c = App.val(form, "comentario");
          await App.q("mudar_status", { id: soc.id, status: "em_analise" });
          await history(soc, "em_analise", c);
          await finish(soc, "SOC em análise.");
        },
      });
    }

    if (key === "rejeitar") {
      return App.modal({
        title: "Rejeitar SOC", subtitle: soc.numero + " · o solicitante poderá reabrir",
        body: '<div class="alert-line danger">O motivo é obrigatório e fica visível para o solicitante.</div>' +
          App.field("Motivo da rejeição", "motivo", "", { type: "textarea", required: true, span: true, placeholder: "Ex.: item fora do padrão, justificativa insuficiente, sem orçamento no período." }),
        submitLabel: "Rejeitar SOC", submitClass: "btn-danger",
        onSubmit: async function (form) {
          const motivo = App.val(form, "motivo");
          await App.q("rejeitar", { id: soc.id, motivo: motivo });
          await history(soc, "rejeitada", "SOC rejeitada. Motivo: " + motivo);
          await finish(soc, "SOC rejeitada e devolvida ao solicitante.");
        },
      });
    }

    if (key === "iniciar_cotacao") {
      return App.modal({
        title: "Iniciar cotação", subtitle: soc.numero,
        body: '<div class="alert-line warn">Registre no mínimo 3 fornecedores na aba Cotações antes de aprovar a cotação.</div>' + commentField,
        submitLabel: "Iniciar cotação",
        onSubmit: async function (form) {
          const c = App.val(form, "comentario");
          await App.q("mudar_status", { id: soc.id, status: "em_cotacao" });
          await history(soc, "em_cotacao", c);
          await finish(soc, "Cotação iniciada.");
        },
      });
    }

    if (key === "aprovar_cotacao") {
      const [quotes] = await Promise.all([App.q("soc_cotacoes_list", { soc_id: soc.id })]);
      const selected = quotes.find((x) => x.selecionada);
      const just = soc.cotacao_unica_justificativa;
      let warn = "";
      if (quotes.length < 3 && !just) {
        warn = '<div class="alert-line danger">Esta SOC tem ' + quotes.length + " fornecedor(es). Registre pelo menos 3 ou escreva a justificativa para cotação única abaixo.</div>" +
          App.field("Justificativa para cotação única", "justificativa", "", { type: "textarea", span: true, placeholder: "Explique por que não foi possível consultar 3 fornecedores." });
      } else if (quotes.length < 3) {
        warn = '<div class="alert-line warn">Cotação única justificada: ' + esc(just) + "</div>";
      } else {
        warn = '<div class="alert-line warn">' + quotes.length + " fornecedores consultados. " + (selected ? "Vencedor: " + esc(selected.fornecedor) + "." : "Selecione a proposta vencedora antes de aprovar.") + "</div>";
      }
      if (quotes.length > 0 && !selected) {
        warn += '<div class="alert-line danger">Nenhuma cotação marcada como vencedora. Volte à aba Cotações e selecione uma proposta.</div>';
      }
      return App.modal({
        title: "Aprovar cotação", subtitle: soc.numero + " · " + quotes.length + " fornecedor(es)",
        body: warn + commentField,
        submitLabel: "Aprovar cotação",
        onSubmit: async function (form) {
          const justEl = form.elements["justificativa"];
          const justVal = justEl ? App.val(form, "justificativa") : null;
          if (!quotes.length) throw new Error("Registre ao menos um fornecedor antes de aprovar a cotação.");
          if (quotes.length < 3 && !just && !justVal) throw new Error("Informe a justificativa para cotação única.");
          if (quotes.length > 0 && !selected) throw new Error("Selecione a proposta vencedora na aba Cotações.");
          if (justVal) await App.q("set_cotacao_unica", { id: soc.id, justificativa: justVal });
          const c = App.val(form, "comentario");
          await App.q("mudar_status", { id: soc.id, status: "cotacao_aprovada" });
          await history(soc, "cotacao_aprovada", c);
          await finish(soc, "Cotação aprovada.");
        },
      });
    }

    if (key === "emitir_oc") {
      const quotes = await App.q("soc_cotacoes_list", { soc_id: soc.id });
      const selected = quotes.find((x) => x.selecionada);
      return App.modal({
        title: "Emitir ordem de compra", subtitle: soc.numero,
        body: (soc.valor_aprovado !== null && soc.valor_aprovado !== undefined && soc.valor_aprovado !== ""
            ? '<div class="alert-line info">Valor aprovado: <b>' + App.money(soc.valor_aprovado) + '</b>. A OC não pode passar desse teto.</div>'
            : '<div class="alert-line warn">SOC sem valor aprovado definido. Defina o teto na aba Resumo antes de emitir.</div>') +
          '<div class="alert-line warn">A OC emitida aguarda aprovação registrada antes de seguir.</div>' +
          '<div class="form-grid">' +
          App.field("Número da OC", "oc_numero", "", { required: true, placeholder: "OC-2026-0001" }) +
          App.field("Fornecedor vencedor", "fornecedor", selected ? selected.fornecedor : "", { required: true }) +
          App.field("Valor total (R$)", "valor", "", { type: "number", step: "0.01", min: 0, required: true }) +
          App.field("Data de emissão", "data", App.todayValue(), { type: "date", required: true }) +
          App.field("Comentário obrigatório", "comentario", "OC emitida para o fornecedor vencedor.", { type: "textarea", required: true, span: true }) +
          "</div>",
        submitLabel: "Emitir OC",
        onSubmit: async function (form) {
          const d = {
            id: soc.id, numero: App.val(form, "oc_numero"), fornecedor: App.val(form, "fornecedor"),
            valor: Number(App.val(form, "valor")), data: App.val(form, "data"),
          };
          const teto = (soc.valor_aprovado !== null && soc.valor_aprovado !== undefined && soc.valor_aprovado !== "")
            ? Number(soc.valor_aprovado) : null;
          if (teto !== null && d.valor > teto + 0.001) {
            throw new Error("Valor acima do aprovado (" + App.money(teto) + "). Revise a aprovação na aba Resumo.");
          }
          await App.q("set_oc", d);
          await history(soc, "oc_emitida", App.val(form, "comentario"));
          await finish(soc, "OC " + d.numero + " emitida.");
        },
      });
    }

    if (key === "aprovar_oc") {
      return App.modal({
        title: "Aprovar OC", subtitle: soc.numero + " · " + (soc.oc_numero || "OC"),
        body: '<div class="alert-line danger">Não é possível avançar sem o nome do aprovador.</div>' +
          '<div class="form-grid">' +
          App.field("Aprovador", "aprovador", "", { required: true, placeholder: "Nome e área de quem aprova" }) +
          App.field("Data da aprovação", "data", App.todayValue(), { type: "date", required: true }) +
          App.field("Comentário obrigatório", "comentario", "OC aprovada.", { type: "textarea", required: true, span: true }) +
          "</div>",
        submitLabel: "Registrar aprovação",
        onSubmit: async function (form) {
          const aprovador = App.val(form, "aprovador");
          if (!aprovador) throw new Error("Informe o aprovador.");
          await App.q("aprovar_oc", { id: soc.id, aprovador: aprovador, data: App.val(form, "data") });
          await history(soc, "oc_aprovada", App.val(form, "comentario"));
          await finish(soc, "OC aprovada por " + aprovador + ".");
        },
      });
    }

    if (key === "enviar_pedido") {
      return App.modal({
        title: "Pedido enviado ao fornecedor", subtitle: soc.numero,
        body: commentField,
        submitLabel: "Confirmar envio",
        onSubmit: async function (form) {
          const c = App.val(form, "comentario");
          await App.q("mudar_status", { id: soc.id, status: "pedido_enviado" });
          await history(soc, "pedido_enviado", c);
          await finish(soc, "Pedido marcado como enviado.");
        },
      });
    }

    if (key === "confirmar") {
      return App.modal({
        title: "Fornecedor confirmou o pedido", subtitle: soc.numero,
        body: '<div class="form-grid">' +
          App.field("Data da confirmação", "data", App.todayValue(), { type: "date", required: true }) +
          App.field("Comentário obrigatório", "comentario", "Fornecedor confirmou o pedido.", { type: "textarea", required: true, span: true }) +
          "</div>",
        submitLabel: "Registrar confirmação",
        onSubmit: async function (form) {
          await App.q("confirmar_fornecimento", { id: soc.id, data: App.val(form, "data") });
          await history(soc, "comprado", App.val(form, "comentario"));
          await finish(soc, "Pedido confirmado pelo fornecedor.");
        },
      });
    }

    if (key === "transito") {
      return App.modal({
        title: "Registrar despacho", subtitle: soc.numero,
        body: '<div class="form-grid">' +
          App.field("Transportadora", "transportadora", "", { required: true }) +
          App.field("Data do despacho", "despacho", App.todayValue(), { type: "date", required: true }) +
          App.field("Previsão de entrega", "previsao", "", { type: "date", required: true }) +
          App.field("Comentário obrigatório", "comentario", "Material despachado.", { type: "textarea", required: true, span: true }) +
          "</div>",
        submitLabel: "Em trânsito",
        onSubmit: async function (form) {
          await App.q("registrar_transito", {
            id: soc.id, transportadora: App.val(form, "transportadora"),
            despacho: App.val(form, "despacho"), previsao: App.val(form, "previsao"),
          });
          await history(soc, "em_transito", App.val(form, "comentario"));
          await finish(soc, "SOC em trânsito.");
        },
      });
    }

    if (key === "receber") {
      return App.modal({
        title: "Registrar recebimento", subtitle: soc.numero,
        body: '<div class="form-grid">' +
          App.field("Data do recebimento", "data", App.todayValue(), { type: "date", required: true }) +
          App.field("Quem recebeu", "recebido_por", "", { required: true, placeholder: "Nome e área" }) +
          App.field("Número da nota fiscal", "nf", "", { required: true }) +
          App.field("Quantidade recebida", "qtd", "", { placeholder: "Ex.: 2 de 2 itens" }) +
          '<div class="field span-2"><label class="check"><input type="checkbox" name="divergencia"> Recebimento com divergência</label></div>' +
          App.field("Justificativa da divergência", "obs", "", { type: "textarea", span: true, placeholder: "Obrigatória se houver divergência." }) +
          App.field("Comentário obrigatório", "comentario", "Recebimento registrado pelo almoxarifado.", { type: "textarea", required: true, span: true }) +
          "</div>",
        submitLabel: "Confirmar recebimento",
        onSubmit: async function (form) {
          const div = App.val(form, "divergencia");
          const obs = App.val(form, "obs");
          if (div && !obs) throw new Error("Descreva a divergência.");
          await App.q("registrar_recebimento", {
            id: soc.id, data: App.val(form, "data"), recebido_por: App.val(form, "recebido_por"),
            nota_fiscal: App.val(form, "nf"), divergencia: !!div, obs: obs,
          });
          await history(soc, "recebido", App.val(form, "comentario"));
          await finish(soc, "Recebimento registrado.");
        },
      });
    }

    if (key === "devolver") {
      return App.modal({
        title: "Registrar devolução", subtitle: soc.numero,
        body: '<div class="alert-line danger">A devolução encerra esta SOC e exige motivo.</div>' +
          App.field("Motivo da devolução", "motivo", "", { type: "textarea", required: true, span: true }),
        submitLabel: "Registrar devolução", submitClass: "btn-danger",
        onSubmit: async function (form) {
          const motivo = App.val(form, "motivo");
          await App.q("registrar_devolucao", { id: soc.id, motivo: motivo });
          await history(soc, "devolvida", "SOC devolvida. Motivo: " + motivo);
          await finish(soc, "SOC devolvida ao fornecedor.");
        },
      });
    }

    if (key === "reabrir") {
      return App.modal({
        title: "Reabrir SOC", subtitle: soc.numero + " · volta para análise do comprador",
        body: '<div class="alert-line warn">A SOC rejeitada será reaberta e voltará para a fila do comprador.</div>' + commentField,
        submitLabel: "Reabrir",
        onSubmit: async function (form) {
          const c = App.val(form, "comentario");
          await App.q("mudar_status", { id: soc.id, status: "em_analise" });
          await history(soc, "em_analise", c);
          await finish(soc, "SOC reaberta.");
        },
      });
    }

    if (key === "cancelar") {
      return App.modal({
        title: "Cancelar SOC", subtitle: soc.numero,
        body: '<div class="alert-line danger">O cancelamento encerra a SOC e fica no histórico.</div>' +
          App.field("Motivo do cancelamento", "motivo", "", { type: "textarea", required: true, span: true }),
        submitLabel: "Cancelar SOC", submitClass: "btn-danger", cancelLabel: "Voltar",
        onSubmit: async function (form) {
          const motivo = App.val(form, "motivo");
          await App.q("cancelar", { id: soc.id, motivo: motivo });
          await history(soc, "cancelada", "SOC cancelada. Motivo: " + motivo);
          await finish(soc, "SOC cancelada.");
        },
      });
    }
  };
})();
