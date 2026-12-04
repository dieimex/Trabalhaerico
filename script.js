const STORAGE_KEY = 'financontrol_transactions_v1';

let transactions = [];
let currentFilter = 'all';
let chartMode = 'category'; // 'category' | 'compare'
let financeChart = null;
let pendingDeleteId = null;

// Elementos do DOM
const form = document.getElementById('transaction-form');
const descInput = document.getElementById('description');
const amountInput = document.getElementById('amount');
const dateInput = document.getElementById('date');
const categoryInput = document.getElementById('category');

const totalBalanceEl = document.getElementById('total-balance');
const totalIncomeEl = document.getElementById('total-income');
const totalExpenseEl = document.getElementById('total-expense');
const incomeCountEl = document.getElementById('income-count');
const expenseCountEl = document.getElementById('expense-count');

const transactionsListEl = document.getElementById('transactions-list');
const emptyStateEl = document.getElementById('empty-state');
const filteredSummaryEl = document.getElementById('filtered-summary');

const searchInput = document.getElementById('search-input');
const filterCategorySelect = document.getElementById('filter-category');
const filterButtons = document.querySelectorAll('.filter-btn');

const chartCanvas = document.getElementById('finance-chart');
const chartEmptyEl = document.getElementById('chart-empty');
const btnChartCategory = document.getElementById('chart-mode-category');
const btnChartCompare = document.getElementById('chart-mode-compare');

const confirmModal = document.getElementById('confirm-modal');
const btnModalCancel = document.getElementById('modal-cancel');
const btnModalConfirm = document.getElementById('modal-confirm');

// Dados iniciais de demonstração
function getDemoData() {
  const today = new Date().toISOString().split('T')[0];
  return [
    { id: '1', type: 'income', description: 'Salário Mensal', amount: 4500.00, date: today, category: 'Salário' },
    { id: '2', type: 'expense', description: 'Aluguel Apartamento', amount: 1450.00, date: today, category: 'Moradia' },
    { id: '3', type: 'expense', description: 'Supermercado', amount: 420.50, date: today, category: 'Alimentação' },
    { id: '4', type: 'income', description: 'Projeto Freelance', amount: 850.00, date: today, category: 'Freelance' },
    { id: '5', type: 'expense', description: 'Combustível e Transporte', amount: 230.00, date: today, category: 'Transporte' }
  ];
}

// Formatação de moeda e data
function formatCurrency(value) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(dateStr) {
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
}

// Toast de notificação
function showToast(message) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<i class="fa-solid fa-circle-check"></i><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.2s ease';
    setTimeout(() => toast.remove(), 200);
  }, 2600);
}

// Salvar e carregar no LocalStorage
function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function loadTransactions() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    transactions = JSON.parse(saved);
  } else {
    transactions = getDemoData();
    saveTransactions();
  }
}

// Atualizar cards de resumo
function updateSummary() {
  const incomes = transactions.filter(t => t.type === 'income');
  const expenses = transactions.filter(t => t.type === 'expense');

  const totalIncome = incomes.reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);
  const balance = totalIncome - totalExpense;

  totalBalanceEl.textContent = formatCurrency(balance);
  totalIncomeEl.textContent = formatCurrency(totalIncome);
  totalExpenseEl.textContent = formatCurrency(totalExpense);

  incomeCountEl.textContent = incomes.length;
  expenseCountEl.textContent = expenses.length;
}

