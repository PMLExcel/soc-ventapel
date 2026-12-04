/* Ventapel · Solicitar compra — formulário público (mobile-first) */
(function () {
  "use strict";

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  const GROUP_LINK = "https://chat.whatsapp.com/CWktjNWkub9BTc0v7q3zjm";
  const WA_SHARE = "https://wa.me/?text=";

  const CATEGORIAS = [
    "Parafuso/Fixação", "Broca/Ferramenta de corte", "Rolamento", "Vedação/Retentor",
    "Elétrica", "Hidráulica/Pneumática", "EPI", "Lubrificante", "Material de consumo",
    "Serviço", "Outros",
  ];

  const state = {
    step: 1,
    catalog: [],
    catalogFailed: false,
    items: [],
    seq: 0,
    submitting: false,
    soc: null,
    summary: "",
  };

  const esc = (v) => String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const nf = (v) => {
    const n = Number(v);
    if (!isFinite(n)) return "0";
    return n % 1 === 0 ? String(n) : n.toFixed(2).replace(".", ",");
  };

  const fmtDate = (iso) => {
    if (!iso) return "—";
    const p = String(iso).slice(0, 10).split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : "—";
  };

  const todayISO = () => {
    const d = new Date();
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
  };

  async function q(name, params) {
    const res = await window.agentdb.executeQuery(name, params || {});
    return (res && res.rows) || [];
  }

  /* ---------------- passos ---------------- */
  function setStep(n, opts) {
    state.step = n;
    $$(".step-panel").forEach((p) => { p.hidden = Number(p.dataset.panel) !== n; });
    $$("#steps .step").forEach((s) => {
      const k = Number(s.dataset.step);
      s.classList.toggle("is-active", k === n);
      s.classList.toggle("is-done", k < n);
    });
    const back = $("#btn-back");
    const next = $("#btn-next");
    back.hidden = n === 1;
    next.textContent = n === 3 ? "Enviar solicitação" : "Continuar";
    clearError();
    if (n === 3) renderReview();
    if (!opts || !opts.keepScroll) {
      const y = $(".wrap").getBoundingClientRect().top + window.scrollY - 8;
      window.scrollTo({ top: Math.max(y, 0), behavior: "smooth" });
    }
  }

  function showError(msg, field) {
    const box = $("#form-error");
    box.textContent = msg;
    box.hidden = false;
    if (field) {
      field.classList.add("is-error");
      field.focus({ preventScroll: false });
      field.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  function clearError() {
    $("#form-error").hidden = true;
    $$(".is-error").forEach((el) => el.classList.remove("is-error"));
  }

  function validateStep(n) {
    if (n === 1) {
      const nome = $("#nome"), setor = $("#setor");
      if (!nome.value.trim()) return showError("Informe seu nome completo.", nome), false;
      if (!setor.value) return showError("Selecione o setor.", setor), false;
    }
    if (n === 2) {
      const eq = $("#equipamento"), prazo = $("#prazo");
      if (!eq.value.trim()) return showError("Informe o equipamento ou ativo.", eq), false;
      if (!prazo.value) return showError("Informe o prazo desejado.", prazo), false;
      if (!state.items.length) return showError("Adicione pelo menos um item à solicitação."), false;
    }
    if (n === 3) {
      const j = $("#justificativa");
      if (!j.value.trim()) return showError("Escreva os detalhes da solicitação.", j), false;
    }
    return true;
  }

  /* ---------------- catálogo ---------------- */
  async function loadCatalog() {
    const status = $("#catalog-status");
    try {
      const rows = await q("form_catalogo");
      state.catalog = Array.isArray(rows) ? rows : [];
      state.catalogFailed = false;
    } catch (err) {
      state.catalog = [];
      state.catalogFailed = true;
    }
    if (!state.catalog.length) {
      status.innerHTML = state.catalogFailed
        ? "Não foi possível carregar o catálogo agora. Descreva o item abaixo — o comprador recebe o pedido de cadastro."
        : "Catálogo sem itens ativos. Descreva o item abaixo.";
    } else {
      status.textContent = state.catalog.length + " itens ativos. Busque por nome, código ou medida.";
    }
    const catSel = $("#cat-categoria");
    const cats = Array.from(new Set(state.catalog.map((c) => c.categoria).filter(Boolean))).sort();
    catSel.innerHTML = '<option value="">Todas as categorias</option>' +
      cats.map((c) => '<option value="' + esc(c) + '">' + esc(c) + "</option>").join("");
    const niCat = $("#ni-cat");
    niCat.innerHTML = CATEGORIAS.map((c) => '<option value="' + esc(c) + '">' + esc(c) + "</option>").join("");
    renderCatalog();
  }

  function renderCatalog() {
    const box = $("#catalog-list");
    const status = $("#catalog-status");
    if (!state.catalog.length) { box.innerHTML = ""; return; }
    const term = ($("#busca").value || "").trim().toLowerCase();
    const cat = $("#cat-categoria").value;
    const words = term.split(/\s+/).filter(Boolean);
    const list = state.catalog.filter((it) => {
      if (cat && it.categoria !== cat) return false;
      if (!words.length) return true;
      const hay = [it.codigo, it.descricao, it.especificacao, it.categoria].join(" ").toLowerCase();
      return words.every((w) => hay.indexOf(w) >= 0);
    });
    const shown = list.slice(0, 24);
    if (!shown.length) {
      box.innerHTML = '<div class="empty-items">Nenhum item encontrado. Ajuste a busca ou descreva o item abaixo.</div>';
      status.textContent = "0 de " + state.catalog.length + " itens.";
      return;
    }
    box.innerHTML = shown.map((it) => {
      const added = state.items.some((x) => x.catalogo_item_id !== null && String(x.catalogo_item_id) === String(it.id));
      return '<button type="button" class="cat-item' + (added ? " added" : "") + '" data-act="cat-add" data-id="' + esc(it.id) + '">' +
        '<span style="min-width:0"><b>' + esc(it.descricao) + "</b>" +
        "<small>" + esc(it.codigo) + " · " + esc(it.categoria) + "</small>" +
        (it.especificacao ? "<p>" + esc(it.especificacao) + "</p>" : "") + "</span>" +
        '<span class="add">' + (added ? "✓" : "+") + "</span></button>";
    }).join("");
    status.textContent = list.length > shown.length
      ? "Mostrando " + shown.length + " de " + list.length + ". Refine a busca."
      : list.length + (list.length === 1 ? " item encontrado." : " itens encontrados.");
  }

  function addCatalogItem(id) {
    const it = state.catalog.find((c) => String(c.id) === String(id));
    if (!it || state.items.some((x) => x.catalogo_item_id !== null && String(x.catalogo_item_id) === String(id))) return;
    state.items.push({
      key: ++state.seq,
      catalogo_item_id: Number(it.id),
      codigo: it.codigo,
      descricao: it.descricao,
      especificacao: it.especificacao || "",
      categoria: it.categoria || "",
      unidade: it.unidade || "UN",
      quantidade: 1,
      observacao: "",
      novo: false,
    });
    renderSelected();
    renderCatalog();
  }

  function addManualItem(data) {
    state.items.push({
      key: ++state.seq,
      catalogo_item_id: null,
      codigo: "NOVO",
      descricao: data.descricao,
      especificacao: data.especificacao,
      categoria: data.categoria,
      unidade: data.unidade,
      quantidade: data.quantidade,
      observacao: "",
      novo: true,
    });
    renderSelected();
    renderCatalog();
  }

  function renderSelected() {
    const box = $("#selected-items");
    const count = $("#items-count");
    count.textContent = state.items.length + (state.items.length === 1 ? " item" : " itens");
    count.classList.toggle("has", state.items.length > 0);
    if (!state.items.length) {
      box.innerHTML = '<div class="empty-items">Nenhum item ainda. Use a busca do catálogo abaixo.</div>';
      return;
    }
    box.innerHTML = state.items.map((it) => (
      '<div class="sel-item" data-key="' + it.key + '">' +
        '<div class="sel-top"><div><b>' + esc(it.descricao) + "</b>" +
          "<small>" + esc(it.codigo) + " · " + esc(it.categoria) + (it.novo ? " · novo item" : "") + "</small></div>" +
          '<button type="button" class="remove-btn" data-act="sel-remove" data-key="' + it.key + '">Remover</button></div>' +
        (it.especificacao ? '<div class="sel-spec">' + esc(it.especificacao) + "</div>" : '<div class="sel-spec">Sem especificação informada.</div>') +
        '<div class="sel-controls">' +
          '<div class="qty">' +
            '<button type="button" data-act="qty-dec" data-key="' + it.key + '" aria-label="Diminuir">−</button>' +
            '<input type="number" min="0.01" step="0.01" inputmode="decimal" value="' + esc(it.quantidade) + '" data-act="qty-set" data-key="' + it.key + '" aria-label="Quantidade">' +
            '<button type="button" data-act="qty-inc" data-key="' + it.key + '" aria-label="Aumentar">+</button>' +
          "</div>" +
          '<span class="unit">' + esc(it.unidade) + "</span>" +
          '<input class="obs" type="text" placeholder="Observação (opcional)" value="' + esc(it.observacao) + '" data-act="obs" data-key="' + it.key + '" maxlength="180">' +
        "</div>" +
      "</div>"
    )).join("");
  }

  /* ---------------- revisão ---------------- */
  function renderReview() {
    const nome = $("#nome").value.trim() || "—";
    const setor = $("#setor").value || "—";
    const eq = $("#equipamento").value.trim() || "—";
    const tipo = $("#tipo").value;
    const crit = (document.querySelector('input[name="criticidade"]:checked') || {}).value || "Normal";
    const prazo = $("#prazo").value;

    const rows = [
      ["Solicitante", nome],
      ["Setor", setor],
      ["Equipamento", eq],
      ["Tipo", tipo],
      ["Criticidade", crit],
      ["Prazo desejado", fmtDate(prazo)],
    ];

    const itemsHtml = state.items.length
      ? '<div class="review-items">' + state.items.map((it) => (
          '<div><span>' + esc(it.descricao) + (it.novo ? " (novo item)" : "") + "</span>" +
          '<span class="q">' + nf(it.quantidade) + " " + esc(it.unidade) + "</span></div>"
        )).join("") + "</div>"
      : '<div class="review-items"><div><span style="color:var(--muted)">Nenhum item adicionado</span><span></span></div></div>';

    $("#review-body").innerHTML = rows.map((r) => (
      '<div class="review-row"><span>' + esc(r[0]) + "</span><span>" + esc(r[1]) + "</span></div>"
    )).join("") + itemsHtml;
  }

  function copiaSync(text) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      ta.remove();
      if (ok) toastCopiou();
      return ok;
    } catch (e) { return false; }
  }

  function toastCopiou() {
    const el = document.createElement("div");
    el.textContent = "Resumo copiado. Cole no grupo.";
    el.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#0f171c;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;z-index:99;box-shadow:0 6px 20px rgba(0,0,0,.25)";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  /* ---------------- envio ---------------- */
  function buildSummary(soc, items) {
    const nome = $("#nome").value.trim();
    const setor = $("#setor").value;
    const eq = $("#equipamento").value.trim();
    const tipo = $("#tipo").value;
    const crit = (document.querySelector('input[name="criticidade"]:checked') || {}).value || "Normal";
    const prazo = $("#prazo").value;
    const just = $("#justificativa").value.trim();

    const lines = [];
    lines.push("*SOLICITAÇÃO DE COMPRA*");
    lines.push("*SOC:* " + soc.numero);
    lines.push("*Solicitante:* " + nome);
    lines.push("*Setor:* " + setor);
    lines.push("*Equipamento:* " + eq);
    lines.push("*Tipo:* " + tipo);
    lines.push("*Criticidade:* " + crit);
    lines.push("*Prazo desejado:* " + fmtDate(prazo));
    lines.push("");
    lines.push("*Itens*");
    items.forEach((it, i) => {
      lines.push((i + 1) + ". " + nf(it.quantidade) + " " + it.unidade + " · " + it.descricao + (it.novas ? " (novo item)" : ""));
    });
    lines.push("");
    lines.push("*Detalhes:* " + just);
    lines.push("");
    lines.push("Acompanhe pelo número da SOC com o comprador.");
    return lines.join("\n");
  }

  async function submit() {
    if (state.submitting) return;
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) {
      const badStep = !validateStep(1) ? 1 : !validateStep(2) ? 2 : 3;
      setStep(badStep, { keepScroll: true });
      validateStep(badStep);
      return;
    }
    state.submitting = true;
    const btn = $("#btn-next");
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Enviando…";
    clearError();

    const nome = $("#nome").value.trim();
    try {
      const socRows = await q("form_criar_soc", {
        nome: nome,
        matricula: null,
        setor: $("#setor").value,
        turno: null,
        equipamento: $("#equipamento").value.trim(),
        tag: null,
        tipo: $("#tipo").value,
        criticidade: (document.querySelector('input[name="criticidade"]:checked') || {}).value || "Normal",
        justificativa: $("#justificativa").value.trim(),
        prazo: $("#prazo").value || null,
        anexo_url: $("#anexo_url").value.trim() || null,
        anexo_desc: null,
      });
      const soc = socRows[0];
      if (!soc || !soc.id) throw new Error("SOC não retornada");

      await q("form_historico", { soc_id: soc.id, usuario: nome + " (solicitante)" });

      const fails = [];
      for (const it of state.items) {
        try {
          await q("form_add_item", {
            soc_id: soc.id,
            catalogo_item_id: it.catalogo_item_id,
            descricao: it.descricao,
            especificacao: it.especificacao,
            quantidade: it.quantidade,
            unidade: it.unidade,
            observacao: it.observacao || null,
            novo: !!it.novo,
          });
        } catch (e) {
          fails.push(it.descricao);
        }
      }
      for (const it of state.items.filter((x) => x.novo)) {
        try {
          await q("form_novo_item", {
            solicitante: nome,
            descricao: it.descricao,
            categoria: it.categoria,
            especificacao: it.especificacao,
            unidade: it.unidade,
            soc_id: soc.id,
          });
        } catch (e) {
          fails.push("cadastro: " + it.descricao);
        }
      }

      state.soc = soc;
      state.summary = buildSummary(soc, state.items);
      showSuccess(soc, fails);
    } catch (err) {
      console.error("[submit]", err);
      state.submitting = false;
      btn.disabled = false;
      btn.textContent = original;
      showError("Não foi possível enviar agora. Verifique a conexão e tente novamente. Se persistir, avise o comprador.");
    }
  }

  function showSuccess(soc, fails) {
    const wrap = $(".wrap");
    $("#soc-form").hidden = true;
    $("#steps").hidden = true;
    $(".intro").hidden = true;
    $("#navbar").hidden = true;

    const box = $("#success");
    box.innerHTML =
      '<div class="success">' +
        '<div class="success-mark">✓</div>' +
        '<span class="kicker">Solicitação registrada</span>' +
        '<div class="soc-number">' + esc(soc.numero) + "</div>" +
        "<p>O comprador já vê sua SOC na fila. Envie o resumo no grupo de compras.</p>" +
        (fails && fails.length
          ? '<div class="form-error" style="text-align:left;margin-top:14px">SOC criada, mas ' + fails.length +
            " item(ns) não foram enviados. Avise o comprador com o número acima.</div>"
          : "") +
        '<div class="summary"><pre id="summary-text">' + esc(state.summary) + "</pre></div>" +
        '<div class="success-actions">' +
          '<a class="btn btn-wa" id="btn-wa" target="_blank" rel="noopener" href="' + GROUP_LINK + '">Enviar no grupo</a>' +
          '<button type="button" class="btn btn-outline" id="btn-copy">Copiar resumo</button>' +
        "</div>" +
        '<p class="help" style="margin-top:10px">O resumo é copiado ao tocar em Enviar no grupo. No WhatsApp, é só colar na conversa.</p>' +
        '<button type="button" class="reset-link" id="btn-reset">Abrir outra solicitação</button>' +
      "</div>";
    box.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });

    const waBtn = $("#btn-wa");
    if (waBtn) waBtn.addEventListener("click", function () { copiaSync(state.summary); });

    $("#btn-copy").addEventListener("click", async function () {
      const text = state.summary;
      let ok = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch (e) { ok = false; }
      if (!ok) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        ta.remove();
      }
      const b = $("#btn-copy");
      b.textContent = ok ? "Copiado" : "Selecione o texto e copie";
      setTimeout(() => { b.textContent = "Copiar resumo"; }, 2600);
    });

    $("#btn-reset").addEventListener("click", () => window.location.reload());
  }

  /* ---------------- sheet de novo item ---------------- */
  function openSheet() {
    $("#sheet").hidden = false;
    document.body.classList.add("sheet-open");
    $("#ni-desc").value = "";
    $("#ni-espec").value = "";
    $("#ni-qtd").value = "1";
    setTimeout(() => $("#ni-desc").focus(), 120);
  }
  function closeSheet() {
    $("#sheet").hidden = true;
    document.body.classList.remove("sheet-open");
  }
  function submitSheet() {
    const desc = $("#ni-desc").value.trim();
    const espec = $("#ni-espec").value.trim();
    let qtd = parseFloat($("#ni-qtd").value);
    if (!desc) { $("#ni-desc").classList.add("is-error"); $("#ni-desc").focus(); return; }
    if (!espec) { $("#ni-espec").classList.add("is-error"); $("#ni-espec").focus(); return; }
    if (!isFinite(qtd) || qtd <= 0) qtd = 1;
    addManualItem({
      descricao: desc,
      especificacao: espec,
      categoria: $("#ni-cat").value,
      unidade: $("#ni-un").value,
      quantidade: qtd,
    });
    closeSheet();
  }

  /* ---------------- eventos ---------------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    const key = Number(el.dataset.key);

    if (act === "cat-add") {
      addCatalogItem(el.dataset.id);
      return;
    }
    if (act === "sel-remove") {
      state.items = state.items.filter((x) => x.key !== key);
      renderSelected();
      renderCatalog();
      return;
    }
    if (act === "qty-inc" || act === "qty-dec") {
      const it = state.items.find((x) => x.key === key);
      if (!it) return;
      const step = it.unidade === "UN" || it.unidade === "PC" || it.unidade === "PAR" ? 1 : 0.5;
      it.quantidade = Math.max(0.01, Math.round((Number(it.quantidade) + (act === "qty-inc" ? step : -step)) * 100) / 100);
      const input = document.querySelector('.sel-item[data-key="' + key + '"] input[data-act="qty-set"]');
      if (input) input.value = it.quantidade;
      return;
    }
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.matches('input[name="criticidade"]')) {
      $("#crit-notice").hidden = el.value !== "Parada de máquina";
    }
    if (el.matches('input[data-act="qty-set"]')) {
      const it = state.items.find((x) => x.key === Number(el.dataset.key));
      if (!it) return;
      let v = parseFloat(el.value);
      if (!isFinite(v) || v <= 0) v = 1;
      it.quantidade = v;
      el.value = v;
    }
  });

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.matches('input[data-act="obs"]')) {
      const it = state.items.find((x) => x.key === Number(el.dataset.key));
      if (it) it.observacao = el.value;
    }
    if (el.classList.contains("is-error")) el.classList.remove("is-error");
  });

  $("#busca").addEventListener("input", renderCatalog);
  $("#cat-categoria").addEventListener("change", renderCatalog);
  $("#btn-next").addEventListener("click", () => {
    if (state.step === 3) { submit(); return; }
    if (!validateStep(state.step)) return;
    setStep(state.step + 1);
  });
  $("#btn-back").addEventListener("click", () => {
    if (state.step > 1) setStep(state.step - 1);
  });
  $("#btn-new-item").addEventListener("click", openSheet);
  $("#sheet-close").addEventListener("click", closeSheet);
  $("#ni-cancel").addEventListener("click", closeSheet);
  $("#ni-add").addEventListener("click", submitSheet);
  $("#sheet-overlay").addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#sheet").hidden) closeSheet();
  });

  /* ---------------- init ---------------- */
  function init() {
    $("#prazo").min = todayISO();
    const prazo = new Date(Date.now() + 7 * 86400000);
    $("#prazo").value = prazo.toISOString().slice(0, 10);
    renderSelected();
    setStep(1, { keepScroll: true });
    loadCatalog();
  }

  init();
})();
