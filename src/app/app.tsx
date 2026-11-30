import { Routes, Route } from 'react-router-dom';
import AdminPage from '../pages/AdminPage/AdminPage';
import FilesPage from '../pages/FilesPage/FilesPage';
import LoginPage from '../pages/LoginPage/LoginPage';
import { auth, storage } from '../firebase';

const App = () => (
  <Routes>
    <Route path="/" element={<LoginPage auth={auth} />} />
    <Route
      path="/FilesPage"
      element={<FilesPage auth={auth} storage={storage} />}
    />
    <Route
      path="/AdminPage"
      element={<AdminPage auth={auth} storage={storage} />}
    />
  </Routes>
);

export default App;