// Renderizar lista filtrada
function renderTransactions() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const selectedCategory = filterCategorySelect.value;

  const filtered = transactions
    .filter(t => {
      const matchesType = currentFilter === 'all' || t.type === currentFilter;
      const matchesCategory = selectedCategory === 'all' || t.category === selectedCategory;
      const matchesSearch = t.description.toLowerCase().includes(searchTerm);
      return matchesType && matchesCategory && matchesSearch;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  filteredSummaryEl.textContent = `Exibindo ${filtered.length} de ${transactions.length} movimentações`;
  transactionsListEl.innerHTML = '';

  if (filtered.length === 0) {
    emptyStateEl.classList.remove('hidden');
    return;
  }

  emptyStateEl.classList.add('hidden');

  filtered.forEach(tx => {
    const isIncome = tx.type === 'income';
    const item = document.createElement('div');
    item.className = 'transaction-item';

    item.innerHTML = `
      <div class="transaction-left">
        <div class="tx-badge ${tx.type}">
          <i class="fa-solid ${isIncome ? 'fa-arrow-up' : 'fa-arrow-down'}"></i>
        </div>
        <div class="tx-info">
          <div class="tx-desc">${tx.description}</div>
          <div class="tx-meta">${tx.category} • ${formatDate(tx.date)}</div>
        </div>
      </div>
      <div class="transaction-right">
        <span class="tx-amount ${tx.type}">
          ${isIncome ? '+' : '-'} ${formatCurrency(tx.amount)}
        </span>
        <button type="button" class="btn-delete" data-id="${tx.id}" title="Excluir transação">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    `;

    transactionsListEl.appendChild(item);
  });
}

// Atualizar Gráfico Monocromático (Chart.js)
function updateChart() {
  if (financeChart) {
    financeChart.destroy();
    financeChart = null;
  }

  if (transactions.length === 0) {
    chartCanvas.classList.add('hidden');
    chartEmptyEl.classList.remove('hidden');
    return;
  }

  chartCanvas.classList.remove('hidden');
  chartEmptyEl.classList.add('hidden');

  const grayscalePalette = [
    '#ffffff',
    '#d4d4d4',
    '#a3a3a3',
    '#737373',
    '#525252',
    '#404040',
    '#262626'
  ];

  if (chartMode === 'category') {
    const expenses = transactions.filter(t => t.type === 'expense');
    const dataSource = expenses.length > 0 ? expenses : transactions;

    const grouped = {};
    dataSource.forEach(t => {
      grouped[t.category] = (grouped[t.category] || 0) + t.amount;
    });

    const labels = Object.keys(grouped);
    const values = Object.values(grouped);

    financeChart = new Chart(chartCanvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: grayscalePalette,
          borderColor: '#0a0a0a',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#d4d4d4', font: { size: 11 } }
          }
        }
      }
    });
  } else {
    const totalIncome = transactions
      .filter(t => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const totalExpense = transactions
      .filter(t => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    financeChart = new Chart(chartCanvas, {
      type: 'bar',
      data: {
        labels: ['Receitas', 'Despesas'],
        datasets: [{
          label: 'Valor (R$)',
          data: [totalIncome, totalExpense],
          backgroundColor: ['#ffffff', '#525252'],
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            ticks: { color: '#d4d4d4' },
            grid: { display: false }
          },
          y: {
            ticks: { color: '#a3a3a3' },
            grid: { color: '#262626' }
          }
        }
      }
    });
  }
}

// Re-renderizar toda a interface
function refreshUI() {
  updateSummary();
  renderTransactions();
  updateChart();
}

// Adicionar nova transação
form.addEventListener('submit', (e) => {
  e.preventDefault();

  const description = descInput.value.trim();
  const amount = parseFloat(amountInput.value);
  const date = dateInput.value;
  const category = categoryInput.value;
  const type = document.querySelector('input[name="type"]:checked').value;

  if (!description || isNaN(amount) || amount <= 0 || !date) {
    showToast('Preencha todos os campos corretamente.');
    return;
  }

  const newTransaction = {
    id: Date.now().toString(),
    type,
    description,
    amount,
    date,
    category
  };

  transactions.unshift(newTransaction);
  saveTransactions();
  refreshUI();

  descInput.value = '';
  amountInput.value = '';
  showToast('Transação adicionada com sucesso!');
});

// Abrir modal de exclusão
transactionsListEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-delete');
  if (!btn) return;

  pendingDeleteId = btn.dataset.id;
  confirmModal.classList.remove('hidden');
});

btnModalCancel.addEventListener('click', () => {
  pendingDeleteId = null;
  confirmModal.classList.add('hidden');
});

btnModalConfirm.addEventListener('click', () => {
  if (pendingDeleteId) {
    transactions = transactions.filter(t => t.id !== pendingDeleteId);
    saveTransactions();
    refreshUI();
    showToast('Transação excluída.');
  }
  pendingDeleteId = null;
  confirmModal.classList.add('hidden');
});

// Filtros
filterButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTransactions();
  });
});

searchInput.addEventListener('input', renderTransactions);
filterCategorySelect.addEventListener('change', renderTransactions);

// Alternar modo do gráfico
btnChartCategory.addEventListener('click', () => {
  chartMode = 'category';
  btnChartCategory.classList.add('active');
  btnChartCompare.classList.remove('active');
  updateChart();
});

btnChartCompare.addEventListener('click', () => {
  chartMode = 'compare';
  btnChartCompare.classList.add('active');
  btnChartCategory.classList.remove('active');
  updateChart();
});

// Restaurar dados de exemplo
document.getElementById('btn-reset-demo').addEventListener('click', () => {
  transactions = getDemoData();
  saveTransactions();
  refreshUI();
  showToast('Dados de exemplo restaurados.');
});

// Exportar CSV
document.getElementById('btn-export-csv').addEventListener('click', () => {
  if (transactions.length === 0) {
    showToast('Não há dados para exportar.');
    return;
  }

  const headers = ['Data', 'Tipo', 'Categoria', 'Descricao', 'Valor'];
  const rows = transactions.map(t => [
    formatDate(t.date),
    t.type === 'income' ? 'Receita' : 'Despesa',
    t.category,
    `"${t.description.replace(/"/g, '""')}"`,
    t.amount.toFixed(2).replace('.', ',')
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,'
    + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');

  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', 'financontrol_extrato.csv');
  document.body.appendChild(link);
  link.click();
  link.remove();

  showToast('Arquivo CSV exportado!');
});

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
  dateInput.value = new Date().toISOString().split('T')[0];
  document.getElementById('current-year').textContent = new Date().getFullYear();
  loadTransactions();
  refreshUI();
});
