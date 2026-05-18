// customer/shop.js — browse, search, filter, pagination
const PAGE_SIZE     = 8;
let allProducts     = [];
let filtered        = [];
let currentPage     = 1;
let selectedProduct = null;
let currentUserId   = null;
// LOAD PRODUCTS
async function loadProducts() {
  try {
    const snap = await db.collection('products')
      .where('deleted', '==', false)
      .get();
    allProducts = snap.docs.map(function(doc) {
      return { id: doc.id, ...doc.data() };
    });
    // sort newest first client-side
    allProducts.sort(function(a, b) {
      const aTime = a.createdAt ? a.createdAt.toMillis() : 0;
      const bTime = b.createdAt ? b.createdAt.toMillis() : 0;
      return bTime - aTime;
    });
    filtered    = allProducts;
    currentPage = 1;
    renderGrid();
    updateCartCount();
  } catch (err) {
    console.error('Load products error:', err);
    document.getElementById('products-grid').innerHTML =
      '<p class="loading">Error loading products: ' + err.message + '</p>';
  }
}
// SEARCH / FILTER
function filterProducts() {
  const query    = document.getElementById('search-input').value.toLowerCase();
  const category = document.getElementById('category-select').value;
  filtered = allProducts.filter(function(p) {
    const matchName     = p.name.toLowerCase().includes(query);
    const matchCategory = category === '' || p.category === category;
    return matchName && matchCategory;
  });
  currentPage = 1;
  renderGrid();
}
// RENDER PRODUCT CARDS
function renderGrid() {
  const grid  = document.getElementById('products-grid');
  const start = (currentPage - 1) * PAGE_SIZE;
  const end   = start + PAGE_SIZE;
  const page  = filtered.slice(start, end);
  if (page.length === 0) {
    grid.innerHTML = '<p class="loading">No products found.</p>';
    updatePagination();
    return;
  }
  // use data-id attribute instead of inline onclick with raw ID string
  grid.innerHTML = page.map(function(p) {
    const outOfStock = p.stock <= 0;
    return '<div class="product-card">' +
      '<img src="' + (p.imageUrl || '') + '" onerror="this.style.display=\'none\'" class="product-img">' +
      '<div class="product-info">' +
        '<p class="product-category">' + (p.category || '') + '</p>' +
        '<h3 class="product-name">' + p.name + '</h3>' +
        '<p class="product-price">&#8377;' + p.price + '</p>' +
        '<p class="product-stock ' + (p.stock < 15 ? 'low-stock' : '') + '">' +
          (outOfStock ? 'Out of stock' : 'In stock: ' + p.stock) +
        '</p>' +
        '<button class="btn-primary btn-full add-cart-btn" ' +
          'data-id="' + p.id + '" ' +
          (outOfStock ? 'disabled' : '') +
        '>' +
          (outOfStock ? 'Out of Stock' : 'Add to Cart') +
        '</button>' +
      '</div>' +
    '</div>';
  }).join('');
  // attach click listeners after rendering
  grid.querySelectorAll('.add-cart-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      openCartModal(this.getAttribute('data-id'));
    });
  });
  updatePagination();
}
function updatePagination() {
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  document.getElementById('page-info').textContent  = 'Page ' + currentPage + ' of ' + totalPages;
  document.getElementById('prev-btn').disabled = currentPage === 1;
  document.getElementById('next-btn').disabled = currentPage === totalPages;
}
function prevPage() { currentPage--; renderGrid(); }
function nextPage() { currentPage++; renderGrid(); }
// CART MODAL
function openCartModal(productId) {
  // reset selected product first
  selectedProduct = null;
  // find by id using a loop — avoids any arrow function scoping issues
  for (var i = 0; i < allProducts.length; i++) {
    if (allProducts[i].id === productId) {
      selectedProduct = allProducts[i];
      break;
    }
  }
  if (!selectedProduct) {
    alert('Product not found. Please refresh the page.');
    return;
  }
  document.getElementById('modal-product-name').textContent  = selectedProduct.name;
  document.getElementById('modal-product-price').innerHTML = '&#8377;' + selectedProduct.price;
  document.getElementById('modal-stock-info').textContent    = 'Available: ' + selectedProduct.stock + ' units';
  document.getElementById('modal-quantity').value            = 1;
  document.getElementById('modal-quantity').max              = selectedProduct.stock;
  const imgEl = document.getElementById('modal-product-img');
  if (selectedProduct.imageUrl) {
    imgEl.src           = selectedProduct.imageUrl;
    imgEl.style.display = 'block';
  } else {
    imgEl.style.display = 'none';
  }
  document.getElementById('cart-modal').classList.remove('hidden');
}
function closeCartModal() {
  document.getElementById('cart-modal').classList.add('hidden');
  selectedProduct = null;
}
async function confirmAddToCart() {
  if (!selectedProduct) {
    alert('No product selected. Please try again.');
    return;
  }
  if (!currentUserId) {
    alert('You must be logged in.');
    return;
  }
  const qty = parseInt(document.getElementById('modal-quantity').value);
  if (isNaN(qty) || qty < 1) {
    alert('Please enter a valid quantity.');
    return;
  }
  if (qty > selectedProduct.stock) {
    alert('Not enough stock. Only ' + selectedProduct.stock + ' available.');
    return;
  }
  try {
    const cartRef  = db.collection('cart').doc(currentUserId)
                       .collection('items').doc(selectedProduct.id);
    const existing = await cartRef.get();
    if (existing.exists) {
      const newQty = existing.data().quantity + qty;
      if (newQty > selectedProduct.stock) {
        alert('Total cart quantity would exceed available stock (' + selectedProduct.stock + ').');
        return;
      }
      await cartRef.update({ quantity: newQty });
    } else {
      await cartRef.set({
        name:     selectedProduct.name,
        price:    selectedProduct.price,
        imageUrl: selectedProduct.imageUrl || '',
        category: selectedProduct.category || '',
        stock:    selectedProduct.stock,
        quantity: qty
      });
    }
    const productName = selectedProduct.name;
    closeCartModal();
    updateCartCount();
    alert(productName + ' added to cart!');
  } catch (err) {
    alert('Error adding to cart: ' + err.message);
  }
}
// CART COUNT BADGE
async function updateCartCount() {
  if (!currentUserId) return;
  try {
    const snap    = await db.collection('cart').doc(currentUserId)
      .collection('items').get();
    const countEl = document.getElementById('cart-count');
    if (countEl) countEl.textContent = snap.size;
  } catch (err) {
    console.error('Cart count error:', err);
  }
}
// INIT
auth.onAuthStateChanged(function(user) {
  if (user) {
    currentUserId = user.uid;
    loadProducts();
  }
});