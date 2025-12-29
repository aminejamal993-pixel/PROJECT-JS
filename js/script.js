// Bar Chart
new Chart(document.getElementById('booksByCategory'), {
  type: 'bar',
  data: {
    labels: ['Roman', 'Science', 'Histoire', 'Informatique'],
    datasets: [{
      label: 'Livres',
      data: [40, 25, 20, 35]
    }]
  }
});

// Pie Chart
new Chart(document.getElementById('loanStatus'), {
  type: 'pie',
  data: {
    labels: ['En cours', 'Retournés', 'En retard'],
    datasets: [{
      data: [30, 70, 10]
    }]
  }
});

