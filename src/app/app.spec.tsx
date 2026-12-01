import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import App from './app';

vi.mock('../firebase', () => ({ auth: {}, storage: {} }));

// The pages show where they are, so the tests can check the routing alone.
const Where = ({ page }: { page: string }) => {
  const { pathname, search } = useLocation();
  return <p>{`${page} ${pathname}${search}`}</p>;
};
vi.mock('../pages/LoginPage/LoginPage', () => ({
  default: () => <Where page="login" />,
}));
vi.mock('../pages/BoothsPage/BoothsPage', () => ({
  default: () => <Where page="booths" />,
}));
vi.mock('../pages/AdminPage/AdminPage', () => ({
  default: () => <Where page="admin" />,
}));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );

it.each([
  ['/', 'login /'],
  ['/booths?booth=a.json', 'booths /booths?booth=a.json'],
  ['/admin', 'admin /admin'],
])('shows the page for %s', (path, shown) => {
  renderAt(path);
  expect(screen.getByText(shown)).toBeTruthy();
});

it('sends old chart links to the new address, keeping their settings', () => {
  renderAt('/FilesPage?booth=a.json&field=Temperature&temperature.ymax=80');
  expect(
    screen.getByText(
      'booths /booths?booth=a.json&field=Temperature&temperature.ymax=80'
    )
  ).toBeTruthy();
});

it('sends the old admin address to the new one', () => {
  renderAt('/AdminPage');
  expect(screen.getByText('admin /admin')).toBeTruthy();
});

it('sends unknown addresses to sign-in instead of a blank page', () => {
  renderAt('/nowhere');
  expect(screen.getByText('login /')).toBeTruthy();
});
