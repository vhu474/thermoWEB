import React from 'react';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Auth, signOut, onAuthStateChanged } from 'firebase/auth';
import { Button, Card, Grid } from '@mui/material';
import './ListPage.css';
import { unfilledForm } from '../../components/Form';
import 'firebase/auth';
import firebaseConfig from '../../../firebaseConfig';
import { getStorage, ref, uploadBytes } from 'firebase/storage';
import { initializeApp } from 'firebase/app';

const app = initializeApp(firebaseConfig);
const storage = getStorage();
const storageRef = ref(storage, 'file.json');

const alternatingColours = ['#e7e7e7', '#fbfcff'];

const ListPage = (props: { auth: Auth }) => {
  const navigate = useNavigate();
  const [blob, setBlob] = useState<Blob>(new Blob());

  const handleSignOut = async () => {
    await signOut(props.auth);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(props.auth, (currentUser) => {
      if (!currentUser) {
        navigate('/');
      }
    });
  });

  const handlePrint = () => {
    console.log(props.auth.currentUser);
  };

  const handleUpload = async () => {
    const uploadFile = ['#asdf', '#asdf'];
    const jsonString = JSON.stringify(uploadFile);
    const blob = new Blob([jsonString], { type: 'application/json' });
    uploadBytes(storageRef, blob)
      .then((snapshot) => {
        console.log('Uploaded a blob or file!', snapshot);
      })
      .catch((error) => {
        console.error('Upload failed', error);
      });
  };

  return (
    <div className="mainDiv">
      <Grid
        className="grid"
        container
        alignContent={'center'}
        justifyContent={'center'}
        sx={{
          backgroundColor: alternatingColours[1 % 2],
        }}
      >
        <Grid item xs={6} container alignContent={'center'}>
          <div className="container">
            <div className="photo">
              <img src={props.auth.currentUser?.photoURL as string} />
            </div>
            <div className="text">
              <div className="header1">
                {props.auth.currentUser?.displayName}
                <br />
                {props.auth.currentUser?.email}
              </div>
            </div>
          </div>
        </Grid>
        <Grid
          item
          xs={6}
          container
          justifyContent={'flex-end'}
          alignContent={'center'}
        >
          <Button
            style={{
              borderRadius: 10,
            }}
            variant="outlined"
            onClick={() => handleSignOut()}
          >
            <div>Log Out</div>
          </Button>
        </Grid>
      </Grid>
      {Object.entries(unfilledForm).map(([key, value], index) => (
        <Grid
          container
          className="grid"
          alignContent={'center'}
          justifyContent={'center'}
          sx={{
            backgroundColor: alternatingColours[index % 2],
          }}
          item
          key={index}
        >
          <Grid item xs={6}>
            <div className="header1">{key}</div>
          </Grid>
          <Grid item xs={6}>
            <div className="header1">{value}</div>
          </Grid>
        </Grid>
      ))}
      <Grid
        className="grid"
        container
        alignContent={'center'}
        justifyContent={'center'}
        sx={{
          backgroundColor: alternatingColours[2 % 2],
        }}
      >
        <Grid item xs={6} container alignContent={'center'}>
          <div className="container"> </div>
        </Grid>
        <Grid
          item
          xs={6}
          container
          justifyContent={'flex-end'}
          alignContent={'center'}
        >
          <Button
            style={{
              borderRadius: 10,
            }}
            variant="contained"
            onClick={() => handleUpload()}
          >
            <div>Upload</div>
          </Button>
        </Grid>
      </Grid>
    </div>
  );
};

export default ListPage;
