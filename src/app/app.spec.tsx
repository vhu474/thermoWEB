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
vi.mock('../pages/DevicesPage/DevicesPage', () => ({
  default: () => <Where page="devices" />,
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
  ['/devices?device=a.json', 'devices /devices?device=a.json'],
  ['/admin', 'admin /admin'],
])('shows the page for %s', (path, shown) => {
  renderAt(path);
  expect(screen.getByText(shown)).toBeTruthy();
});

it.each(['/FilesPage', '/booths'])(
  'sends old chart links from %s to the new address, keeping their settings',
  (path) => {
    renderAt(`${path}?booth=a.json&field=Temperature&temperature.ymax=80`);
    expect(
      screen.getByText(
        'devices /devices?booth=a.json&field=Temperature&temperature.ymax=80'
      )
    ).toBeTruthy();
  }
);

it('sends the old admin address to the new one', () => {
  renderAt('/AdminPage');
  expect(screen.getByText('admin /admin')).toBeTruthy();
});

it('sends unknown addresses to sign-in instead of a blank page', () => {
  renderAt('/nowhere');
  expect(screen.getByText('login /')).toBeTruthy();
});
