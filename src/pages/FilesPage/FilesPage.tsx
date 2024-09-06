import React from 'react';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Auth, signOut, onAuthStateChanged } from 'firebase/auth';
import { Button, Card, Grid } from '@mui/material';
import './FilesPage.css';
import { unfilledForm } from '../../components/Form';
import 'firebase/auth';
import firebaseConfig from '../../../firebaseConfig';
import { getStorage, ref, listAll } from 'firebase/storage';
import { initializeApp } from 'firebase/app';
import Pagination from '@mui/material/Pagination';
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder';
import IconButton from '@mui/material/IconButton';
import LogoutIcon from '@mui/icons-material/Logout';
import { WidthFull } from '@mui/icons-material';

const app = initializeApp(firebaseConfig);
const storage = getStorage();
const storageRef = ref(storage);

const alternatingColours = ['#e7e7e7', '#fbfcff'];

const FilesPage = (props: { auth: Auth }) => {
  const navigate = useNavigate();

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

  const handleButton = async () => {
    listAll(storageRef).then((res) => {
      res.items.forEach((itemRef) => {
        console.log(itemRef);
      });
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
        <Grid item xs={11} container alignContent={'center'}>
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
          xs={1}
          container
          justifyContent={'center'}
          alignContent={'center'}
        >
          <IconButton aria-label="createFolder">
            <CreateNewFolderIcon fontSize="large" />
          </IconButton>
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
          backgroundColor: alternatingColours[1 % 2],
        }}
      >
        <Grid item xs={11} container alignContent={'center'}>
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
          xs={1}
          container
          justifyContent={'center'}
          alignContent={'center'}
        >
          <IconButton>
            <LogoutIcon fontSize="large" />
          </IconButton>
        </Grid>
      </Grid>
    </div>
  );
};

export default FilesPage;
