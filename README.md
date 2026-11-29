# ThermoFLO

A monorepo for the ThermoFLO Smart IoT web platform.

**Live site:** [thermoweb-d52d3.web.app](https://thermoweb-d52d3.web.app/)

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Nx](https://img.shields.io/badge/Nx-19-143055?logo=nx&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Hosting%20%7C%20Auth%20%7C%20Storage-FFCA28?logo=firebase&logoColor=black)

---

## Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Run Locally](#run-locally)
- [Deploy Build](#deploy-build)
- [Project Structure](#project-structure)
- [Firebase Setup](#firebase-setup)
- [Glossary](#glossary)

---

## Overview

- **Build tooling:** The project uses Node.js, npm and Nx to manage dependencies and build the website.
- **Hosting:** The website is hosted on Google Firebase Hosting.
- **Source control and deployment:** The source code is hosted on GitHub, and GitHub Actions automatically builds and deploys the site to Firebase.
- **Authentication:** Sign-in is handled by Firebase Authentication and configured in the Firebase and Google Cloud consoles.

Anyone can sign in, either with Google or with a one-time link emailed to them (no passwords). Files are kept in Firebase Storage, and its security rules only let `@thermoflo` accounts read or write them. Google's servers enforce those rules, so other accounts can sign in but can't access any files.

After signing in, the files page lists the bucket's folders and files, with each file's size, date and a download link. Accounts without access see a message saying so instead.

---

## Tech Stack

| Part                        | What we use                                                                       | What it does                                                    |
| --------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| **Frontend framework**      | [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)    | Builds the pages and UI components                              |
| **UI component library**    | [MUI (Material UI)](https://mui.com/)                                             | Ready-made buttons, grids, icons, pagination                    |
| **Routing**                 | [React Router](https://reactrouter.com/)                                          | Switches between pages (`/` and `/FilesPage`) without reloading |
| **Build tool / dev server** | [Vite](https://vitejs.dev/)                                                       | Bundles the code for production and runs the local dev server   |
| **Monorepo tooling**        | [Nx](https://nx.dev/)                                                             | Runs the build/serve/test commands for the project              |
| **Testing**                 | [Vitest](https://vitest.dev/) + Testing Library                                   | Unit tests (`*.spec.tsx` files)                                 |
| **Linting / formatting**    | ESLint + Prettier                                                                 | Catches mistakes and keeps code style consistent                |
| **Hosting**                 | [Firebase Hosting](https://firebase.google.com/docs/hosting)                      | Serves the built website                                        |
| **Authentication**          | [Firebase Authentication](https://firebase.google.com/docs/auth) (Google sign-in) | Handles logging in and out                                      |
| **File storage**            | [Firebase Cloud Storage](https://firebase.google.com/docs/storage)                | Stores uploaded files                                           |
| **CI/CD**                   | [GitHub Actions](https://docs.github.com/actions)                                 | Builds and deploys automatically on push                        |

---

## Getting Started

Install Node.js (which includes npm) from the command line:

```sh
winget install OpenJS.NodeJS.LTS
```

Confirm the installation by checking the versions:

```sh
node -v
npm -v
```

Then install the project's dependencies (only needed the first time, or after `package.json` changes):

```sh
npm install
```

---

## Run Locally

Start the local development server:

```sh
npx nx serve ThermoFLO-IoT
```

Then open [http://localhost:4200](http://localhost:4200) to view the site.

The dev server has **hot reload**: save a file and the browser updates automatically.

### Other useful commands

| Command                        | What it does                                    |
| ------------------------------ | ----------------------------------------------- |
| `npx nx serve ThermoFLO-IoT`   | Start the local dev server                      |
| `npx nx build ThermoFLO-IoT`   | Make a production build in `dist/ThermoFLO-IoT` |
| `npx nx preview ThermoFLO-IoT` | Serve the production build locally to check it  |
| `npx nx test ThermoFLO-IoT`    | Run the unit tests                              |
| `npx nx lint ThermoFLO-IoT`    | Check the code for lint errors                  |

---

## Deploy Build

Pushing to the `main` branch deploys the site automatically.

After pushing, you can track the deployment's progress on the repo's [GitHub Actions page](https://github.com/vhu474/thermoWEB/actions).

The live site is at [thermoweb-d52d3.web.app](https://thermoweb-d52d3.web.app/).

### How it works

```
git push → GitHub Actions → npm ci → npm run build → Firebase Hosting
```

- **Push to `main`** runs `.github/workflows/firebase-hosting-merge.yml`, which builds the site and deploys it to the **live** site.
- **Open a pull request** runs `.github/workflows/firebase-hosting-pull-request.yml`, which deploys to a temporary **preview channel**. The workflow posts the preview link as a comment on the PR, so you can test changes before merging.

You can follow progress in the **Actions** tab on GitHub.

> The site is also reachable at `thermoweb-d52d3.firebaseapp.com`. Firebase gives every project both domains and they serve the same thing. We use `web.app` everywhere.

---

## Project Structure

```
thermoWEB/
├── .github/workflows/     # GitHub Actions: auto-deploy on push / PR
├── public/                # Static files copied as-is into the build
├── src/
│   ├── app/               # Root component and page routes (app.tsx)
│   ├── assets/            # Images (logo, icons, login artwork)
│   ├── auth/              # Sign-in logic (email link + Google) and its tests
│   ├── storage/           # Lists files in Firebase Storage, and its tests
│   ├── pages/
│   │   ├── LoginPage/     # Sign-in page  →  /
│   │   └── FilesPage/     # Files in Storage, after sign-in  →  /FilesPage
│   ├── styles/            # Shared styles and the WebGL background
│   ├── firebase.ts        # Firebase project settings; sets up Auth and Storage once
│   ├── main.tsx           # Entry point: starts React
│   └── styles.css         # Global styles
├── firebase.json          # Firebase Hosting config
├── storage.rules          # Copy of the live Storage security rules
├── index.html             # The single HTML page the app loads into
├── vite.config.ts         # Vite build and test settings
├── nx.json / project.json # Nx settings
└── package.json           # Dependencies and npm scripts
```

---

## Firebase Setup

Firebase project ID: **`thermoweb-d52d3`**

| Where                                                                                                           | What's configured there                                                                           |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Firebase Console](https://console.firebase.google.com/project/thermoweb-d52d3) → Authentication                | Sign-in providers (Google) and **Authorized domains**                                             |
| [Firebase Console](https://console.firebase.google.com/project/thermoweb-d52d3) → Storage                       | Uploaded files and **Storage security rules** (who can read/write)                                |
| [Google Cloud Console](https://console.cloud.google.com/apis/credentials?project=thermoweb-d52d3) → Credentials | The OAuth client used for Google sign-in: **Authorized redirect URIs** and **JavaScript origins** |
| GitHub → Settings → Secrets                                                                                     | `FIREBASE_SERVICE_ACCOUNT_THERMOWEB_D52D3`, the key GitHub Actions uses to deploy                 |

---

## Glossary

| Term                          | Meaning                                                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Monorepo**                  | One Git repository that can hold several apps or libraries together                                                                |
| **CLI**                       | Command-line interface: the terminal (PowerShell, Command Prompt, etc.)                                                            |
| **Node.js**                   | Runs JavaScript outside the browser. Needed for the build tools                                                                    |
| **npm**                       | Node's package manager. Installs the libraries listed in `package.json` into `node_modules/`                                       |
| **`npm install` vs `npm ci`** | `install` is for everyday use. `ci` does a clean, exact install from `package-lock.json` (used by GitHub Actions)                  |
| **`npx`**                     | Runs a command from a project dependency without installing it globally                                                            |
| **Dependencies**              | External libraries the project uses (React, MUI, Firebase, …)                                                                      |
| **Build**                     | Turns the source code into optimised static files (`dist/`) that a browser can load                                                |
| **Dev server**                | A local web server for development, with hot reload                                                                                |
| **SPA (single-page app)**     | One HTML page where JavaScript swaps the content. `firebase.json` sends every URL to `index.html` so routes like `/FilesPage` work |
| **Routing**                   | Mapping URLs to pages                                                                                                              |
| **Component**                 | A reusable piece of UI written as a function (e.g. `HomePage`)                                                                     |
| **Hosting**                   | The service that serves your website to visitors                                                                                   |
| **CI/CD**                     | Continuous Integration / Continuous Deployment: code is automatically built and deployed when you push                             |
| **Workflow**                  | A GitHub Actions config file (`.yml`) describing the automatic steps                                                               |
| **Preview channel**           | A temporary Firebase URL for testing a PR before it goes live                                                                      |
| **OAuth**                     | The standard behind "Sign in with Google"                                                                                          |
| **Auth domain**               | The domain Firebase uses to run the sign-in flow (`authDomain` in the config)                                                      |
| **Security rules**            | Firebase rules that decide who can read/write data. They are enforced on Google's servers, not in this code                        |
| **Environment**               | Where the code runs: _local_ (your PC) or _production_ (the live site)                                                             |
