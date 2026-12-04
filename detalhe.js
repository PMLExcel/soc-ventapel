/* Ficha da SOC: resumo, itens, cotações, histórico e comentários. */
(function () {
  const App = window.App;
  const USER = App.user;
  let seq = 0;

  App.openSoc = async function (id, tab) {
    App.state.detailId = id;
    App.state.detailTab = tab || "resumo";
    shell();
    const token = ++seq;
    try {
      const rows = await App.q("soc_detalhe", { id: id });
      if (token !== seq) return;
      if (!rows.length) throw new Error("SOC não encontrada.");
      const soc = rows[0];
      App.state.detailSoc = soc;
      renderHead(soc);
      renderActions(soc);
      renderTab(soc);
    } catch (err) {
      console.error("[detalhe]", err);
      const body = document.getElementById("drawer-body");
      if (body) body.innerHTML = '<div class="empty"><b>Não foi possível abrir a SOC</b>' + App.escape(err.message) + "</div>";
    }
  };

  function shell() {
    const root = document.getElementById("drawer-root");
    root.innerHTML = '<div class="overlay" id="drawer-overlay"><aside class="drawer" role="dialog" aria-modal="true">' +
      '<div class="drawer-head"><div class="drawer-top"><div class="drawer-title" id="drawer-title"><span class="num">SOC</span><h3>Carregando…</h3></div>' +
      '<button class="drawer-close" id="drawer-close" aria-label="Fechar">×</button></div>' +
      '<div class="drawer-tabs" id="drawer-tabs"></div></div>' +
      '<div class="drawer-body" id="drawer-body"><div class="loading-line"><span class="spin"></span>Carregando SOC…</div></div>' +
      '<div class="drawer-actions" id="drawer-actions"></div></aside></div>';
    document.getElementById("drawer-close").onclick = close;
    document.getElementById("drawer-overlay").addEventListener("mousedown", function (e) {
      if (e.target.id === "drawer-overlay") close();
    });
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
  }

  function onKey(e) { if (e.key === "Escape") close(); }

  function close() {
    seq++;
    document.getElementById("drawer-root").innerHTML = "";
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onKey);
    App.state.detailId = null;
    App.state.detailSoc = null;
  }
  App.closeSoc = close;

  function renderHead(soc) {
    const el = document.getElementById("drawer-title");
    if (!el) return;
    const p = App.prazo(soc.prazo_desejado);
    el.innerHTML = '<span class="num">' + App.escape(soc.numero) + "</span>" +
      '<h3>' + App.escape(soc.equipamento || "Sem equipamento") + (soc.tag ? " · " + App.escape(soc.tag) : "") + "</h3>" +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">' + App.badge(soc.status) + App.crit(soc.criticidade) +
      '<span class="cell-sub">Aberta ' + App.fmtDate(soc.aberta_em) + " · Prazo <span class=\"prazo " + p.cls + '">' + App.escape(p.text) + "</span></span></div>";

    const tabs = [
      ["resumo", "Resumo"], ["itens", "Itens (" + soc.itens_count + ")"], ["cotacoes", "Cotações"],
      ["historico", "Histórico"], ["comentarios", "Comentários"],
    ];
    const tabsEl = document.getElementById("drawer-tabs");
    tabsEl.innerHTML = tabs.map(function (t) {
      return '<button data-tab="' + t[0] + '" class="' + (App.state.detailTab === t[0] ? "is-active" : "") + '">' + t[1] + "</button>";
    }).join("");
    tabsEl.querySelectorAll("button").forEach(function (b) {
      b.onclick = function () {
        App.state.detailTab = b.getAttribute("data-tab");
        tabsEl.querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
        renderTab(App.state.detailSoc);
      };
    });
  }

  function renderActions(soc) {
    const el = document.getElementById("drawer-actions");
    if (!el) return;
    const acts = App.actionsFor(soc.status);
    let html = "";
    if (soc.status === "recebido") html += '<span class="tag on" style="margin-right:auto">SOC concluída</span>';
    html += acts.map(function (a) {
      return '<button class="btn ' + a.cls + '" data-act="' + a.key + '">' + App.escape(a.label) + "</button>";
    }).join("");
    if (App.canCancel(soc.status)) html += '<button class="btn btn-ghost" data-act="cancelar">Cancelar SOC</button>';
    el.innerHTML = html;
    el.querySelectorAll("[data-act]").forEach(function (b) {
      b.onclick = function () { App.runAction(soc, b.getAttribute("data-act")); };
    });
  }

  function renderTab(soc) {
    const body = document.getElementById("drawer-body");
    if (!body) return;
    const tab = App.state.detailTab;
    body.innerHTML = '<div class="loading-line"><span class="spin"></span>Carregando…</div>';
    if (tab === "resumo") return loadResumo(body, soc);
    if (tab === "itens") return loadItens(body, soc);
    if (tab === "cotacoes") return loadCotacoes(body, soc);
    if (tab === "historico") return loadHistorico(body, soc);
    if (tab === "comentarios") return loadComentarios(body, soc);
  }

  function defs(items) {
    return '<div class="def-grid">' + items.map(function (i) {
      return '<div class="def"><dt>' + App.escape(i[0]) + '</dt><dd class="' + (i[2] ? "strong" : "") + '">' + (i[1] || "—") + "</dd></div>";
    }).join("") + "</div>";
  }

  function banners(soc, quotes) {
    let html = "";
    if (soc.status === "rejeitada") {
      html += '<div class="alert-banner danger"><span><b>SOC rejeitada.</b> Motivo: ' + App.escape(soc.motivo_rejeicao || "não informado") + "</span></div>";
    }
    if (App.isAlert(soc)) {
      html += '<div class="alert-banner danger"><span><b>Crítica parada há ' + Math.floor(Number(soc.dias_status)) + " dias.</b> Acione o comprador e registre o motivo da espera no comentário.</span></div>";
    }
    if (soc.status === "cancelada" && soc.motivo_encerramento) {
      html += '<div class="alert-banner info"><span><b>Cancelada.</b> ' + App.escape(soc.motivo_encerramento) + "</span></div>";
    }
    if (soc.status === "devolvida" && soc.motivo_encerramento) {
      html += '<div class="alert-banner warn"><span><b>Devolvida ao fornecedor.</b> ' + App.escape(soc.motivo_encerramento) + "</span></div>";
    }
    if (soc.divergencia) {
      html += '<div class="alert-banner warn"><span><b>Recebimento com divergência.</b> ' + App.escape(soc.divergencia_obs || "Sem justificativa registrada.") + "</span></div>";
    }
    if (soc.status === "em_cotacao" && quotes && quotes.length < 3 && !soc.cotacao_unica_justificativa) {
      html += '<div class="alert-banner warn"><span><b>' + quotes.length + " fornecedor(es) na cotação.</b> Mínimo de 3 ou justificativa para cotação única.</span></div>";
    }
    return html;
  }

  async function loadResumo(body, soc) {
    try {
      const hist = await App.q("soc_historico_list", { soc_id: soc.id });
      const quotes = await App.q("soc_cotacoes_list", { soc_id: soc.id });
      const itensSoc = await App.q("soc_itens_list", { soc_id: soc.id });
      const textoWa = resumoTexto(soc, itensSoc);
      const p = App.prazo(soc.prazo_desejado);
      let html = banners(soc, quotes);

      const camposSolic = [
        ["Solicitante", App.escape(soc.solicitante_nome), true],
        ["Matrícula", App.escape(soc.solicitante_matricula)],
        ["Setor", App.escape(soc.setor)],
        ["Turno", App.escape(soc.turno)],
        ["Equipamento", App.escape(soc.equipamento), true],
        ["TAG", App.escape(soc.tag)],
        ["Tipo de demanda", App.escape(soc.tipo_demanda)],
        ["Criticidade", App.crit(soc.criticidade)],
        ["Aberta em", App.fmtDateTime(soc.aberta_em)],
        ["Prazo desejado", '<span class="prazo ' + p.cls + '">' + App.escape(p.text) + "</span>"],
        ["Valor aprovado", (soc.valor_aprovado !== null && soc.valor_aprovado !== undefined && soc.valor_aprovado !== "")
          ? '<b>' + App.money(soc.valor_aprovado) + '</b> <button class="btn btn-xs" type="button" id="btn-edit-valor">Editar</button>'
          : '<button class="btn btn-xs" type="button" id="btn-edit-valor">Definir valor</button>'],
        ["Tempo no status", App.elapsed(soc.dias_status)],
        ["Responsável atual", App.escape((App.STATUS[soc.status] || {}).owner || "—")],
      ].filter(function (c) {
        if (c[0] === "Matrícula" && !soc.solicitante_matricula) return false;
        if (c[0] === "TAG" && !soc.tag) return false;
        if (c[0] === "Turno" && !soc.turno) return false;
        return true;
      });
      html += '<div class="panel"><div class="panel-title">Solicitação</div>' + defs(camposSolic) + "</div>";

      html += '<div class="panel"><div class="panel-title">Detalhes</div><div class="prose">' + App.escape(soc.justificativa || "—") + "</div>" +
        (soc.anexo_desc || soc.anexo_url ? '<div class="help" style="margin-top:8px">Anexo: ' + (soc.anexo_url ? '<a href="' + App.escape(soc.anexo_url) + '" target="_blank" rel="noopener">' + App.escape(soc.anexo_desc || "abrir link") + "</a>" : App.escape(soc.anexo_desc)) + "</div>" : "") +
        "</div>";

      if (soc.oc_numero || soc.oc_fornecedor) {
        html += '<div class="panel"><div class="panel-title">Compra</div>' + defs([
          ["OC", App.escape(soc.oc_numero), true],
          ["Fornecedor", App.escape(soc.oc_fornecedor)],
          ["Valor aprovado", App.money(soc.valor_aprovado), true],
          ["Valor total", App.money(soc.oc_valor_total), true],
          ["Emissão", App.fmtDate(soc.oc_emitida_em)],
          ["Aprovador", App.escape(soc.oc_aprovador)],
          ["Aprovação da OC", App.fmtDate(soc.oc_aprovada_em)],
          ["Confirmado pelo fornecedor", App.fmtDate(soc.fornecedor_confirmou_em)],
          ["Transportadora", App.escape(soc.transportadora)],
          ["Despacho", App.fmtDate(soc.despacho_em)],
          ["Previsão de entrega", App.fmtDate(soc.previsao_entrega)],
        ]) + "</div>";
      }

      if (soc.recebido_em) {
        html += '<div class="panel"><div class="panel-title">Recebimento</div>' + defs([
          ["Recebido em", App.fmtDate(soc.recebido_em), true],
          ["Recebido por", App.escape(soc.recebido_por)],
          ["Nota fiscal", App.escape(soc.nota_fiscal)],
          ["Divergência", soc.divergencia ? "Sim" : "Não"],
        ]) + "</div>";
      }

      html += '<div class="panel"><div class="panel-title"><span>Linha do tempo</span><span class="hd-actions">' +
        '<a class="btn btn-xs" id="btn-wa-soc" target="_blank" rel="noopener">Enviar no grupo</a>' +
        '<button class="btn btn-xs" id="btn-copy-soc">Copiar resumo</button></span></div>' + timeline(soc, hist) + "</div>";
      body.innerHTML = html;
      document.getElementById("btn-copy-soc").onclick = function () { copyTexto(textoWa); };
      const waEl = document.getElementById("btn-wa-soc");
      if (waEl) {
        waEl.href = "https://chat.whatsapp.com/CWktjNWkub9BTc0v7q3zjm";
        waEl.onclick = function () { copiaSync(textoWa); };
      }

      const editValor = document.getElementById("btn-edit-valor");
      if (editValor) editValor.onclick = function () { App.editValorAprovado(soc); };
    } catch (err) {
      console.error("[resumo]", err);
      body.innerHTML = '<div class="empty"><b>Falha ao carregar</b>' + App.escape(err.message) + "</div>";
    }
  }

  function timeline(soc, hist) {
    const byStatus = {};
    hist.forEach(function (h) { if (!byStatus[h.status_novo]) byStatus[h.status_novo] = h; });
    let html = '<div class="timeline">';
    App.STAGES.forEach(function (st) {
      const h = byStatus[st];
      const isCurrent = soc.status === st;
      const done = !!h && !isCurrent;
      const cls = done ? "done" : isCurrent ? "current" : "pending";
      html += '<div class="tl-item ' + cls + '"><span class="tl-dot"></span>' +
        '<div class="tl-name">' + App.escape(App.STATUS[st].label) + (isCurrent ? " · agora" : "") + "</div>" +
        '<div class="tl-meta">' + (h ? App.fmtDateTime(h.criado_em) + " · " + App.escape(h.usuario) : "Aguardando") + "</div>" +
        (h && h.comentario ? '<div class="tl-meta" style="color:var(--muted-2)">' + App.escape(h.comentario) + "</div>" : "") +
        "</div>";
    });
    html += "</div>";
    if (soc.status === "rejeitada") {
      html += '<div class="alert-line danger" style="margin-top:10px">Rejeitada em ' + App.fmtDateTime(soc.status_desde) + ".</div>";
    }
    return html;
  }

  async function loadItens(body, soc) {
    try {
      const items = await App.q("soc_itens_list", { soc_id: soc.id });
      if (!items.length) { body.innerHTML = '<div class="empty">Nenhum item registrado.</div>'; return; }
      body.innerHTML = '<div class="panel"><div class="panel-title">Itens solicitados</div>' + items.map(function (i) {
        return '<div class="item-line"><span class="item-qty">' + Number(i.quantidade) + " " + App.escape(i.unidade) + "</span>" +
          '<div class="item-main"><div class="item-name">' + App.escape(i.descricao) + (i.novo_item ? ' <span class="tag example">novo</span>' : "") + "</div>" +
          '<div class="item-spec">' + App.escape(i.especificacao || "Sem especificação.") + "</div>" +
          (i.observacao ? '<div class="item-note">' + App.escape(i.observacao) + "</div>" : "") +
          (i.foto_url ? '<div class="item-photo"><a href="' + App.escape(i.foto_url) + '" target="_blank" rel="noopener">Ver foto da peça</a></div>' : "") +
          "</div></div>";
      }).join("") + "</div>";
    } catch (err) {
      body.innerHTML = '<div class="empty"><b>Falha ao carregar itens</b>' + App.escape(err.message) + "</div>";
    }
  }

  async function loadCotacoes(body, soc) {
    try {
      const quotes = await App.q("soc_cotacoes_list", { soc_id: soc.id });
      const editable = soc.status === "em_cotacao";
      const min = quotes.length ? Math.min.apply(null, quotes.map((q) => Number(q.preco_unitario || 0))) : null;
      const selected = quotes.find((q) => q.selecionada);

      let html = "";
      const aprovado = (soc.valor_aprovado !== null && soc.valor_aprovado !== undefined && soc.valor_aprovado !== "")
        ? Number(soc.valor_aprovado) : null;
      if (aprovado !== null) {
        html += '<div class="alert-banner info"><span><b>Valor aprovado: ' + App.money(aprovado) + '.</b> Este é o teto para fechar a compra. Acima disso, revise a aprovação na aba Resumo.</span></div>';
      } else if (editable) {
        html += '<div class="alert-banner warn"><span><b>Sem valor aprovado definido.</b> Defina o teto na aba Resumo antes de fechar a cotação.</span></div>';
      }
      if (quotes.length < 3) {
        html += '<div class="alert-banner ' + (editable ? "warn" : "info") + '"><span><b>' + quotes.length + " fornecedor(es) consultado(s).</b> O fluxo exige 3 ou justificativa para cotação única.</span></div>";
      } else {
        html += '<div class="alert-banner info"><span><b>' + quotes.length + " fornecedores consultados.</b> " + (selected ? "Vencedor: " + App.escape(selected.fornecedor) + "." : "Selecione a proposta vencedora.") + "</span></div>";
      }

      if (quotes.length) {
        html += '<div class="quote-strip" style="margin-bottom:12px">' + quotes.map(function (q) {
          const isSel = !!q.selecionada;
          const low = quotes.length > 1 && Number(q.preco_unitario) === min;
          return '<div class="quote ' + (isSel ? "selected" : "") + ' ' + (low ? "best-price" : "") + '">' +
            (editable ? '<button class="quote-del" data-del="' + q.id + '" title="Remover">×</button>' : "") +
            '<div class="quote-head"><span class="quote-name">' + App.escape(q.fornecedor) + "</span>" +
            (isSel ? '<span class="q-flag win">Vencedora</span>' : low ? '<span class="q-flag low">Menor preço</span>' : "") + "</div>" +
            '<div class="q-price">' + App.money(q.preco_unitario) + ' <small>un.</small></div>' +
            '<div class="q-row"><span>Frete</span><span>' + App.money(q.frete) + "</span></div>" +
            '<div class="q-row"><span>Prazo</span><span>' + (q.prazo_entrega_dias !== null ? q.prazo_entrega_dias + " dias" : "—") + "</span></div>" +
            '<div class="q-row"><span>Pagamento</span><span>' + App.escape(q.condicao_pagamento || "—") + "</span></div>" +
            '<div class="q-row"><span>Unit. + frete</span><span>' + App.money(Number(q.preco_unitario || 0) + Number(q.frete || 0)) + "</span></div>" +
            (q.observacao ? '<div class="q-row"><span>Obs.</span><span>' + App.escape(q.observacao) + "</span></div>" : "") +
            (editable && !isSel ? '<button class="btn btn-sm" data-sel="' + q.id + '">Selecionar</button>' : "") +
            "</div>";
        }).join("") + "</div>";
      } else {
        html += '<div class="empty" style="padding:22px"><b>Nenhuma cotação registrada</b>Cadastre os fornecedores consultados com preço, prazo e frete.</div>';
      }

      if (editable) {
        html += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn btn-sm btn-primary" id="btn-add-quote">Adicionar fornecedor</button></div>';
        html += '<div class="panel"><div class="panel-title">Justificativa para cotação única</div>' +
          '<textarea class="textarea" id="just-unica" placeholder="Use somente se não for possível consultar 3 fornecedores.">' + App.escape(soc.cotacao_unica_justificativa || "") + "</textarea>" +
          '<div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn btn-sm" id="btn-save-just">Salvar justificativa</button></div></div>';
      } else if (soc.cotacao_unica_justificativa) {
        html += '<div class="panel"><div class="panel-title">Cotação única</div><div class="prose">' + App.escape(soc.cotacao_unica_justificativa) + "</div></div>";
      }

      body.innerHTML = html;

      body.querySelectorAll("[data-sel]").forEach(function (b) {
        b.onclick = async function () {
          try {
            await App.q("selecionar_cotacao", { soc_id: soc.id, cotacao_id: Number(b.getAttribute("data-sel")) });
            App.toast("Proposta vencedora definida.");
            loadCotacoes(body, soc);
          } catch (e) { App.toast("Erro: " + e.message, "err"); }
        };
      });
      body.querySelectorAll("[data-del]").forEach(function (b) {
        b.onclick = async function () {
          const ok = await App.agentdbConfirm("Remover esta cotação?");
          if (!ok) return;
          try {
            await App.q("del_cotacao", { id: Number(b.getAttribute("data-del")), soc_id: soc.id });
            App.toast("Cotação removida.");
            loadCotacoes(body, soc);
          } catch (e) { App.toast("Erro: " + e.message, "err"); }
        };
      });
      const add = document.getElementById("btn-add-quote");
      if (add) add.onclick = function () { addQuote(soc, body); };
      const saveJust = document.getElementById("btn-save-just");
      if (saveJust) saveJust.onclick = async function () {
        const val = document.getElementById("just-unica").value.trim();
        if (!val) { App.toast("Escreva a justificativa.", "err"); return; }
        try {
          await App.q("set_cotacao_unica", { id: soc.id, justificativa: val });
          App.toast("Justificativa salva.");
          loadCotacoes(body, soc);
        } catch (e) { App.toast("Erro: " + e.message, "err"); }
      };
    } catch (err) {
      console.error("[cotacoes]", err);
      body.innerHTML = '<div class="empty"><b>Falha ao carregar cotações</b>' + App.escape(err.message) + "</div>";
    }
  }

  function addQuote(soc, body) {
    App.modal({
      title: "Adicionar cotação", subtitle: soc.numero + " · fornecedor consultado",
      body: '<div class="form-grid">' +
        App.field("Fornecedor", "fornecedor", "", { required: true, span: true }) +
        App.field("Preço unitário (R$)", "preco", "", { type: "number", step: "0.01", min: 0, required: true }) +
        App.field("Frete (R$)", "frete", "0", { type: "number", step: "0.01", min: 0 }) +
        App.field("Prazo de entrega (dias)", "prazo", "", { type: "number", min: 0, required: true }) +
        App.field("Condição de pagamento", "condicao", "", { placeholder: "28 dias, boleto, à vista" }) +
        App.field("Observação", "observacao", "", { type: "textarea", span: true }) +
        "</div>",
      submitLabel: "Adicionar cotação",
      onSubmit: async function (form) {
        await App.q("add_cotacao", {
          soc_id: soc.id, fornecedor: App.val(form, "fornecedor"),
          preco: Number(App.val(form, "preco")), prazo: Number(App.val(form, "prazo")),
          condicao: App.val(form, "condicao"), frete: Number(App.val(form, "frete") || 0),
          observacao: App.val(form, "observacao"),
        });
        App.toast("Cotação adicionada.");
        loadCotacoes(body, soc);
      },
    });
  }

  async function loadHistorico(body, soc) {
    try {
      const hist = await App.q("soc_historico_list", { soc_id: soc.id });
      const list = hist.slice().reverse();
      body.innerHTML = '<div class="panel"><div class="panel-title">Histórico auditável · ' + hist.length + " registro(s)</div>" +
        (list.length ? list.map(function (h) {
          return '<div class="hist-item"><div><div class="hist-when">' + App.fmtDateTime(h.criado_em) + '</div><div class="hist-who">' + App.escape(h.usuario) + "</div></div>" +
            '<div><div class="hist-flow">' + (h.status_anterior ? App.badge(h.status_anterior) : '<span class="tag">Abertura</span>') + "<span>→</span>" + App.badge(h.status_novo) + "</div>" +
            '<div class="hist-comment">' + App.escape(h.comentario) + "</div></div></div>";
        }).join("") : '<div class="empty">Sem histórico.</div>') + "</div>";
    } catch (err) {
      body.innerHTML = '<div class="empty"><b>Falha ao carregar histórico</b>' + App.escape(err.message) + "</div>";
    }
  }

  async function loadComentarios(body, soc) {
    try {
      const rows = await App.q("soc_comentarios_list", { soc_id: soc.id });
      body.innerHTML = '<div class="panel"><div class="panel-title">Canal da SOC</div>' +
        (rows.length ? rows.map(function (c) {
          return '<div class="comment"><div class="comment-head"><b>' + App.escape(c.autor) + "</b><span>" + App.fmtDateTime(c.criado_em) + "</span></div>" +
            '<div class="comment-text">' + App.escape(c.texto) + "</div></div>";
        }).join("") : '<div class="empty" style="padding:18px">Nenhum comentário ainda.</div>') +
        '<div class="comment-form"><textarea class="textarea" id="novo-comentario" placeholder="Escreva para o comprador ou para o solicitante. Fica registrado na SOC."></textarea>' +
        '<div style="display:flex;justify-content:flex-end"><button class="btn btn-primary btn-sm" id="btn-comentar">Publicar comentário</button></div></div></div>';
      const btn = document.getElementById("btn-comentar");
      btn.onclick = async function () {
        const ta = document.getElementById("novo-comentario");
        const txt = ta.value.trim();
        if (!txt) { App.toast("Escreva um comentário.", "err"); return; }
        btn.disabled = true;
        try {
          await App.q("add_comentario", { soc_id: soc.id, autor: USER, texto: txt });
          App.toast("Comentário publicado.");
          loadComentarios(body, soc);
        } catch (e) {
          App.toast("Erro: " + e.message, "err");
          btn.disabled = false;
        }
      };
    } catch (err) {
      body.innerHTML = '<div class="empty"><b>Falha ao carregar comentários</b>' + App.escape(err.message) + "</div>";
    }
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
      if (ok) App.toast("Resumo copiado. Cole no grupo.");
      return ok;
    } catch (e) { return false; }
  }

  function resumoTexto(soc, items) {
    items = items || [];
    const linhas = [
      "*" + soc.numero + "*",
      "Solicitante: " + soc.solicitante_nome,
      soc.setor ? "Setor: " + soc.setor : "",
      "Equipamento: " + (soc.equipamento || "—"),
      "Tipo: " + soc.tipo_demanda + " · Criticidade: " + soc.criticidade,
      "Prazo desejado: " + App.fmtDate(soc.prazo_desejado),
      "Status: " + (App.STATUS[soc.status] || {}).label,
      "",
      "*Itens*",
    ].filter(function (l) { return l !== ""; });
    items.forEach(function (i, idx) {
      linhas.push((idx + 1) + ". " + Number(i.quantidade) + " " + i.unidade + " - " + i.descricao);
      if (i.especificacao) linhas.push("   " + i.especificacao);
    });
    if (soc.justificativa) { linhas.push(""); linhas.push("*Detalhes:* " + soc.justificativa); }
    return linhas.join("\n");
  }

  async function copyTexto(text) {
    const ok = await copyText(text);
    if (ok) { App.toast("Resumo copiado. Cole no grupo de compras."); return; }
    App.modal({
      title: "Resumo da SOC", subtitle: "Selecione e copie o texto",
      body: '<textarea class="textarea" style="min-height:240px;font-size:12px" readonly>' + App.escape(text) + "</textarea>",
      submitLabel: "Copiar", cancelLabel: "Fechar",
      onSubmit: async function (form) {
        const ta = form.querySelector("textarea");
        ta.select();
        try { await navigator.clipboard.writeText(text); App.toast("Resumo copiado."); }
        catch (e) { document.execCommand("copy"); App.toast("Texto selecionado."); }
      },
    });
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch (e2) { return false; }
    }
  }
})();
