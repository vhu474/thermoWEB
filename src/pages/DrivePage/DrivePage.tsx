import React from 'react';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Auth, signOut, onAuthStateChanged } from 'firebase/auth';
import { Button } from '@mui/material';
import firebase from 'firebase/compat/app';
import { useSignInWithGoogle } from 'react-firebase-hooks/auth';
import 'firebase/auth';

const DrivePage = (props: { auth: Auth }) => {
  const navigate = useNavigate();

  const handleSignOut = () => {
    signOut(props.auth);
  };

  const handlePrint = () => {
    console.log(props.auth.currentUser);
  };

  return (
    <div>
      <Button
        style={{
          borderRadius: 15,
        }}
        variant="outlined"
        onClick={() => handleSignOut()}
      >
        Sign Out
      </Button>
      <Button
        style={{
          borderRadius: 15,
        }}
        variant="outlined"
        onClick={() => handlePrint()}
      >
        Print Log
      </Button>
    </div>
  );
};

export default DrivePage;
