// eslint-disable-next-line @typescript-eslint/no-unused-vars
import styles from './app.module.css';
import { Routes, Route } from 'react-router-dom';
import HomePage from '../pages/HomePage/HomePage';
import ListPage from '../pages/ListPage/ListPage';
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getStorage, ref, uploadBytes } from 'firebase/storage';
import firebaseConfig from '../../firebaseConfig';
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional

// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
const App = () => (
  <Routes>
    <Route path="/" element={<HomePage auth={auth} />} />
    <Route path="/ListPage" element={<ListPage auth={auth} />} />
  </Routes>
);

export default App;
