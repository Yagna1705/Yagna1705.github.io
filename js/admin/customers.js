// admin/customers.js — view customers, edit credit limits
const PAGE_SIZE   = 10;
let allCustomers  = [];
let filtered      = [];
let currentPage   = 1;
// LOAD CUSTOMERS
async function loadCustomers() {
  try {
    const snap = await db.collection('users')
      .where('role', '==', 'customer')
      .get();
    allCustomers = snap.docs.map(function(doc) {
      return { id: doc.id, ...doc.data() };
    });
    allCustomers.sort(function(a, b) {
      const aTime = a.createdAt ? a.createdAt.toMillis() : 0;
      const bTime = b.createdAt ? b.createdAt.toMillis() : 0;
      return bTime - aTime;
    });
    filtered = allCustomers;
    currentPage = 1;
    renderTable();
  } catch (err) {
    console.error('Load customers error:', err);
    const tbody = document.getElementById('customers-tbody');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="7" class="loading">Error loading customers: ' + err.message + '</td></tr>';
    }
  }
}
// SEARCH
function searchCustomers() {
  const query = document.getElementById('customer-search').value.toLowerCase();
  filtered = allCustomers.filter(function(c) {
    return c.name.toLowerCase().includes(query) ||
           c.email.toLowerCase().includes(query);
  });
  currentPage = 1;
  renderTable();
}
// RENDER TABLE
function renderTable() {
  const tbody = document.getElementById('customers-tbody');
  const start = (currentPage - 1) * PAGE_SIZE;
  const end   = start + PAGE_SIZE;
  const page  = filtered.slice(start, end);
  if (page.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="loading">No customers found.</td></tr>';
    updatePagination();
    return;
  }
  tbody.innerHTML = page.map(function(c) {
    const available = (c.creditLimit || 1000) - (c.creditUsed || 0);
    const joined    = c.createdAt
      ? new Date(c.createdAt.toDate()).toLocaleDateString()
      : '—';
    return '<tr>' +
      '<td>' + (c.name || '—') + '</td>' +
      '<td>' + c.email + '</td>' +
      '<td>₹' + (c.creditLimit || 1000) + '</td>' +
      '<td>₹' + (c.creditUsed  || 0)    + '</td>' +
      '<td>₹' + available + '</td>' +
      '<td>' + joined + '</td>' +
      '<td>' +
        '<button class="btn-edit" onclick="openCreditModal(\'' + c.id + '\', \'' + (c.name || c.email) + '\', ' + (c.creditLimit || 1000) + ')">Edit Credit</button>' +
      '</td>' +
    '</tr>';
  }).join('');
  updatePagination();
}
function updatePagination() {
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  document.getElementById('page-info').textContent = 'Page ' + currentPage + ' of ' + totalPages;
  document.getElementById('prev-btn').disabled = currentPage === 1;
  document.getElementById('next-btn').disabled = currentPage === totalPages;
}
function prevPage() { currentPage--; renderTable(); }
function nextPage() { currentPage++; renderTable(); }
// CREDIT LIMIT MODAL
function openCreditModal(userId, name, currentLimit) {
  document.getElementById('credit-user-id').value          = userId;
  document.getElementById('credit-customer-name').textContent = name;
  document.getElementById('credit-limit-input').value      = currentLimit;
  document.getElementById('credit-modal').classList.remove('hidden');
}
function closeCreditModal() {
  document.getElementById('credit-modal').classList.add('hidden');
}
async function saveCreditLimit() {
  const userId = document.getElementById('credit-user-id').value;
  const limit  = parseFloat(document.getElementById('credit-limit-input').value);
  if (isNaN(limit) || limit < 0) {
    alert('Please enter a valid credit limit.');
    return;
  }
  try {
    await db.collection('users').doc(userId).update({ creditLimit: limit });
    closeCreditModal();
    loadCustomers();
  } catch (err) {
    alert('Error updating credit limit: ' + err.message);
  }
}
// INIT
auth.onAuthStateChanged(function(user) {
  if (user) loadCustomers();
});