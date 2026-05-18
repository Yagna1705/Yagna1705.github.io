// customer/cart.js — view cart, update qty, remove,
//                    checkout, payment, bill generation
let currentUserId = null;
let cartItems     = [];
let lastOrder     = null;
// LOAD CART
async function loadCart() {
  try {
    const snap = await db.collection('cart').doc(currentUserId)
      .collection('items').get();
    cartItems = snap.docs.map(function(doc) {
      return { id: doc.id, ...doc.data() };
    });
    renderCart();
    updateCartCount();
  } catch (err) {
    console.error('Load cart error:', err);
    document.getElementById('cart-items').innerHTML =
      '<p class="loading">Error loading cart: ' + err.message + '</p>';
  }
}
// RENDER CART
function renderCart() {
  const container = document.getElementById('cart-items');
  const summary   = document.getElementById('cart-summary');
  const empty     = document.getElementById('cart-empty');
  if (cartItems.length === 0) {
    container.innerHTML = '';
    summary.classList.add('hidden');
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  summary.classList.remove('hidden');
  container.innerHTML = cartItems.map(function(item) {
    const subtotal = (item.price * item.quantity).toFixed(2);
    return '<div class="cart-item">' +
      (item.imageUrl
        ? '<img src="' + item.imageUrl + '" onerror="this.style.display=\'none\'" class="cart-item-img">'
        : '') +
      '<div class="cart-item-info">' +
        '<h3>' + item.name + '</h3>' +
        '<p class="cart-item-price">&#8377;' + item.price + ' each</p>' +
      '</div>' +
      '<div class="cart-item-controls">' +
        '<button class="qty-btn" data-id="' + item.id + '" data-delta="-1">&#8722;</button>' +
        '<span class="qty-display">' + item.quantity + '</span>' +
        '<button class="qty-btn" data-id="' + item.id + '" data-delta="1">+</button>' +
      '</div>' +
      '<div class="cart-item-subtotal">&#8377;' + subtotal + '</div>' +
      '<button class="btn-remove" data-id="' + item.id + '">&#10005;</button>' +
    '</div>';
  }).join('');
  // attach listeners after rendering
  document.querySelectorAll('.qty-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      changeQty(this.getAttribute('data-id'), parseInt(this.getAttribute('data-delta')));
    });
  });
  document.querySelectorAll('.btn-remove').forEach(function(btn) {
    btn.addEventListener('click', function() {
      removeItem(this.getAttribute('data-id'));
    });
  });
  // update totals
  const total = cartItems.reduce(function(sum, item) {
    return sum + item.price * item.quantity;
  }, 0);
  document.getElementById('subtotal').innerHTML = '&#8377;' + total.toFixed(2);
  document.getElementById('total').innerHTML    = '&#8377;' + total.toFixed(2);
  updatePaymentInfo();
}
// QUANTITY CHANGE
async function changeQty(itemId, delta) {
  const item = cartItems.find(function(i) { return i.id === itemId; });
  if (!item) return;
  const newQty = item.quantity + delta;
  if (newQty < 1) return;
  if (newQty > item.stock) {
    alert('Cannot exceed available stock (' + item.stock + ').');
    return;
  }
  try {
    await db.collection('cart').doc(currentUserId)
      .collection('items').doc(itemId).update({ quantity: newQty });
    item.quantity = newQty;
    renderCart();
  } catch (err) {
    alert('Error updating quantity: ' + err.message);
  }
}
// REMOVE ITEM
async function removeItem(itemId) {
  try {
    await db.collection('cart').doc(currentUserId)
      .collection('items').doc(itemId).delete();
    cartItems = cartItems.filter(function(i) { return i.id !== itemId; });
    renderCart();
    updateCartCount();
  } catch (err) {
    alert('Error removing item: ' + err.message);
  }
}
// PAYMENT INFO
async function updatePaymentInfo() {
  const selected = document.querySelector('input[name="payment"]:checked');
  if (!selected) return;
  const method = selected.value;
  const infoEl = document.getElementById('credit-info');
  if (method === 'credit') {
    try {
      const userDoc = await db.collection('users').doc(currentUserId).get();
      if (!userDoc.exists) return;
      const data  = userDoc.data();
      const limit = data.creditLimit || 1000;
      const used  = data.creditUsed  || 0;
      const avail = limit - used;
      infoEl.classList.remove('hidden');
      infoEl.innerHTML = 'Credit limit: &#8377;' + limit +
        ' | Used: &#8377;' + used.toFixed(2) +
        ' | Available: &#8377;' + avail.toFixed(2);
    } catch (err) {
      console.error('Credit info error:', err);
    }
  } else {
    infoEl.classList.add('hidden');
  }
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
// CHECKOUT
async function checkout() {
  if (cartItems.length === 0) {
    alert('Your cart is empty.');
    return;
  }
  const selected = document.querySelector('input[name="payment"]:checked');
  if (!selected) {
    alert('Please select a payment method.');
    return;
  }
  const method = selected.value;
  const total  = cartItems.reduce(function(sum, i) {
    return sum + i.price * i.quantity;
  }, 0);
  // credit validation
  if (method === 'credit') {
    try {
      const userDoc = await db.collection('users').doc(currentUserId).get();
      if (!userDoc.exists) { alert('User not found.'); return; }
      const data  = userDoc.data();
      const avail = (data.creditLimit || 1000) - (data.creditUsed || 0);
      if (total > avail) {
        alert('Insufficient credit. Available: &#8377;' + avail.toFixed(2));
        return;
      }
    } catch (err) {
      alert('Error checking credit: ' + err.message);
      return;
    }
  }
  try {
    const user       = auth.currentUser;
    const billNumber = 'BILL-' + Date.now();
    // 1 — create order
    const orderRef = await db.collection('orders').add({
      userId:        currentUserId,
      userEmail:     user.email,
      items:         cartItems,
      total:         total,
      paymentMethod: method,
      billNumber:    billNumber,
      status:        'completed',
      createdAt:     firebase.firestore.FieldValue.serverTimestamp()
    });
    // 2 — create bill
    await db.collection('bills').add({
      orderId:       orderRef.id,
      userId:        currentUserId,
      userEmail:     user.email,
      items:         cartItems,
      total:         total,
      paymentMethod: method,
      billNumber:    billNumber,
      generatedAt:   firebase.firestore.FieldValue.serverTimestamp()
    });
    // 3 — batch: update stock + credit + clear cart
    const batch = db.batch();
    cartItems.forEach(function(item) {
      const productRef = db.collection('products').doc(item.id);
      batch.update(productRef, {
        stock: firebase.firestore.FieldValue.increment(-item.quantity)
      });
    });
    if (method === 'credit') {
      batch.update(db.collection('users').doc(currentUserId), {
        creditUsed: firebase.firestore.FieldValue.increment(total)
      });
    }
    cartItems.forEach(function(item) {
      const ref = db.collection('cart').doc(currentUserId)
        .collection('items').doc(item.id);
      batch.delete(ref);
    });
    await batch.commit();
    // 4 — show bill
    lastOrder = {
      billNumber:    billNumber,
      items:         cartItems.slice(),
      total:         total,
      paymentMethod: method
    };
    showBillModal(lastOrder);
    cartItems = [];
    updateCartCount();
  } catch (err) {
    alert('Checkout error: ' + err.message);
    console.error('Checkout error:', err);
  }
}
// BILL MODAL
function showBillModal(order) {
  document.getElementById('bill-content').innerHTML = buildBillHTML(order);
  document.getElementById('bill-modal').classList.remove('hidden');
}
function buildBillHTML(order) {
  const date = new Date().toLocaleString();
  return '<div class="bill">' +
    '<p class="bill-num">Bill No: <strong>' + order.billNumber + '</strong></p>' +
    '<p class="bill-date">Date: ' + date + '</p>' +
    '<p class="bill-payment">Payment: ' + order.paymentMethod.toUpperCase() + '</p>' +
    '<table class="bill-table">' +
      '<thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead>' +
      '<tbody>' +
        order.items.map(function(item) {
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
        '<td><strong>&#8377;' + order.total.toFixed(2) + '</strong></td>' +
      '</tr></tfoot>' +
    '</table>' +
  '</div>';
}
function closeBillModal() {
  document.getElementById('bill-modal').classList.add('hidden');
  // reload cart (should be empty now)
  loadCart();
}
function printBill() {
  const content = document.getElementById('bill-content').innerHTML;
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
// INIT
auth.onAuthStateChanged(function(user) {
  if (user) {
    currentUserId = user.uid;
    loadCart();
  }
});