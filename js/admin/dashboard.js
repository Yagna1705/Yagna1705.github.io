// admin/dashboard.js — loads summary stats for the dashboard
async function loadDashboard() {
  try {
    // total products (not deleted)
    const productsSnap = await db.collection('products')
      .where('deleted', '==', false).get();
    document.getElementById('total-products').textContent = productsSnap.size;
    // total customers
    const customersSnap = await db.collection('users')
      .where('role', '==', 'customer').get();
    document.getElementById('total-customers').textContent = customersSnap.size;
    // total orders and revenue
    const ordersSnap = await db.collection('orders').get();
    let revenue = 0;
    ordersSnap.forEach(function(doc) {
      revenue += doc.data().total || 0;
    });
    document.getElementById('total-orders').textContent   = ordersSnap.size;
    document.getElementById('total-revenue').textContent  = '₹' + revenue.toFixed(2);
  } catch (err) {
    console.error('Dashboard error:', err);
  }
}
// wait for auth then load
auth.onAuthStateChanged(function(user) {
  if (user) loadDashboard();
});