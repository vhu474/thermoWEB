import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AdminPage from '../pages/AdminPage/AdminPage';
import DevicesPage from '../pages/DevicesPage/DevicesPage';
import LoginPage from '../pages/LoginPage/LoginPage';
import { auth, storage } from '../firebase';

/** Sends an old address to its new one, keeping the query string, so
 *  bookmarked chart links (which hold the plot settings) still work. */
const Moved = ({ to }: { to: string }) => {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
};

const App = () => (
  <Routes>
    <Route path="/" element={<LoginPage auth={auth} />} />
    <Route
      path="/devices"
      element={<DevicesPage auth={auth} storage={storage} />}
    />
    <Route
      path="/admin"
      element={<AdminPage auth={auth} storage={storage} />}
    />

    {/* Addresses used before the pages were renamed. */}
    <Route path="/FilesPage" element={<Moved to="/devices" />} />
    <Route path="/booths" element={<Moved to="/devices" />} />
    <Route path="/AdminPage" element={<Moved to="/admin" />} />

    {/* Anything else goes to sign-in rather than a blank page. */}
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default App;
