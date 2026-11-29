// eslint-disable-next-line @typescript-eslint/no-unused-vars
import styles from './app.module.css';
import { Routes, Route } from 'react-router-dom';
import HomePage from '../pages/HomePage/HomePage';
import FilesPage from '../pages/FilesPage/FilesPage';
import LoginPage from '../pages/LoginPage/LoginPage';
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getStorage, ref, uploadBytes } from 'firebase/storage';
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: 'AIzaSyCgCuK4k7Otj_jzBvLWpTlPWXLc_E2h5f4',
  authDomain: 'thermoweb-d52d3.web.app',
  projectId: 'thermoweb-d52d3',
  storageBucket: 'thermoweb-d52d3.appspot.com',
  messagingSenderId: '939202662032',
  appId: '1:939202662032:web:7efd84262ae7280fd89215',
  measurementId: 'G-8K4S1TE9SY',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const storage = getStorage();
const storageRef = ref(storage, 'file.json');

export const auth = getAuth(app);
const App = () => (
  <Routes>
    <Route path="/" element={<HomePage auth={auth} />} />
    <Route path="/FilesPage" element={<FilesPage auth={auth} />} />
    <Route path="/LoginPage" element={<LoginPage />} />
  </Routes>
);

export default App;
