import { useState } from 'react';
import '../../styles/body.css';
import './LoginPage.css';
import eyeIcon from '../../assets/login/eye.svg';
import logo from '../../assets/login/logo.svg';
import mailIcon from '../../assets/login/mail.svg';
import lockIcon from '../../assets/login/lock.svg';
import googleIcon from '../../assets/login/google.svg';
import chartGridV from '../../assets/login/chart-grid-v.svg';
import chartGridH from '../../assets/login/chart-grid-h.svg';
import chartLines from '../../assets/login/chart-lines.svg';
import conditionLine from '../../assets/login/condition-line.svg';

// Only the show-password toggle is wired up; sign-in isn't hooked up yet.

const stats = [
  { label: 'Spray Trigger Time', value: '55:32', unit: 'HH:MM:SS' },
  { label: 'Fan Runtime', value: '523:30:00', unit: 'HH:MM:SS' },
  {
    label: 'Estimated Gas Use',
    value: (
      <>
        6594<span className="statValueUnit">EVU</span>
      </>
    ),
    unit: 'EVU',
  },
  { label: 'Burner Runtime', value: '854:50:30', unit: 'HH:MM:SS' },
];

const LoginPage = () => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    // Card 1: the whole tile. Cards 2 and 3: its top and bottom halves.
    <div className="loginTile">
      <section className="loginCard loginTop">
        <div className="loginHalf">
          <img
            src={logo}
            alt="Welcome to thermoFLO Smart Monitoring. Get started with us"
          />
        </div>

        <div className="loginHalf">
          <form className="loginForm">
            <div className="loginFormGroup">
              <p className="loginFormTitle">PLEASE ENTER YOUR DETAILS</p>
              <label className="loginField">
                <span className="loginFieldIcon">
                  <img src={mailIcon} alt="" />
                </span>
                <input type="email" placeholder="Email Address" />
              </label>
              <div className="loginPasswordGroup">
                <label className="loginField">
                  <span className="loginFieldIcon">
                    <img src={lockIcon} alt="" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password"
                  />
                  <button
                    type="button"
                    className="button loginShowPassword"
                    aria-label={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((shown) => !shown)}
                  >
                    <img src={eyeIcon} alt="" />
                  </button>
                </label>
                <a className="loginForgot" href="#">
                  Forgot Password?
                </a>
              </div>
            </div>

            <div className="loginFormGroup">
              <button type="button" className="button loginButton">
                SIGN UP
              </button>
              <button type="button" className="button loginButton">
                <span className="googleIconMask">
                  <img src={googleIcon} alt="" />
                </span>
                SIGN IN WITH GOOGLE
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="loginCard loginBottom">
        <div className="preview">
          <h2 className="previewHeading">
            Monitor Real Time Performance
            <br />
            Metrics &amp; Resource Consumption
          </h2>

          <div className="previewContent">
            <div className="statsGrid">
              {stats.map((stat) => (
                <div className="stat" key={stat.label}>
                  <p className="statLabel">{stat.label}</p>
                  <div className="statCard">
                    <p className="statValue">{stat.value}</p>
                    <p className="statUnit">{stat.unit}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="previewRight">
              <div className="condition">
                <p className="statLabel">Extraction Condition</p>
                <div className="conditionBar">
                  <div className="conditionGood" />
                  <div className="conditionFair" />
                  <div className="conditionBad" />
                  <img className="conditionLine" src={conditionLine} alt="" />
                </div>
              </div>

              <div className="previewChart">
                <img className="chartGridV" src={chartGridV} alt="" />
                <img className="chartGridH" src={chartGridH} alt="" />
                <img className="chartLines" src={chartLines} alt="" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default LoginPage;
