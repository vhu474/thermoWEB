import { Routes, Route } from 'react-router-dom';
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
  </Routes>
);

export default App;
