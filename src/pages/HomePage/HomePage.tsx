import React from 'react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@mui/material';
import './HomePage.css';

import {
  Auth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
} from 'firebase/auth';
import { useSignInWithGoogle } from 'react-firebase-hooks/auth';

const HomePage = (props: { auth: Auth }) => {
  const [signInWithGoogle, userGoogle, loadingGoogle, errorGoogle] =
    useSignInWithGoogle(props.auth);
  const navigate = useNavigate();

  useEffect(() => {
    // Listen for authentication state changes
    const unsubscribe = onAuthStateChanged(props.auth, (user) => {
      if (user) {
        navigate('/DrivePage');
      }
    });

    // Cleanup subscription on unmount
    return () => unsubscribe();
  }, [navigate, props.auth]);

  // Optional: Handle sign-in button click
  const handleSignIn = () => {
    signInWithGoogle();
  };

  return (
    <div className="centerCard">
      <img
        className="thermoFLOIcon"
        src="src/assets/thermoFLO_Final_colour.png"
      />
      <Button
        className="signInWithGoogleButton"
        style={{
          borderRadius: 15,
        }}
        variant="outlined"
        onClick={() => signInWithGoogle()}
      >
        <img className="googleIcon" src="src/assets/google_icon.png" />
        <div className="googleText">Sign in with Google</div>
      </Button>
    </div>
  );
};

export default HomePage;
