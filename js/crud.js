/* ==========================================================
   crud.js
   Generic CRUD renderer:
   - Table + Pagination + Search + Filter + Sort
   - Export CSV
   - Add/Edit form via Bootstrap modal
   - Delete confirm via modal
   - Details view route (#/entity/:id)
   ========================================================== */

window.Crud = (() => {
  const state = {
    activeEntity: null,
    configs: {},
    query: {
      search: "",
      filter: "",
      sortKey: "__default",
      sortDir: "asc",
      page: 1,
      pageSize: 8
    },
    deleteTargetId: null
  };

  const $viewCrud = $("#viewCrud");
  const $crudTitle = $("#crudTitle");
  const $crudSubtitle = $("#crudSubtitle");
  const $thead = $("#crudThead");
  const $tbody = $("#crudTbody");
  const $meta = $("#crudMeta");
  const $pagination = $("#crudPagination");

  const $search = $("#crudSearch");
  const $filter = $("#crudFilter");
  const $sort = $("#crudSort");
  const $btnAsc = $("#btnSortAsc");
  const $btnDesc = $("#btnSortDesc");
  const $btnAdd = $("#btnAddEntity");
  const $btnCsv = $("#btnExportCsv");

  const entityModal = new bootstrap.Modal(document.getElementById("entityModal"));
  const confirmModal = new bootstrap.Modal(document.getElementById("confirmDeleteModal"));

  function registerConfig(entity, config) {
    state.configs[entity] = config;
  }

  function getConfig(entity) {
    const cfg = state.configs[entity];
    if (!cfg) throw new Error(`Missing CRUD config for entity: ${entity}`);
    return cfg;
  }

  function setActive(entity) {
    state.activeEntity = entity;
  }

  function resetQuery() {
    state.query = {
      search: "",
      filter: "",
      sortKey: "__default",
      sortDir: "asc",
      page: 1,
      pageSize: 8
    };
  }

  function escapeHtml(s) {
    return String(s ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;");
  }

  function toCsv(rows, columns) {
    const header = columns.map(c => `"${String(c.label).replaceAll('"','""')}"`).join(",");
    const body = rows.map(r => columns.map(c => {
      const v = c.csvValue ? c.csvValue(r) : (r[c.key] ?? "");
      return `"${String(v).replaceAll('"','""')}"`;
    }).join(",")).join("\n");
    return header + "\n" + body;
  }

  function download(filename, content, mime="text/plain") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function applySearchFilterSort(items, cfg) {
    let out = items;

    // Search
    const q = state.query.search.trim().toLowerCase();
    if (q) {
      out = out.filter(row => {
        return cfg.searchKeys.some(k => String(row[k] ?? "").toLowerCase().includes(q));
      });
    }

    // Filter (single select)
    if (state.query.filter && cfg.filter) {
      const { key } = cfg.filter;
      out = out.filter(row => String(row[key] ?? "") === String(state.query.filter));
    }

    // Sort
    if (state.query.sortKey !== "__default") {
      const k = state.query.sortKey;
      const dir = state.query.sortDir === "asc" ? 1 : -1;
      out = _.sortBy(out, x => String(x[k] ?? "").toLowerCase());
      if (dir === -1) out = out.reverse();
    }

    return out;
  }

  function paginate(items) {
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / state.query.pageSize));
    const page = Math.min(Math.max(1, state.query.page), totalPages);
    const start = (page - 1) * state.query.pageSize;
    const end = start + state.query.pageSize;
    return {
      page,
      total,
      totalPages,
      slice: items.slice(start, end)
    };
  }

  function renderPagination(meta) {
    $pagination.empty();

    const mkItem = (label, page, disabled=false, active=false) => {
      const li = $(`<li class="page-item ${disabled ? "disabled" : ""} ${active ? "active" : ""}"></li>`);
      const a = $(`<a class="page-link" href="#"></a>`).text(label);
      a.on("click", (e) => {
        e.preventDefault();
        if (disabled) return;
        state.query.page = page;
        refresh();
      });
      li.append(a);
      return li;
    };

    $pagination.append(mkItem("«", 1, meta.page === 1));
    $pagination.append(mkItem("‹", meta.page - 1, meta.page === 1));

    // compact page range
    const start = Math.max(1, meta.page - 2);
    const end = Math.min(meta.totalPages, meta.page + 2);
    for (let p = start; p <= end; p++) {
      $pagination.append(mkItem(String(p), p, false, p === meta.page));
    }

    $pagination.append(mkItem("›", meta.page + 1, meta.page === meta.totalPages));
    $pagination.append(mkItem("»", meta.totalPages, meta.page === meta.totalPages));
  }

  function renderTable(items, cfg) {
    // Head
    const headCells = cfg.columns.map(c => `<th>${escapeHtml(c.label)}</th>`).join("");
    const actionsHead = `<th class="text-end" style="min-width: 190px;">Actions</th>`;
    $thead.html(`<tr>${headCells}${actionsHead}</tr>`);

    if (!items.length) {
      $tbody.html(`<tr><td colspan="${cfg.columns.length + 1}" class="text-secondary">Aucun résultat.</td></tr>`);
      return;
    }

    // Body
    const rowsHtml = items.map(row => {
      const cells = cfg.columns.map(c => {
        const v = c.render ? c.render(row) : escapeHtml(row[c.key]);
        return `<td>${v}</td>`;
      }).join("");

      const actions = `
        <td class="text-end">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-secondary" data-action="details" data-id="${escapeHtml(row.id)}" title="See details">
              <i class="bi bi-eye"></i>
            </button>
            <button class="btn btn-outline-primary" data-action="edit" data-id="${escapeHtml(row.id)}" title="Edit">
              <i class="bi bi-pencil"></i>
            </button>
            <button class="btn btn-outline-danger" data-action="delete" data-id="${escapeHtml(row.id)}" title="Delete">
              <i class="bi bi-trash"></i>
            </button>
          </div>
        </td>`;

      return `<tr>${cells}${actions}</tr>`;
    }).join("");

    $tbody.html(rowsHtml);

    // Actions handlers (delegation)
    $tbody.find("button[data-action]").off("click").on("click", async function () {
      const action = $(this).data("action");
      const id = $(this).data("id");
      if (action === "edit") return openEdit(id);
      if (action === "delete") return openDelete(id);
      if (action === "details") return window.AppRouter.goDetails(state.activeEntity, id);
    });
  }

  function fillFilterOptions(items, cfg) {
    $filter.empty().append(`<option value="">(Aucun)</option>`);
    if (!cfg.filter) return;

    const { key, label } = cfg.filter;
    // unique
    const vals = _.uniq(items.map(x => x[key]).filter(Boolean)).sort();
    vals.forEach(v => $filter.append(`<option value="${escapeHtml(v)}">${escapeHtml(label(v))}</option>`));
    $filter.val(state.query.filter || "");
  }

  function fillSortOptions(cfg) {
    $sort.empty()
      .append(`<option value="__default">Par défaut</option>`);
    cfg.sortKeys.forEach(k => $sort.append(`<option value="${escapeHtml(k.key)}">${escapeHtml(k.label)}</option>`));
    $sort.val(state.query.sortKey);
  }

  async function refresh() {
    const entity = state.activeEntity;
    const cfg = getConfig(entity);

    $crudTitle.text(cfg.title);
    $crudSubtitle.text(cfg.subtitle);

    const all = await Api.list(entity);

    // hydrate possible joins for rendering
    const hydrated = cfg.hydrate ? await cfg.hydrate(all) : all;

    fillFilterOptions(hydrated, cfg);
    fillSortOptions(cfg);

    const filtered = applySearchFilterSort(hydrated, cfg);
    const meta = paginate(filtered);

    $meta.text(`Affichage ${meta.slice.length} / ${meta.total} — page ${meta.page} / ${meta.totalPages}`);
    renderTable(meta.slice, cfg);
    renderPagination(meta);

    // keep in sync
    state.query.page = meta.page;
  }

  // ============ Add/Edit form ============
  function buildForm(cfg, values = {}) {
    const $form = $("#entityForm");
    $form.empty();

    cfg.formFields.forEach(f => {
      const id = `field_${f.key}`;
      const val = values[f.key] ?? f.defaultValue ?? "";
      const required = f.required ? "required" : "";
      const label = escapeHtml(f.label);

      let inputHtml = "";

      if (f.type === "select") {
        const opts = (f.options || []).map(o => {
          const ov = (typeof o === "object") ? o.value : o;
          const ol = (typeof o === "object") ? o.label : o;
          const selected = String(ov) === String(val) ? "selected" : "";
          return `<option value="${escapeHtml(ov)}" ${selected}>${escapeHtml(ol)}</option>`;
        }).join("");
        inputHtml = `
          <select class="form-select" id="${id}" name="${escapeHtml(f.key)}" ${required}>
            <option value="">—</option>
            ${opts}
          </select>`;
      } else if (f.type === "textarea") {
        inputHtml = `<textarea class="form-control" id="${id}" name="${escapeHtml(f.key)}" rows="3" ${required}>${escapeHtml(val)}</textarea>`;
      } else {
        const type = f.type || "text";
        inputHtml = `<input class="form-control" id="${id}" name="${escapeHtml(f.key)}" type="${escapeHtml(type)}" value="${escapeHtml(val)}" ${required} />`;
      }

      const col = f.col || "col-12 col-md-6";
      $form.append(`
        <div class="${col}">
          <label class="form-label">${label}</label>
          ${inputHtml}
          ${f.help ? `<div class="form-text">${escapeHtml(f.help)}</div>` : ""}
        </div>
      `);
    });
  }

  async function openAdd() {
    const entity = state.activeEntity;
    const cfg = getConfig(entity);

    $("#entityModalTitle").text(`Ajouter — ${cfg.title}`);
    buildForm(cfg, cfg.formDefaults ? await cfg.formDefaults() : {});
    $("#entityForm").data("mode", "add").data("id", "");
    entityModal.show();
  }

  async function openEdit(id) {
    const entity = state.activeEntity;
    const cfg = getConfig(entity);
    const item = await Api.get(entity, id);
    if (!item) return window.AppToast.warn("Introuvable.");

    $("#entityModalTitle").text(`Modifier — ${cfg.title}`);
    buildForm(cfg, item);
    $("#entityForm").data("mode", "edit").data("id", id);
    entityModal.show();
  }

  async function openDelete(id) {
    const entity = state.activeEntity;
    const cfg = getConfig(entity);
    const item = await Api.get(entity, id);
    if (!item) return window.AppToast.warn("Introuvable.");

    state.deleteTargetId = id;
    $("#confirmDeleteBody").html(`Voulez-vous supprimer <b>${escapeHtml(cfg.displayName(item))}</b> ?`);
    confirmModal.show();
  }

  async function handleSave(e) {
    e.preventDefault();

    const entity = state.activeEntity;
    const cfg = getConfig(entity);
    const $form = $("#entityForm");
    const mode = $form.data("mode");
    const id = $form.data("id");

    // Collect
    const data = {};
    cfg.formFields.forEach(f => {
      data[f.key] = $form.find(`[name="${f.key}"]`).val();
    });

    // normalize if needed
    if (cfg.beforeSave) cfg.beforeSave(data);

    try {
      if (mode === "add") {
        await Api.create(entity, data);
        window.AppToast.ok("Ajouté.");
      } else {
        await Api.update(entity, id, data);
        window.AppToast.ok("Mis à jour.");
      }
      entityModal.hide();
      await refresh();
      if (window.Dashboard && window.Dashboard.refreshKpis) window.Dashboard.refreshKpis();
    } catch (err) {
      window.AppToast.err(err.message || "Erreur.");
    }
  }

  async function handleConfirmDelete() {
    const entity = state.activeEntity;
    const id = state.deleteTargetId;
    if (!id) return;

    try {
      await Api.remove(entity, id);
      confirmModal.hide();
      window.AppToast.ok("Supprimé.");
      await refresh();
      if (window.Dashboard && window.Dashboard.refreshKpis) window.Dashboard.refreshKpis();
    } catch (err) {
      window.AppToast.err(err.message || "Erreur.");
    } finally {
      state.deleteTargetId = null;
    }
  }

  function bindUi() {
    $search.on("input", _.debounce(function () {
      state.query.search = $(this).val();
      state.query.page = 1;
      refresh();
    }, 150));

    $filter.on("change", function () {
      state.query.filter = $(this).val();
      state.query.page = 1;
      refresh();
    });

    $sort.on("change", function () {
      state.query.sortKey = $(this).val();
      state.query.page = 1;
      refresh();
    });

    $btnAsc.on("click", function () {
      state.query.sortDir = "asc";
      refresh();
    });
    $btnDesc.on("click", function () {
      state.query.sortDir = "desc";
      refresh();
    });

    $btnAdd.on("click", openAdd);

    $btnCsv.on("click", async function () {
      const entity = state.activeEntity;
      const cfg = getConfig(entity);

      const all = await Api.list(entity);
      const hydrated = cfg.hydrate ? await cfg.hydrate(all) : all;
      const filtered = applySearchFilterSort(hydrated, cfg);

      const csv = toCsv(filtered, cfg.csvColumns || cfg.columns.map(c => ({ label: c.label, key: c.key })));
      download(`${entity}.csv`, csv, "text/csv;charset=utf-8");
    });

    $("#entityForm").on("submit", handleSave);
    $("#btnConfirmDelete").on("click", handleConfirmDelete);
  }

  function show() {
    $("#viewDashboard, #viewDetails").addClass("d-none");
    $viewCrud.removeClass("d-none");
  }

  function hide() {
    $viewCrud.addClass("d-none");
  }

  return {
    registerConfig,
    setActive,
    resetQuery,
    refresh,
    bindUi,
    show,
    hide
  };
})();
