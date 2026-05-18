// firebase-config.js
  const firebaseConfig = {
    apiKey: "AIzaSyDoRstKmP_klPmL39CV62sxqEWjiF7EeM4",
    authDomain: "e-commerce-7e277.firebaseapp.com",
    projectId: "e-commerce-7e277",
    storageBucket: "e-commerce-7e277.firebasestorage.app",
    messagingSenderId: "402752351692",
    appId: "1:402752351692:web:13ddc452d7469481eb4169",
    measurementId: "G-ZKVT4RYKZP"
  };
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db   = firebase.firestore();