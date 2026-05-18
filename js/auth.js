// auth.js 
function showTab(tab) {
  document.querySelectorAll('.tab-content').forEach(function(el) {
    el.classList.add('hidden');
  });
  document.querySelectorAll('.tab-btn').forEach(function(btn) {
    btn.classList.remove('active');
  });
  document.getElementById('tab-' + tab).classList.remove('hidden');
  event.target.classList.add('active');
  clearMessage();
}
// MESSAGES
function showMessage(text, isError) {
  const el = document.getElementById('auth-message');
  if (!el) return;
  el.textContent = text;
  el.className = isError ? 'auth-message error' : 'auth-message success';
}
function clearMessage() {
  const el = document.getElementById('auth-message');
  if (el) { el.textContent = ''; el.className = ''; }
}
// ROLE-BASED REDIRECT
async function redirectByRole(uid) {
  const doc = await db.collection('users').doc(uid).get();
  const role = doc.data().role;
  if (role === 'admin') {
    window.location.href = '/admin/dashboard.html';
  } else {
    window.location.href = '/customer/shop.html';
  }
}
// EMAIL/PASSWORD LOGIN
async function loginWithEmail() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) {
    showMessage('Please fill in all fields.', true);
    return;
  }
  try {
    const result = await auth.signInWithEmailAndPassword(email, password);
    await redirectByRole(result.user.uid);
  } catch (err) {
    showMessage(err.message, true);
  }
}
// GOOGLE LOGIN
async function loginWithGoogle() {
  const provider = new firebase.auth.GoogleAuthProvider();
  try {
    const result = await auth.signInWithPopup(provider);
    const uid    = result.user.uid;
    // create user doc if first time
    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists) {
      await db.collection('users').doc(uid).set({
        name:        result.user.displayName || '',
        email:       result.user.email,
        role:        'customer',
        creditLimit: 1000,
        creditUsed:  0,
        createdAt:   firebase.firestore.FieldValue.serverTimestamp()
      });
    }
    await redirectByRole(uid);
  } catch (err) {
    showMessage(err.message, true);
  }
}
// SIGN UP
async function signUp() {
  const name     = document.getElementById('signup-name').value.trim();
  const email    = document.getElementById('signup-email').value.trim();
  const password = document.getElementById('signup-password').value;
  const confirm  = document.getElementById('signup-confirm').value;
  // validations
  if (!name || !email || !password || !confirm) {
    showMessage('Please fill in all fields.', true);
    return;
  }
  if (password.length < 6) {
    showMessage('Password must be at least 6 characters.', true);
    return;
  }
  if (password !== confirm) {
    showMessage('Passwords do not match.', true);
    return;
  }
  try {
    const result = await auth.createUserWithEmailAndPassword(email, password);
    const uid    = result.user.uid;
    // create user document in Firestore
    await db.collection('users').doc(uid).set({
      name:        name,
      email:       email,
      role:        'customer',
      creditLimit: 1000,
      creditUsed:  0,
      createdAt:   firebase.firestore.FieldValue.serverTimestamp()
    });
    showMessage('Account created! Redirecting...', false);
    setTimeout(function() {
      window.location.href = '/customer/shop.html';
    }, 1000);
  } catch (err) {
    showMessage(err.message, true);
  }
}
// RESET PASSWORD
async function resetPassword() {
  const email = document.getElementById('reset-email').value.trim();
  if (!email) {
    showMessage('Please enter your email.', true);
    return;
  }
  try {
    await auth.sendPasswordResetEmail(email);
    showMessage('Reset email sent! Check your inbox.', false);
  } catch (err) {
    showMessage(err.message, true);
  }
}
// LOGOUT
async function logout() {
  await auth.signOut();
  window.location.href = '/index.html';
}
// AUTH GUARD
// Runs on every page except index.html
// If user is not logged in, sends them to login page
// If user is logged in, shows their email in the navbar
auth.onAuthStateChanged(async function(user) {
  const isAuthPage = window.location.pathname === '/' ||
                     window.location.pathname.includes('index.html');
  if (!user && !isAuthPage) {
    // not logged in on a protected page — redirect to login
    window.location.href = '/index.html';
    return;
  }
  if (user && !isAuthPage) {
    // show email in navbar
    const emailEl = document.getElementById('user-email') ||
                    document.getElementById('admin-email');
    if (emailEl) emailEl.textContent = user.email;
    // admin guard — if a customer tries to access admin pages
    const isAdminPage = window.location.pathname.includes('/admin/');
    if (isAdminPage) {
      const doc = await db.collection('users').doc(user.uid).get();
      if (!doc.exists || doc.data().role !== 'admin') {
        window.location.href = '/customer/shop.html';
      }
    }
  }
});