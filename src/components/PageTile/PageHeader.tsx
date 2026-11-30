// The header of the signed-in pages: the user's photo, their role and first
// name, and SIGN OUT. Styles are in pageTile.css.

import type { User } from 'firebase/auth';
import './pageTile.css';

/** Google photos come at 96px; ask for 192px so they stay sharp. */
export const sharpPhotoURL = (url: string) => url.replace(/=s\d+-c$/, '=s192-c');

/** "Jane Smith" → "Jane"; with no name, the part of the email before "@". */
export const firstName = (user: Pick<User, 'displayName' | 'email'>) =>
  user.displayName?.trim().split(/\s+/)[0] || user.email?.split('@')[0] || '';

// Google sign-ins have a photo; email sign-ins get their initial instead.
const UserIcon = ({ user }: { user: User }) =>
  user.photoURL ? (
    <img
      className="userIcon"
      src={sharpPhotoURL(user.photoURL)}
      referrerPolicy="no-referrer"
      alt=""
    />
  ) : (
    <div className="userIcon" aria-hidden="true">
      {firstName(user).charAt(0).toUpperCase()}
    </div>
  );

const PageHeader = (props: {
  user: User | null | undefined;
  roleLabel: string;
  onSignOut: () => void;
}) => (
  <header className="pageHeader">
    {props.user && <UserIcon user={props.user} />}
    <p className="userName">
      {props.roleLabel}
      <br />
      {props.user && firstName(props.user)}
    </p>
    <button
      type="button"
      className="button signOutButton"
      onClick={props.onSignOut}
    >
      SIGN OUT
    </button>
  </header>
);

export default PageHeader;
