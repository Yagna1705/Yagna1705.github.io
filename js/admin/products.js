// admin/products.js — CRUD for products with pagination
const PAGE_SIZE = 10;
let allProducts = [];
let filtered    = [];
let currentPage = 1;
// LOAD ALL PRODUCTS
async function loadProducts() {
  try {
    // no orderBy — avoids composite index requirement
    const snap = await db.collection('products').get();
    allProducts = snap.docs.map(function(doc) {
      return { id: doc.id, ...doc.data() };
    });
    // sort client-side newest first
    allProducts.sort(function(a, b) {
      const aTime = a.createdAt ? a.createdAt.toMillis() : 0;
      const bTime = b.createdAt ? b.createdAt.toMillis() : 0;
      return bTime - aTime;
    });
    filtered    = allProducts;
    currentPage = 1;
    renderTable();
  } catch (err) {
    console.error('Load products error:', err);
    document.getElementById('products-tbody').innerHTML =
      '<tr><td colspan="7" class="loading">Error loading products: ' + err.message + '</td></tr>';
  }
}
// SEARCH / FILTER
function searchProducts() {
  const query    = document.getElementById('product-search').value.toLowerCase();
  const category = document.getElementById('category-filter').value;
  filtered = allProducts.filter(function(p) {
    const matchName     = p.name.toLowerCase().includes(query);
    const matchCategory = category === '' || p.category === category;
    return matchName && matchCategory;
  });
  currentPage = 1;
  renderTable();
}
// RENDER TABLE
function renderTable() {
  const tbody = document.getElementById('products-tbody');
  const start = (currentPage - 1) * PAGE_SIZE;
  const end   = start + PAGE_SIZE;
  const page  = filtered.slice(start, end);
  if (page.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="loading">No products found.</td></tr>';
    updatePagination();
    return;
  }
  tbody.innerHTML = page.map(function(p) {
    return '<tr class="' + (p.deleted ? 'row-deleted' : '') + '">' +
      '<td>' +
        (p.imageUrl
          ? '<img src="' + p.imageUrl + '" onerror="this.style.display=\'none\'" class="product-thumb">'
          : '—') +
      '</td>' +
      '<td>' + p.name + '</td>' +
      '<td>' + (p.category || '—') + '</td>' +
      '<td>&#8377;' + p.price + '</td>' +
      '<td>' + p.stock + '</td>' +
      '<td>' +
        (p.deleted
          ? '<span class="badge-deleted">Deleted</span>'
          : '<span class="badge-active">Active</span>') +
      '</td>' +
      '<td class="action-btns">' +
        '<button class="btn-edit edit-btn" data-id="' + p.id + '">Edit</button>' +
        (p.deleted
          ? '<button class="btn-restore restore-btn" data-id="' + p.id + '">Restore</button>'
          : '<button class="btn-delete delete-btn" data-id="' + p.id + '">Delete</button>') +
      '</td>' +
    '</tr>';
  }).join('');
  // attach listeners after rendering
  tbody.querySelectorAll('.edit-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { openEditModal(this.getAttribute('data-id')); });
  });
  tbody.querySelectorAll('.delete-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { softDeleteProduct(this.getAttribute('data-id')); });
  });
  tbody.querySelectorAll('.restore-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { restoreProduct(this.getAttribute('data-id')); });
  });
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
// MODAL
function openAddModal() {
  document.getElementById('modal-title').textContent    = 'Add Product';
  document.getElementById('product-id').value           = '';
  document.getElementById('product-name').value         = '';
  document.getElementById('product-category').value     = '';
  document.getElementById('product-price').value        = '';
  document.getElementById('product-stock').value        = '';
  document.getElementById('product-image').value        = '';
  document.getElementById('product-modal').classList.remove('hidden');
}
function openEditModal(id) {
  const product = allProducts.find(function(p) { return p.id === id; });
  if (!product) return;
  document.getElementById('modal-title').textContent    = 'Edit Product';
  document.getElementById('product-id').value           = product.id;
  document.getElementById('product-name').value         = product.name;
  document.getElementById('product-category').value     = product.category || '';
  document.getElementById('product-price').value        = product.price;
  document.getElementById('product-stock').value        = product.stock;
  document.getElementById('product-image').value        = product.imageUrl || '';
  document.getElementById('product-modal').classList.remove('hidden');
}
function closeModal() {
  document.getElementById('product-modal').classList.add('hidden');
}
// ── SAVE (CREATE or UPDATE) ───────────────────────────
async function saveProduct() {
  const id       = document.getElementById('product-id').value;
  const name     = document.getElementById('product-name').value.trim();
  const category = document.getElementById('product-category').value;
  const price    = parseFloat(document.getElementById('product-price').value);
  const stock    = parseInt(document.getElementById('product-stock').value);
  const imageUrl = document.getElementById('product-image').value.trim();
  if (!name || !category || isNaN(price) || isNaN(stock)) {
    alert('Please fill in all required fields.');
    return;
  }
  if (price < 0 || stock < 0) {
    alert('Price and stock cannot be negative.');
    return;
  }
  const data = { name, category, price, stock, imageUrl };
  try {
    if (id) {
      await db.collection('products').doc(id).update(data);
    } else {
      await db.collection('products').add({
        ...data,
        deleted:   false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
    closeModal();
    loadProducts();
  } catch (err) {
    alert('Error saving product: ' + err.message);
  }
}
// SOFT DELETE
async function softDeleteProduct(id) {
  if (!confirm('Delete this product? It will be hidden from customers but not permanently removed.')) return;
  try {
    await db.collection('products').doc(id).update({ deleted: true });
    loadProducts();
  } catch (err) {
    alert('Error deleting product: ' + err.message);
  }
}
// RESTORE
async function restoreProduct(id) {
  try {
    await db.collection('products').doc(id).update({ deleted: false });
    loadProducts();
  } catch (err) {
    alert('Error restoring product: ' + err.message);
  }
}
// INIT
auth.onAuthStateChanged(function(user) {
  if (user) loadProducts();
});