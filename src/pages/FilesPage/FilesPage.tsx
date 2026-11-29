import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Auth, signOut, onAuthStateChanged } from 'firebase/auth';
import { FirebaseStorage } from 'firebase/storage';
import { useAuthState } from 'react-firebase-hooks/auth';
import { Grid } from '@mui/material';
import IconButton from '@mui/material/IconButton';
import DownloadIcon from '@mui/icons-material/Download';
import FolderIcon from '@mui/icons-material/Folder';
import LogoutIcon from '@mui/icons-material/Logout';
import PersonIcon from '@mui/icons-material/Person';
import '../../styles/body.css';
import './FilesPage.css';
import {
  FolderListing,
  formatSize,
  isAccessDenied,
  listFolder,
  parentFolder,
} from '../../storage/files';

// Google sign-ins have a profile photo; email sign-ins don't, so they get a
// default icon of the same size.
const UserPhoto = ({ photoURL }: { photoURL?: string | null }) =>
  photoURL ? (
    <img src={photoURL} referrerPolicy="no-referrer" alt="" />
  ) : (
    <div className="photoDefault" aria-hidden="true">
      <PersonIcon />
    </div>
  );

const alternatingColours = ['#e7e7e7', '#fbfcff'];

const Row = ({ index, children }: { index: number; children: ReactNode }) => (
  <Grid
    container
    className="grid"
    alignContent="center"
    sx={{ backgroundColor: alternatingColours[index % 2] }}
  >
    {children}
  </Grid>
);

const formatDate = (date: Date) =>
  date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; listing: FolderListing }
  | { kind: 'denied' }
  | { kind: 'error' };

const FilesPage = (props: { auth: Auth; storage: FirebaseStorage }) => {
  const navigate = useNavigate();
  const [user] = useAuthState(props.auth);
  const [path, setPath] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const handleSignOut = async () => {
    await signOut(props.auth);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(props.auth, (currentUser) => {
      if (!currentUser) {
        navigate('/');
      }
    });
    return unsubscribe;
  }, [props.auth, navigate]);

  // Load the open folder once signed in, and again on retry.
  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let current = true;
    setStatus({ kind: 'loading' });
    listFolder(props.storage, path)
      .then((listing) => current && setStatus({ kind: 'ready', listing }))
      .catch((error) => {
        if (!current) return;
        if (isAccessDenied(error)) {
          setStatus({ kind: 'denied' });
        } else {
          console.error('Could not list files', error);
          setStatus({ kind: 'error' });
        }
      });
    return () => {
      current = false;
    };
  }, [uid, props.storage, path, attempt]);

  const message = (text: ReactNode) => (
    <Row index={0}>
      <Grid item xs={12}>
        <div className="header1" role="status">
          {text}
        </div>
      </Grid>
    </Row>
  );

  const renderListing = (listing: FolderListing) => {
    const rows: ReactNode[] = [];

    if (path) {
      rows.push(
        <Row index={rows.length} key="..">
          <Grid item xs={12}>
            <button
              type="button"
              className="header1 rowButton"
              onClick={() => setPath(parentFolder(path))}
            >
              <FolderIcon fontSize="small" /> .. (up to{' '}
              {parentFolder(path) || 'top level'})
            </button>
          </Grid>
        </Row>
      );
    }

    for (const folder of listing.folders) {
      rows.push(
        <Row index={rows.length} key={`folder:${folder.path}`}>
          <Grid item xs={12}>
            <button
              type="button"
              className="header1 rowButton"
              onClick={() => setPath(folder.path)}
            >
              <FolderIcon fontSize="small" /> {folder.name}
            </button>
          </Grid>
        </Row>
      );
    }

    for (const file of listing.files) {
      rows.push(
        <Row index={rows.length} key={`file:${file.name}`}>
          <Grid item xs={6}>
            <div className="header1 fileName">{file.name}</div>
          </Grid>
          <Grid item xs={2}>
            <div className="header1">{formatSize(file.size)}</div>
          </Grid>
          <Grid item xs={3}>
            <div className="header1">{formatDate(file.updated)}</div>
          </Grid>
          <Grid item xs={1} container justifyContent="center">
            <IconButton
              aria-label={`Download ${file.name}`}
              href={file.url}
              target="_blank"
              rel="noreferrer"
            >
              <DownloadIcon />
            </IconButton>
          </Grid>
        </Row>
      );
    }

    return rows.length
      ? rows
      : message(path ? 'This folder is empty.' : 'There are no files yet.');
  };

  return (
    <div className="mainDiv">
      <Grid
        className="grid"
        container
        alignContent="center"
        sx={{ backgroundColor: alternatingColours[1] }}
      >
        <Grid item xs={11} container alignContent="center">
          <div className="container">
            <div className="photo">
              <UserPhoto photoURL={user?.photoURL} />
            </div>
            <div className="text">
              <div className="header1">
                {user?.displayName}
                <br />
                {user?.email}
              </div>
            </div>
          </div>
        </Grid>
        <Grid
          item
          xs={1}
          container
          justifyContent="center"
          alignContent="center"
        >
          <IconButton aria-label="Sign out" onClick={handleSignOut}>
            <LogoutIcon fontSize="large" />
          </IconButton>
        </Grid>
      </Grid>

      {status.kind === 'loading' && message('Loading files…')}
      {status.kind === 'denied' &&
        message(
          'Your account doesn’t have access to these files. Only @thermoflo.co.nz accounts can view them.'
        )}
      {status.kind === 'error' &&
        message(
          <>
            Couldn’t load the files.{' '}
            <button
              type="button"
              className="linkButton"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Try again
            </button>
          </>
        )}
      {status.kind === 'ready' && renderListing(status.listing)}
    </div>
  );
};

export default FilesPage;
