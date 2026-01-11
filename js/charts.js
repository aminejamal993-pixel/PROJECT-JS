/* ==========================================================
   charts.js
   Chart.js wrappers to keep code clean.
   ========================================================== */

window.AppCharts = (() => {
  let chartBooksByCategory = null;
  let chartLoansStatus = null;

  function destroy(c) {
    try { if (c) c.destroy(); } catch (_) {}
  }

  function renderBooksByCategory(ctx, labels, values) {
    destroy(chartBooksByCategory);
    chartBooksByCategory = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [{ label: "Livres", data: values }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false }
        }
      }
    });
  }

  function renderLoansStatus(ctx, labels, values) {
    destroy(chartLoansStatus);
    chartLoansStatus = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [{ label: "Emprunts", data: values }]
      },
      options: {
        responsive: true
      }
    });
  }

  return {
    renderBooksByCategory,
    renderLoansStatus
  };
})();
