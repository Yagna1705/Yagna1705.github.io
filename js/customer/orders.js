// customer/orders.js — order history and bill viewing
let currentUserId = null;
let viewedOrder   = null;
// LOAD ORDERS
async function loadOrders() {
  const container = document.getElementById('orders-list');
  container.innerHTML = '<p class="loading">Loading orders...</p>';
  try {
    // no orderBy — avoids composite index requirement
    const snap = await db.collection('orders')
      .where('userId', '==', currentUserId)
      .get();
    if (snap.empty) {
      container.innerHTML =
        '<p class="loading">No orders yet. <a href="shop.html">Start shopping!</a></p>';
      return;
    }
    // sort client-side newest first
    const orders = snap.docs.map(function(doc) {
      return { id: doc.id, ...doc.data() };
    }).sort(function(a, b) {
      const aTime = a.createdAt ? a.createdAt.toMillis() : 0;
      const bTime = b.createdAt ? b.createdAt.toMillis() : 0;
      return bTime - aTime;
    });
    container.innerHTML = orders.map(function(order) {
      const date = order.createdAt
        ? new Date(order.createdAt.toDate()).toLocaleString()
        : '—';
      const paymentClass = order.paymentMethod || 'cash';
      return '<div class="order-card">' +
        '<div class="order-header">' +
          '<div>' +
            '<p class="order-bill-num">&#128196; ' + (order.billNumber || order.id) + '</p>' +
            '<p class="order-date">' + date + '</p>' +
          '</div>' +
          '<div class="order-meta">' +
            '<span class="order-payment ' + paymentClass + '">' +
              paymentClass.toUpperCase() +
            '</span>' +
            '<span class="order-total">&#8377;' + (order.total || 0).toFixed(2) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="order-items-preview">' +
          (order.items || []).slice(0, 3).map(function(item) {
            return '<span class="order-item-chip">' + item.name + ' &times;' + item.quantity + '</span>';
          }).join('') +
          (order.items && order.items.length > 3
            ? '<span class="order-item-chip more">+' + (order.items.length - 3) + ' more</span>'
            : '') +
        '</div>' +
        '<button class="btn-secondary view-bill-btn" data-id="' + order.id + '">View Bill</button>' +
      '</div>';
    }).join('');
    // attach listeners after rendering
    document.querySelectorAll('.view-bill-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        viewBill(this.getAttribute('data-id'));
      });
    });
  } catch (err) {
    container.innerHTML = '<p class="loading">Error loading orders: ' + err.message + '</p>';
    console.error('Orders error:', err);
  }
}
// VIEW BILL
async function viewBill(orderId) {
  try {
    const doc = await db.collection('orders').doc(orderId).get();
    if (!doc.exists) {
      alert('Order not found.');
      return;
    }
    viewedOrder = { id: doc.id, ...doc.data() };
    document.getElementById('bill-view-content').innerHTML = buildBillHTML(viewedOrder);
    document.getElementById('bill-view-modal').classList.remove('hidden');
  } catch (err) {
    alert('Error loading bill: ' + err.message);
  }
}
function buildBillHTML(order) {
  const date = order.createdAt
    ? new Date(order.createdAt.toDate()).toLocaleString()
    : new Date().toLocaleString();
  return '<div class="bill">' +
    '<p class="bill-num">Bill No: <strong>' + (order.billNumber || order.id) + '</strong></p>' +
    '<p class="bill-date">Date: ' + date + '</p>' +
    '<p class="bill-payment">Payment: ' + (order.paymentMethod || '').toUpperCase() + '</p>' +
    '<table class="bill-table">' +
      '<thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead>' +
      '<tbody>' +
        (order.items || []).map(function(item) {
          return '<tr>' +
            '<td>' + item.name + '</td>' +
            '<td>' + item.quantity + '</td>' +
            '<td>&#8377;' + item.price + '</td>' +
            '<td>&#8377;' + (item.price * item.quantity).toFixed(2) + '</td>' +
          '</tr>';
        }).join('') +
      '</tbody>' +
      '<tfoot><tr>' +
        '<td colspan="3"><strong>Total</strong></td>' +
        '<td><strong>&#8377;' + (order.total || 0).toFixed(2) + '</strong></td>' +
      '</tr></tfoot>' +
    '</table>' +
  '</div>';
}
function closeBillView() {
  document.getElementById('bill-view-modal').classList.add('hidden');
  viewedOrder = null;
}
function printViewedBill() {
  if (!viewedOrder) return;
  const content = document.getElementById('bill-view-content').innerHTML;
  const win     = window.open('', '_blank');
  win.document.write(
    '<html><head><title>Bill</title>' +
    '<style>body{font-family:monospace;padding:2rem;}' +
    'table{width:100%;border-collapse:collapse;}' +
    'th,td{border:1px solid #ccc;padding:8px;text-align:left;}</style>' +
    '</head><body>' + content + '</body></html>'
  );
  win.document.close();
  win.print();
}
// CART COUNT BADGE
async function updateCartCount() {
  if (!currentUserId) return;
  try {
    const snap = await db.collection('cart').doc(currentUserId)
      .collection('items').get();
    const el = document.getElementById('cart-count');
    if (el) el.textContent = snap.size;
  } catch (err) {
    console.error('Cart count error:', err);
  }
}
// INIT
auth.onAuthStateChanged(function(user) {
  if (user) {
    currentUserId = user.uid;
    loadOrders();
    updateCartCount();
  }
});