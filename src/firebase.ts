import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';

// Firebase web config. These values identify the project to the client and
// are public by design; access is controlled by Firebase Auth and the
// security rules, not by keeping this secret.
const firebaseConfig = {
  apiKey: 'AIzaSyCgCuK4k7Otj_jzBvLWpTlPWXLc_E2h5f4',
  authDomain: 'thermoweb-d52d3.web.app',
  projectId: 'thermoweb-d52d3',
  storageBucket: 'thermoweb-d52d3.appspot.com',
  messagingSenderId: '939202662032',
  appId: '1:939202662032:web:7efd84262ae7280fd89215',
  measurementId: 'G-8K4S1TE9SY',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const storage = getStorage(app);
