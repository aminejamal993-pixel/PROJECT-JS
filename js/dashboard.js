/* ==========================================================
   dashboard.js
   - Compute KPIs
   - Load external users
   - Render charts
   ========================================================== */

window.Dashboard = (() => {
  async function refreshKpis() {
    const books = await Api.list("livres");
    const members = await Api.list("adherents");
    const loans = await Api.list("emprunts");
    const activeLoans = loans.filter(l => String(l.status).toLowerCase() === "en cours");

    $("#kpiBooks").text(books.length);
    $("#kpiMembers").text(members.length);
    $("#kpiLoansActive").text(activeLoans.length);

    const byYear = _.countBy(books, b => (b.anneePublication || "").toString().slice(0,4) || "N/A");
    const mostYear = _(byYear).toPairs().sortBy(p => -p[1]).head();
    $("#kpiBooksHint").text(mostYear ? `Année la plus représentée: ${mostYear[0]} (${mostYear[1]})` : "—");

    const byCity = _.countBy(members, m => m.ville || "N/A");
    const mostCity = _(byCity).toPairs().sortBy(p => -p[1]).head();
    $("#kpiMembersHint").text(mostCity ? `Ville principale: ${mostCity[0]} (${mostCity[1]})` : "—");

    $("#kpiLoansActiveHint").text(activeLoans.length ? `Dernier emprunt: ${activeLoans[activeLoans.length - 1].dateEmprunt}` : "Aucun emprunt en cours");
  }

  async function refreshCharts() {
    const books = await Api.list("livres");
    const categories = await Api.list("categories");
    const catById = _.keyBy(categories, "id");

    const counts = _.countBy(books, b => {
      const c = catById[b.categorieId];
      return c ? c.nom : "Sans catégorie";
    });

    const labels = Object.keys(counts);
    const values = Object.values(counts);
    AppCharts.renderBooksByCategory(document.getElementById("chartBooksByCategory"), labels, values);

    const loans = await Api.list("emprunts");
    const statusCounts = _.countBy(loans, l => l.status || "N/A");
    AppCharts.renderLoansStatus(document.getElementById("chartLoansStatus"), Object.keys(statusCounts), Object.values(statusCounts));
  }

  async function loadExternalUsers() {
    $("#externalUsersTbody").html(`<tr><td colspan="4" class="text-secondary">Chargement…</td></tr>`);

    try {
      const users = await Api.fetchJsonPlaceholderUsers(6);
      const html = users.map(u => `
        <tr>
          <td>${_.escape(u.name)}</td>
          <td>${_.escape(u.email)}</td>
          <td>${_.escape(u.address?.city || "")}</td>
          <td>${_.escape(u.company?.name || "")}</td>
        </tr>
      `).join("");
      $("#externalUsersTbody").html(html);

      // External KPI
      const posts = await Api.fetchDummyApiPosts(10);
      // dummyapi.io returns {data:[]} ; dummyjson returns {posts:[]}
      const nPosts = posts.data ? posts.data.length : (posts.posts ? posts.posts.length : 0);
      $("#kpiExternal").text(`${users.length}+${nPosts}`);
    } catch (err) {
      $("#externalUsersTbody").html(`<tr><td colspan="4" class="text-danger">${_.escape(err.message || "Erreur")}</td></tr>`);
      $("#kpiExternal").text("—");
    }
  }

  async function refreshAll() {
    await refreshKpis();
    await refreshCharts();
    await loadExternalUsers();
  }

  function bindUi() {
    $("#btnReloadExternalUsers").on("click", loadExternalUsers);
    $("#btnRefreshDashboard").on("click", refreshAll);

    $("#btnResetLocal").on("click", async function () {
      await Api.resetDb();
      window.AppToast.ok("Données locales réinitialisées.");
      await refreshAll();
      if (window.AppRouter) window.AppRouter.go("#/dashboard");
    });
  }

  return {
    bindUi,
    refreshAll,
    refreshKpis
  };
})();
