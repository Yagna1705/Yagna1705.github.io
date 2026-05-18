// admin/reports.js — customer, inventory, sales reports
let activeReport          = 'customer';
let activeCustomerReport  = 'all';
let activeInventoryReport = 'all';
let activeSalesReport     = 'all';
// TAB SWITCHING
function showReport(type) {
  activeReport = type;
  document.querySelectorAll('.report-section').forEach(function(el) {
    el.classList.add('hidden');
  });
  document.querySelectorAll('.report-tabs .tab-btn').forEach(function(btn) {
    btn.classList.remove('active');
  });
  document.getElementById('report-' + type).classList.remove('hidden');
  event.target.classList.add('active');
  // hide only the date inputs for inventory — keep Generate button visible
  const dateInputs = document.getElementById('date-inputs');
  if (dateInputs) {
    dateInputs.style.display = (type === 'inventory') ? 'none' : 'flex';
  }
}
function setCustomerReport(type)  { activeCustomerReport  = type; setSubTab(event.target); }
function setInventoryReport(type) { activeInventoryReport = type; setSubTab(event.target); }
function setSalesReport(type)     { activeSalesReport     = type; setSubTab(event.target); }
function setSubTab(btn) {
  btn.closest('.report-sub-tabs').querySelectorAll('.sub-tab').forEach(function(b) {
    b.classList.remove('active');
  });
  btn.classList.add('active');
}
// GENERATE
async function runReport() {
  const fromDate = document.getElementById('from-date').value;
  const toDate   = document.getElementById('to-date').value;
  if (activeReport === 'customer')  await runCustomerReport(fromDate, toDate);
  if (activeReport === 'inventory') await runInventoryReport();
  if (activeReport === 'sales')     await runSalesReport(fromDate, toDate);
}
// CUSTOMER REPORTS
async function runCustomerReport(fromDate, toDate) {
  const head = document.getElementById('customer-report-head');
  const body = document.getElementById('customer-report-body');
  body.innerHTML = '<tr><td class="loading">Loading...</td></tr>';
  try {
    // fetch all orders, filter by date client-side
    const snap = await db.collection('orders').get();
    let orders  = snap.docs.map(function(doc) { return doc.data(); });
    if (fromDate) {
      const from = new Date(fromDate);
      orders = orders.filter(function(o) {
        return o.createdAt && o.createdAt.toDate() >= from;
      });
    }
    if (toDate) {
      const to = new Date(toDate + 'T23:59:59');
      orders = orders.filter(function(o) {
        return o.createdAt && o.createdAt.toDate() <= to;
      });
    }
    // group by customer
    const customerMap = {};
    orders.forEach(function(o) {
      const key = o.userId || 'unknown';
      if (!customerMap[key]) {
        customerMap[key] = {
          email:       o.userEmail || o.userId || '—',
          totalSpend:  0,
          orderCount:  0,
          cashSpend:   0,
          creditSpend: 0
        };
      }
      customerMap[key].totalSpend  += o.total || 0;
      customerMap[key].orderCount  += 1;
      if (o.paymentMethod === 'cash')   customerMap[key].cashSpend   += o.total || 0;
      if (o.paymentMethod === 'credit') customerMap[key].creditSpend += o.total || 0;
    });
    let rows = Object.values(customerMap).sort(function(a, b) {
      return b.totalSpend - a.totalSpend;
    });
    if (activeCustomerReport === 'top10')  rows = rows.slice(0, 10);
    if (activeCustomerReport === 'cash')   rows = rows.filter(function(r) { return r.cashSpend > 0; });
    if (activeCustomerReport === 'credit') rows = rows.filter(function(r) { return r.creditSpend > 0; });
    head.innerHTML = '<tr><th>Email</th><th>Orders</th><th>Total Spend</th><th>Cash</th><th>Credit</th></tr>';
    if (rows.length === 0) {
      body.innerHTML = '<tr><td colspan="5" class="loading">No data found.</td></tr>';
      return;
    }
    body.innerHTML = rows.map(function(r) {
      return '<tr>' +
        '<td>' + r.email + '</td>' +
        '<td>' + r.orderCount + '</td>' +
        '<td>&#8377;' + r.totalSpend.toFixed(2) + '</td>' +
        '<td>&#8377;' + r.cashSpend.toFixed(2)   + '</td>' +
        '<td>&#8377;' + r.creditSpend.toFixed(2) + '</td>' +
      '</tr>';
    }).join('');
  } catch (err) {
    body.innerHTML = '<tr><td colspan="5" class="loading">Error: ' + err.message + '</td></tr>';
    console.error('Customer report error:', err);
  }
}
// INVENTORY REPORT
async function runInventoryReport() {
  const head = document.getElementById('inventory-report-head');
  const body = document.getElementById('inventory-report-body');
  body.innerHTML = '<tr><td class="loading">Loading...</td></tr>';
  try {
    // fetch all active products, filter client-side — avoids composite index
    const snap = await db.collection('products')
      .where('deleted', '==', false)
      .get();
    let products = snap.docs.map(function(doc) {
      return { id: doc.id, ...doc.data() };
    });
    if (activeInventoryReport === 'high') {
      products = products.filter(function(p) { return p.stock > 100; });
    }
    if (activeInventoryReport === 'low') {
      products = products.filter(function(p) { return p.stock < 15; });
    }
    if (activeInventoryReport === 'category') {
      products.sort(function(a, b) {
        return (a.category || '').localeCompare(b.category || '');
      });
    } else {
      products.sort(function(a, b) { return b.stock - a.stock; });
    }
    head.innerHTML = '<tr><th>Name</th><th>Category</th><th>Stock</th><th>Price</th><th>Status</th></tr>';
    if (products.length === 0) {
      body.innerHTML = '<tr><td colspan="5" class="loading">No products found.</td></tr>';
      return;
    }
    body.innerHTML = products.map(function(p) {
      const status = p.stock < 15
        ? '<span style="color:red;font-weight:600;">Low</span>'
        : p.stock > 100
          ? '<span style="color:green;font-weight:600;">High</span>'
          : '<span style="color:#888;">Normal</span>';
      return '<tr>' +
        '<td>' + p.name + '</td>' +
        '<td>' + (p.category || '—') + '</td>' +
        '<td>' + p.stock + '</td>' +
        '<td>&#8377;' + p.price + '</td>' +
        '<td>' + status + '</td>' +
      '</tr>';
    }).join('');
  } catch (err) {
    body.innerHTML = '<tr><td colspan="5" class="loading">Error: ' + err.message + '</td></tr>';
    console.error('Inventory report error:', err);
  }
}
// SALES REPORT
async function runSalesReport(fromDate, toDate) {
  const head = document.getElementById('sales-report-head');
  const body = document.getElementById('sales-report-body');
  body.innerHTML = '<tr><td class="loading">Loading...</td></tr>';
  try {
    const snap = await db.collection('orders').get();
    let orders  = snap.docs.map(function(doc) { return doc.data(); });
    // date filter client-side
    if (fromDate) {
      const from = new Date(fromDate);
      orders = orders.filter(function(o) {
        return o.createdAt && o.createdAt.toDate() >= from;
      });
    }
    if (toDate) {
      const to = new Date(toDate + 'T23:59:59');
      orders = orders.filter(function(o) {
        return o.createdAt && o.createdAt.toDate() <= to;
      });
    }
    // payment method filter
    if (activeSalesReport === 'cash') {
      orders = orders.filter(function(o) { return o.paymentMethod === 'cash'; });
    }
    if (activeSalesReport === 'credit') {
      orders = orders.filter(function(o) { return o.paymentMethod === 'credit'; });
    }
    // item-level aggregation
    const itemMap = {};
    orders.forEach(function(order) {
      (order.items || []).forEach(function(item) {
        const key = item.name;
        if (!itemMap[key]) {
          itemMap[key] = {
            name:     item.name,
            category: item.category || '—',
            qty:      0,
            revenue:  0
          };
        }
        itemMap[key].qty     += item.quantity;
        itemMap[key].revenue += item.price * item.quantity;
      });
    });
    const items = Object.values(itemMap).sort(function(a, b) {
      return b.qty - a.qty;
    });
    // top 10 / bottom 10
    if (activeSalesReport === 'top10' || activeSalesReport === 'bottom10') {
      const list = activeSalesReport === 'top10'
        ? items.slice(0, 10)
        : items.slice(-10).reverse();
      head.innerHTML = '<tr><th>Product</th><th>Category</th><th>Qty Sold</th><th>Revenue</th></tr>';
      body.innerHTML = list.length === 0
        ? '<tr><td colspan="4" class="loading">No data.</td></tr>'
        : list.map(function(i) {
            return '<tr>' +
              '<td>' + i.name + '</td>' +
              '<td>' + i.category + '</td>' +
              '<td>' + i.qty + '</td>' +
              '<td>&#8377;' + i.revenue.toFixed(2) + '</td>' +
            '</tr>';
          }).join('');
      return;
    }
    // category breakdown
    if (activeSalesReport === 'category') {
      const catMap = {};
      orders.forEach(function(order) {
        (order.items || []).forEach(function(item) {
          const cat = item.category || 'Uncategorised';
          if (!catMap[cat]) catMap[cat] = { revenue: 0, qty: 0 };
          catMap[cat].revenue += item.price * item.quantity;
          catMap[cat].qty     += item.quantity;
        });
      });
      head.innerHTML = '<tr><th>Category</th><th>Items Sold</th><th>Revenue</th></tr>';
      const cats = Object.entries(catMap);
      body.innerHTML = cats.length === 0
        ? '<tr><td colspan="3" class="loading">No data.</td></tr>'
        : cats.map(function(e) {
            return '<tr>' +
              '<td>' + e[0] + '</td>' +
              '<td>' + e[1].qty + '</td>' +
              '<td>&#8377;' + e[1].revenue.toFixed(2) + '</td>' +
            '</tr>';
          }).join('');
      return;
    }
    // all sales — one row per order
    head.innerHTML = '<tr><th>Bill No.</th><th>Customer</th><th>Total</th><th>Payment</th><th>Date</th></tr>';
    body.innerHTML = orders.length === 0
      ? '<tr><td colspan="5" class="loading">No orders found.</td></tr>'
      : orders
          .sort(function(a, b) {
            const aTime = a.createdAt ? a.createdAt.toMillis() : 0;
            const bTime = b.createdAt ? b.createdAt.toMillis() : 0;
            return bTime - aTime;
          })
          .map(function(o) {
            const date = o.createdAt
              ? new Date(o.createdAt.toDate()).toLocaleDateString()
              : '—';
            return '<tr>' +
              '<td>' + (o.billNumber || '—') + '</td>' +
              '<td>' + (o.userEmail  || '—') + '</td>' +
              '<td>&#8377;' + (o.total || 0).toFixed(2) + '</td>' +
              '<td>' + (o.paymentMethod || '—') + '</td>' +
              '<td>' + date + '</td>' +
            '</tr>';
          }).join('');
  } catch (err) {
    body.innerHTML = '<tr><td colspan="5" class="loading">Error: ' + err.message + '</td></tr>';
    console.error('Sales report error:', err);
  }
}