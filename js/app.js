/* ==========================================================
   app.js
   - App bootstrap
   - Router (hash)
   - Register CRUD configs for each entity
   ========================================================== */

window.AppToast = (() => {
  function push(type, msg) {
    const id = "a" + Date.now();
    const klass = type === "ok" ? "success" : type === "warn" ? "warning" : "danger";
    const html = `
      <div class="alert alert-${klass} alert-dismissible fade show shadow-sm" role="alert" id="${id}">
        <div>${_.escape(msg)}</div>
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Fermer"></button>
      </div>`;
    $("#appAlertHost").html(html);
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) bootstrap.Alert.getOrCreateInstance(el).close();
    }, 3500);
  }
  return {
    ok: (m) => push("ok", m),
    warn: (m) => push("warn", m),
    err: (m) => push("err", m)
  };
})();

window.AppRouter = (() => {
  function parseHash() {
    const raw = window.location.hash || "#/dashboard";
    const h = raw.replace(/^#/, "");
    const parts = h.split("/").filter(Boolean);
    // patterns:
    // /dashboard
    // /livres
    // /livres/:id
    return { raw, parts };
  }

  function go(hash) {
    window.location.hash = hash;
  }

  function goDetails(entity, id) {
    go(`#/${entity}/${encodeURIComponent(id)}`);
  }

  async function render() {
    const { parts } = parseHash();

    // default
    if (!parts.length) return go("#/dashboard");

    const [route, maybeId] = parts;

    // Active nav
    $("#mainNav a.nav-link").removeClass("active");
    $(`#mainNav a[href="#/${route}"]`).addClass("active");

    // Views
    $("#viewDashboard, #viewCrud, #viewDetails").addClass("d-none");

    if (route === "dashboard") {
      $("#viewDashboard").removeClass("d-none");
      await Dashboard.refreshAll();
      return;
    }

    const entities = ["livres","auteurs","adherents","emprunts","categories"];
    if (!entities.includes(route)) {
      AppToast.warn("Route inconnue.");
      return go("#/dashboard");
    }

    if (maybeId) {
      // Details
      $("#viewDetails").removeClass("d-none");
      await renderDetails(route, maybeId);
      return;
    }

    // CRUD list
    Crud.show();
    Crud.setActive(route);
    Crud.resetQuery();
    await Crud.refresh();
  }

  async function renderDetails(entity, id) {
    const cfg = CrudConfig.get(entity);
    const item = await Api.get(entity, id);
    if (!item) {
      AppToast.warn("Introuvable.");
      return go(`#/${entity}`);
    }

    // hydrate for richer display
    const hydrated = cfg.hydrateOne ? await cfg.hydrateOne(item) : item;

    $("#detailsTitle").text(`${cfg.title} — Détails`);
    $("#detailsSubtitle").text(cfg.displayName(hydrated));

    $("#detailsBody").html(cfg.detailsTemplate(hydrated));

    $("#btnBackToList").off("click").on("click", () => go(`#/${entity}`));
    $("#btnPrintPdf").off("click").on("click", () => window.print());
  }

  function bind() {
    $(window).on("hashchange", render);
  }

  return { bind, render, go, goDetails };
})();

/* -------------------- CRUD Configs -------------------- */

window.CrudConfig = (() => {
  const configs = {};

  function get(entity) { return configs[entity]; }

  function register(entity, cfg) {
    configs[entity] = cfg;
    Crud.registerConfig(entity, cfg);
  }

  function badge(text, kind="secondary") {
    return `<span class="badge text-bg-${kind}">${_.escape(text ?? "")}</span>`;
  }

  function dateBadge(dateStr) {
    if (!dateStr) return badge("—", "secondary");
    return badge(dateStr, "light");
  }

  function linkify(text) {
    return `<span class="text-truncate d-inline-block" style="max-width: 240px;" title="${_.escape(text)}">${_.escape(text)}</span>`;
  }

  async function buildLookupOptions() {
    const [auteurs, categories, adherents, livres] = await Promise.all([
      Api.list("auteurs"),
      Api.list("categories"),
      Api.list("adherents"),
      Api.list("livres")
    ]);
    return {
      auteurs,
      categories,
      adherents,
      livres,
      aById: _.keyBy(auteurs, "id"),
      cById: _.keyBy(categories, "id"),
      mById: _.keyBy(adherents, "id"),
      bById: _.keyBy(livres, "id"),
    };
  }

  // ============ Livres ============
  register("livres", {
    title: "Livres",
    subtitle: "Gérer les livres: ajout, édition, suppression, recherche, filtre, tri, export CSV.",
    searchKeys: ["titre","isbn","resume"],
    sortKeys: [
      { key: "titre", label: "Titre" },
      { key: "anneePublication", label: "Année" },
      { key: "isbn", label: "ISBN" }
    ],
    filter: {
      key: "categorieNom",
      label: (v) => v
    },
    columns: [
      { label: "Titre", key: "titre", render: (r) => `<div class="fw-semibold">${linkify(r.titre)}</div><div class="text-secondary small">${_.escape(r.isbn || "")}</div>` },
      { label: "Auteur", key: "auteurNom", render: (r) => _.escape(r.auteurNom || "—") },
      { label: "Catégorie", key: "categorieNom", render: (r) => badge(r.categorieNom || "—", "info") },
      { label: "Année", key: "anneePublication", render: (r) => badge(r.anneePublication || "—", "light") },
      { label: "Stock", key: "stock", render: (r) => badge(r.stock ?? "0", (Number(r.stock) > 0 ? "success" : "danger")) },
    ],
    csvColumns: [
      { label: "id", key: "id" },
      { label: "titre", key: "titre" },
      { label: "isbn", key: "isbn" },
      { label: "auteur", key: "auteurNom", csvValue: (r) => r.auteurNom },
      { label: "categorie", key: "categorieNom", csvValue: (r) => r.categorieNom },
      { label: "annee", key: "anneePublication" },
      { label: "stock", key: "stock" }
    ],
    displayName: (r) => r.titre,
    hydrate: async (rows) => {
      const lu = await buildLookupOptions();
      return rows.map(b => ({
        ...b,
        auteurNom: lu.aById[b.auteurId]?.nomComplet || "—",
        categorieNom: lu.cById[b.categorieId]?.nom || "Sans catégorie"
      }));
    },
    hydrateOne: async (b) => {
      const lu = await buildLookupOptions();
      return {
        ...b,
        auteur: lu.aById[b.auteurId] || null,
        categorie: lu.cById[b.categorieId] || null
      };
    },
    detailsTemplate: (b) => `
      <div class="row g-3">
        <div class="col-12 col-lg-8">
          <h2 class="h4 mb-1">${_.escape(b.titre)}</h2>
          <div class="text-secondary mb-3">ISBN: <span class="fw-semibold">${_.escape(b.isbn || "—")}</span></div>
          <p class="mb-3">${_.escape(b.resume || "Pas de résumé.")}</p>

          <div class="row g-2">
            <div class="col-6 col-md-4"><div class="small text-secondary">Année</div><div class="fw-semibold">${_.escape(b.anneePublication || "—")}</div></div>
            <div class="col-6 col-md-4"><div class="small text-secondary">Stock</div><div class="fw-semibold">${_.escape(b.stock ?? "0")}</div></div>
            <div class="col-12 col-md-4"><div class="small text-secondary">Catégorie</div><div class="fw-semibold">${_.escape(b.categorie?.nom || "—")}</div></div>
          </div>
        </div>

        <div class="col-12 col-lg-4">
          <div class="p-3 border rounded-4 bg-light-subtle">
            <div class="fw-semibold mb-2">Auteur</div>
            ${b.auteur ? `
              <div class="fw-semibold">${_.escape(b.auteur.nomComplet)}</div>
              <div class="text-secondary small">${_.escape(b.auteur.nationalite || "")}</div>
              <div class="mt-2 small">${_.escape(b.auteur.bio || "")}</div>
            ` : `<div class="text-secondary">—</div>`}
          </div>
        </div>
      </div>
    `,
    formFields: [
      { key: "titre", label: "Titre", required: true },
      { key: "isbn", label: "ISBN", required: true, help: "Ex: 978-2-1234-5678-9" },
      { key: "auteurId", label: "Auteur", type: "select", required: true, options: [] },
      { key: "categorieId", label: "Catégorie", type: "select", required: true, options: [] },
      { key: "anneePublication", label: "Année publication", type: "number", required: true },
      { key: "stock", label: "Stock", type: "number", required: true, defaultValue: 1 },
      { key: "resume", label: "Résumé", type: "textarea", col: "col-12", help: "Petit résumé du livre." }
    ],
    formDefaults: async () => {
      // to keep list fields filled even on add
      return {};
    },
    beforeSave: (data) => {
      // numeric normalization
      data.anneePublication = Number(data.anneePublication || 0);
      data.stock = Number(data.stock || 0);
    }
  });

  // ============ Auteurs ============
  register("auteurs", {
    title: "Auteurs",
    subtitle: "Gérer les auteurs.",
    searchKeys: ["nomComplet","nationalite","bio"],
    sortKeys: [
      { key: "nomComplet", label: "Nom" },
      { key: "nationalite", label: "Nationalité" }
    ],
    filter: {
      key: "nationalite",
      label: (v) => v
    },
    columns: [
      { label: "Nom complet", key: "nomComplet", render: (r) => `<div class="fw-semibold">${_.escape(r.nomComplet)}</div>` },
      { label: "Nationalité", key: "nationalite", render: (r) => badge(r.nationalite || "—","secondary") },
      { label: "Naissance", key: "dateNaissance", render: (r) => dateBadge(r.dateNaissance) },
      { label: "Bio", key: "bio", render: (r) => `<span class="text-secondary">${linkify(r.bio || "")}</span>` },
    ],
    displayName: (r) => r.nomComplet,
    detailsTemplate: (a) => `
      <div class="row g-3">
        <div class="col-12 col-lg-7">
          <h2 class="h4">${_.escape(a.nomComplet)}</h2>
          <div class="text-secondary mb-3">
            ${badge(a.nationalite || "—","secondary")}
            <span class="ms-2">Naissance: ${_.escape(a.dateNaissance || "—")}</span>
          </div>
          <p>${_.escape(a.bio || "—")}</p>
        </div>
        <div class="col-12 col-lg-5">
          <div class="p-3 border rounded-4 bg-light-subtle">
            <div class="fw-semibold mb-2">Infos</div>
            <div class="small text-secondary">ID</div>
            <div class="fw-semibold mb-2">${_.escape(a.id)}</div>
            <div class="small text-secondary">Créé le</div>
            <div class="fw-semibold">${_.escape(a.createdAt || "—")}</div>
          </div>
        </div>
      </div>
    `,
    formFields: [
      { key: "nomComplet", label: "Nom complet", required: true },
      { key: "nationalite", label: "Nationalité", required: true },
      { key: "dateNaissance", label: "Date de naissance", type: "date" },
      { key: "bio", label: "Bio", type: "textarea", col: "col-12" }
    ],
    beforeSave: (_) => {}
  });

  // ============ Adhérents ============
  register("adherents", {
    title: "Adhérents",
    subtitle: "Gérer les adhérents (membres).",
    searchKeys: ["nom","prenom","email","telephone","ville"],
    sortKeys: [
      { key: "nom", label: "Nom" },
      { key: "ville", label: "Ville" }
    ],
    filter: {
      key: "ville",
      label: (v) => v
    },
    columns: [
      { label: "Nom", key: "nom", render: (r) => `<div class="fw-semibold">${_.escape(r.prenom)} ${_.escape(r.nom)}</div><div class="text-secondary small">${_.escape(r.email || "")}</div>` },
      { label: "Téléphone", key: "telephone", render: (r) => _.escape(r.telephone || "—") },
      { label: "Ville", key: "ville", render: (r) => badge(r.ville || "—","secondary") },
      { label: "Inscription", key: "dateInscription", render: (r) => dateBadge(r.dateInscription) },
    ],
    displayName: (r) => `${r.prenom} ${r.nom}`,
    detailsTemplate: (m) => `
      <div class="row g-3">
        <div class="col-12 col-lg-8">
          <h2 class="h4">${_.escape(m.prenom)} ${_.escape(m.nom)}</h2>
          <div class="text-secondary mb-3">Inscrit le: ${_.escape(m.dateInscription || "—")}</div>
          <div class="row g-2">
            <div class="col-12 col-md-6"><div class="small text-secondary">Email</div><div class="fw-semibold">${_.escape(m.email || "—")}</div></div>
            <div class="col-12 col-md-6"><div class="small text-secondary">Téléphone</div><div class="fw-semibold">${_.escape(m.telephone || "—")}</div></div>
            <div class="col-12"><div class="small text-secondary">Ville</div><div class="fw-semibold">${_.escape(m.ville || "—")}</div></div>
          </div>
        </div>
        <div class="col-12 col-lg-4">
          <div class="p-3 border rounded-4 bg-light-subtle">
            <div class="fw-semibold mb-2">ID</div>
            <div class="fw-semibold">${_.escape(m.id)}</div>
          </div>
        </div>
      </div>
    `,
    formFields: [
      { key: "prenom", label: "Prénom", required: true },
      { key: "nom", label: "Nom", required: true },
      { key: "email", label: "Email", type: "email", required: true },
      { key: "telephone", label: "Téléphone" },
      { key: "ville", label: "Ville", required: true },
      { key: "dateInscription", label: "Date d'inscription", type: "date", required: true }
    ]
  });

  // ============ Catégories ============
  register("categories", {
    title: "Catégories",
    subtitle: "Gérer les catégories de livres.",
    searchKeys: ["nom","description"],
    sortKeys: [
      { key: "nom", label: "Nom" }
    ],
    filter: null,
    columns: [
      { label: "Nom", key: "nom", render: (r) => `<div class="fw-semibold">${_.escape(r.nom)}</div>` },
      { label: "Description", key: "description", render: (r) => `<span class="text-secondary">${linkify(r.description || "")}</span>` },
      { label: "Code", key: "code", render: (r) => badge(r.code || "—","info") },
    ],
    displayName: (r) => r.nom,
    detailsTemplate: (c) => `
      <h2 class="h4">${_.escape(c.nom)}</h2>
      <div class="mb-2">${badge(c.code || "—","info")}</div>
      <p>${_.escape(c.description || "—")}</p>
      <div class="small text-secondary">ID: ${_.escape(c.id)}</div>
    `,
    formFields: [
      { key: "nom", label: "Nom", required: true },
      { key: "code", label: "Code", required: true, help: "Ex: ROM, SCI, HIS…" },
      { key: "description", label: "Description", type: "textarea", col: "col-12" }
    ]
  });

  // ============ Emprunts ============
  register("emprunts", {
    title: "Emprunts",
    subtitle: "Gérer les emprunts (liens adhérent ↔ livre).",
    searchKeys: ["livreTitre","adherentNom","status"],
    sortKeys: [
      { key: "dateEmprunt", label: "Date emprunt" },
      { key: "dateRetourPrevue", label: "Retour prévu" },
      { key: "status", label: "Statut" }
    ],
    filter: { key: "status", label: (v) => v },
    columns: [
      { label: "Livre", key: "livreTitre", render: (r) => `<div class="fw-semibold">${_.escape(r.livreTitre || "—")}</div><div class="text-secondary small">${_.escape(r.adherentNom || "")}</div>` },
      { label: "Emprunt", key: "dateEmprunt", render: (r) => dateBadge(r.dateEmprunt) },
      { label: "Retour prévu", key: "dateRetourPrevue", render: (r) => dateBadge(r.dateRetourPrevue) },
      { label: "Retour réel", key: "dateRetourReelle", render: (r) => dateBadge(r.dateRetourReelle) },
      { label: "Statut", key: "status", render: (r) => badge(r.status || "—", (String(r.status).toLowerCase()==="en cours" ? "warning" : "success")) }
    ],
    displayName: (r) => `${r.livreTitre} — ${r.adherentNom}`,
    hydrate: async (rows) => {
      const lu = await buildLookupOptions();
      return rows.map(e => ({
        ...e,
        livreTitre: lu.bById[e.livreId]?.titre || "—",
        adherentNom: lu.mById[e.adherentId] ? `${lu.mById[e.adherentId].prenom} ${lu.mById[e.adherentId].nom}` : "—"
      }));
    },
    hydrateOne: async (e) => {
      const lu = await buildLookupOptions();
      return {
        ...e,
        livre: lu.bById[e.livreId] || null,
        adherent: lu.mById[e.adherentId] || null
      };
    },
    detailsTemplate: (e) => `
      <div class="row g-3">
        <div class="col-12 col-lg-7">
          <h2 class="h4">${_.escape(e.livre?.titre || "—")}</h2>
          <div class="text-secondary mb-3">Adhérent: <span class="fw-semibold">${e.adherent ? _.escape(e.adherent.prenom + " " + e.adherent.nom) : "—"}</span></div>

          <div class="row g-2">
            <div class="col-6"><div class="small text-secondary">Date emprunt</div><div class="fw-semibold">${_.escape(e.dateEmprunt || "—")}</div></div>
            <div class="col-6"><div class="small text-secondary">Retour prévu</div><div class="fw-semibold">${_.escape(e.dateRetourPrevue || "—")}</div></div>
            <div class="col-6"><div class="small text-secondary">Retour réel</div><div class="fw-semibold">${_.escape(e.dateRetourReelle || "—")}</div></div>
            <div class="col-6"><div class="small text-secondary">Statut</div><div class="fw-semibold">${badge(e.status || "—", (String(e.status).toLowerCase()==="en cours" ? "warning" : "success"))}</div></div>
          </div>
        </div>

        <div class="col-12 col-lg-5">
          <div class="p-3 border rounded-4 bg-light-subtle">
            <div class="fw-semibold mb-2">Règles (exemple)</div>
            <ul class="mb-0 small">
              <li>Si statut = “En cours”, la date retour réel peut rester vide.</li>
              <li>Si statut = “Retourné”, renseigne la date retour réel.</li>
            </ul>
          </div>
        </div>
      </div>
    `,
    formFields: [
      { key: "livreId", label: "Livre", type: "select", required: true, options: [] },
      { key: "adherentId", label: "Adhérent", type: "select", required: true, options: [] },
      { key: "dateEmprunt", label: "Date emprunt", type: "date", required: true },
      { key: "dateRetourPrevue", label: "Date retour prévue", type: "date", required: true },
      { key: "dateRetourReelle", label: "Date retour réelle", type: "date" },
      { key: "status", label: "Statut", type: "select", required: true, options: [
        { value: "En cours", label: "En cours" },
        { value: "Retourné", label: "Retourné" }
      ]},
      { key: "notes", label: "Notes", type: "textarea", col: "col-12" }
    ],
    beforeSave: (data) => {}
  });

  async function refreshSelectOptions() {
    // Fill dynamic select options for form fields
    const [auteurs, categories, adherents, livres] = await Promise.all([
      Api.list("auteurs"),
      Api.list("categories"),
      Api.list("adherents"),
      Api.list("livres")
    ]);

    // Livres: auteurId + categorieId
    const livresCfg = get("livres");
    livresCfg.formFields.find(f => f.key === "auteurId").options = auteurs.map(a => ({ value: a.id, label: a.nomComplet }));
    livresCfg.formFields.find(f => f.key === "categorieId").options = categories.map(c => ({ value: c.id, label: c.nom }));

    // Emprunts: livreId + adherentId
    const empruntsCfg = get("emprunts");
    empruntsCfg.formFields.find(f => f.key === "livreId").options = livres.map(b => ({ value: b.id, label: b.titre }));
    empruntsCfg.formFields.find(f => f.key === "adherentId").options = adherents.map(m => ({ value: m.id, label: `${m.prenom} ${m.nom}` }));
  }

  return {
    get,
    register,
    refreshSelectOptions
  };
})();

/* -------------------- Bootstrap -------------------- */

$(async function () {
  // Guard
  Auth.requireAuth();

  // Ensure local DB
  await Api.ensureDb();

  // Bind global UI
  $("#btnLogout").on("click", Auth.logout);

  // CRUD UI events
  Crud.bindUi();

  // Dashboard UI
  Dashboard.bindUi();

  // Router
  AppRouter.bind();

  // Keep selects updated when navigating to forms
  // (call once at startup and after each CRUD refresh)
  await CrudConfig.refreshSelectOptions();

  // Monkey patch: refresh select options after CRUD refresh
  const originalRefresh = Crud.refresh;
  Crud.refresh = async function () {
    await CrudConfig.refreshSelectOptions();
    return originalRefresh.apply(Crud, arguments);
  };

  // Initial render
  await AppRouter.render();
});
