# ThermoFLO IoT — Industrial Equipment Monitoring

A customer-facing IoT monitoring platform developed for ThermoFLO Spray Booth Systems.

The platform connects telemetry from industrial equipment to a central web application.
Customers monitor their equipment remotely; ThermoFLO staff manage customer access, devices and
measurement channels.

**Live site:** [thermoweb-d52d3.web.app](https://thermoweb-d52d3.web.app/)

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-tested-6E9F18?logo=vitest&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Hosting%20%7C%20Auth%20%7C%20Storage-FFCA28?logo=firebase&logoColor=black)

---

## Contents

- [Key capabilities](#key-capabilities)
- [Architecture](#architecture)
- [Background](#background)
- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Testing and checks](#testing-and-checks)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Firebase setup](#firebase-setup)
- [Further docs](#further-docs)

---

## Key capabilities

- Passwordless email-link and Google sign-in
- Customer-specific equipment access, enforced by Storage security rules
- Live and historical measurement charts, drawn with a custom SVG layer
- Interactive charts with configurable scales and navigation by day
- Administration of customers, devices and sensor fields, with validation on every edit
- Responsive layouts for desktop and mobile
- Automated testing, continuous integration and deployment

## Architecture

Built with React, TypeScript, Firebase and IoT GURU, with a custom SVG visualisation layer and
automated deployment through GitHub Actions.

---

## Background

### Purpose

Customers use the platform to forecast and evaluate the performance of their equipment. Each
machine's HMI publishes its telemetry to IoT GURU, and the platform reads it from there and
charts it for each customer, showing only the devices ThermoFLO staff have assigned to them.

### Constraints

- The existing HMIs send telemetry over MQTT only.
- Running costs for the proof of concept should be minimal.
- Staff email accounts are on the `@thermoflo.co.nz` domain.

### Decisions

| Area                   | Choice           | Rationale                                                                                                                                                  | Trade-offs                                                                                                                |
| ---------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Telemetry ingestion    | IoT GURU         | Accepts MQTT from the existing HMIs; the endpoint is set in the existing HMI software, and this was tested. Pushing single values to the endpoint is free. | The Free plan keeps 30 days of data. Fields must be public to be read without credentials. Adds a third-party dependency. |
| Hosting, auth, storage | Firebase (Blaze) | Hosting, Authentication (email link and Google sign-in) and Cloud Storage are free within their usage limits, including 5 GB of Storage.                   | Usage above those limits is billed.                                                                                       |
| Staff access           | Email domain     | Staff are identified by a verified `@thermoflo.co.nz` address, which they already have. Enforced in `storage.rules`.                                       | Any verified address on the domain has staff access.                                                                      |

Alternatives considered for telemetry ingestion:

- **Self-hosted MQTT broker:** requires running, securing and maintaining additional
  infrastructure.
- **Replacing the HMIs with models that support JavaScript:** hardware cost, and migration of
  the existing HMI programs.

### Status

Deployable in its current form. It uses only managed services and is designed to run within
their free usage limits.

---

## Features

**Sign-in (`/`)**

- Passwordless: a one-time link emailed to the user, or Google sign-in. Both land in the
  same account for the same email address.
- Plain-English messages for common sign-in failures (expired link, blocked pop-up, daily email
  quota reached, …).

**Client page (`/devices`)**

- The customer's devices, and a tab for each device's sensor fields.
- A chart of the selected field for one day, refreshed every minute while it's today. Step to
  the day before or after, or pick a date.
- A list of the day's measurements, newest first.

**The chart**

Drawn with a custom SVG layer rather than a charting library. It supports:

- Dragging with a mouse or touch, horizontal scrolling, and keyboard navigation (arrow keys,
  Home, End) along the day.
- Axis labels sized for the chart's size on screen: never below 11 px, with fewer drawn when
  space is tight.
- A configurable Y-axis range and number of grid lines, and line width (in real pixels) and
  colour.
- Breaks in the line where measurements are missing, rather than a line across the gap.
- Settings persisted in the URL, so a bookmark reopens the same chart. A mistyped link falls
  back to the defaults.

**Admin page (`/admin`, staff only)**

- Every customer and their devices. Add users, add and rename devices, and add,
  edit and delete fields.
- Edits save when you leave a box or press Enter; Escape undoes. Invalid values (a bad IoT
  GURU URL, a duplicate field name, …) are explained instead of saved.
- Saves run one at a time, so quick edits in a row can't overwrite each other.

**Every screen size**

- Large windows show the design's 1000 × 1000 tile, scaled to fit, with no text under 11 px.
- Phones, small windows and zoomed-in pages switch to a single scrolling column sized in
  `rem`, so text follows browser zoom and the reader's font-size setting. The columns of
  tabs (devices, fields, users) become rows. The switch happens below 857 × 652, where the
  tile's text would drop under about 11 px (see `src/components/PageTile/pageTile.css`).
- The chart sizes its own labels for the screen (see "The chart" above).

Old addresses (`/FilesPage`, `/AdminPage`) redirect to the new ones, keeping any chart
settings in the link.

---

## How it works

```
Browser ──sign in──▶ Firebase Auth
   │
   ├──list + read /users/{email}/*.json──▶ Firebase Storage   (device definitions)
   │                                        └─ storage.rules decide who can read/write
   │
   └──GET /measurement/loadByEpoch/…──────▶ IoT GURU API      (measurements)
```

- **No backend of our own.** Everything runs in the browser against Firebase and IoT GURU.
- **Data model:** a user has devices; a device has a name and fields; a field has a name,
  a unit and measurements. Each device is a JSON file in Firebase Storage,
  `/users/{email}/{id}.json`; measurements are not stored but read from IoT GURU through
  each field's URL. See [the data model](docs/requirements.md#2-data-model).
- **Access is enforced by [`storage.rules`](storage.rules)** on Google's servers: customers
  can only read their own folder; `@thermoflo.co.nz` staff can read and write everything.
  Anyone can sign in, but an account outside the company only sees its own devices. The
  app's own staff check only chooses which page to show; it grants nothing.
- **Measurements come straight from IoT GURU's raw-values API.** A local day spans up to two
  UTC days, so both are fetched, merged and trimmed to the day in the browser's time zone
  ([`src/iotguru/measurements.ts`](src/iotguru/measurements.ts)).

---

## Tech stack

| Part                     | What we use                                                                    | What it does                                                    |
| ------------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| **Frontend**             | [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) | Builds the pages and UI components                              |
| **Routing**              | [React Router](https://reactrouter.com/)                                       | Switches between `/`, `/devices` and `/admin` without reloading |
| **Charts**               | Hand-written SVG                                                               | The live chart, with drag, scroll and keyboard navigation       |
| **Build / dev server**   | [Vite](https://vitejs.dev/)                                                    | Bundles the code for production and runs the dev server         |
| **Monorepo tooling**     | [Nx](https://nx.dev/)                                                          | Runs the build, serve, test and lint commands                   |
| **Testing**              | [Vitest](https://vitest.dev/) + Testing Library                                | Unit and component tests (`*.spec.ts(x)` files)                 |
| **Linting / formatting** | ESLint + Prettier                                                              | Catches mistakes and keeps code style consistent                |
| **Hosting**              | [Firebase Hosting](https://firebase.google.com/docs/hosting)                   | Serves the built website                                        |
| **Authentication**       | [Firebase Authentication](https://firebase.google.com/docs/auth)               | Email-link and Google sign-in                                   |
| **File storage**         | [Firebase Cloud Storage](https://firebase.google.com/docs/storage)             | Holds the device files                                          |
| **Sensor data**          | [IoT GURU](https://iotguru.cloud/apidocs/measurement)                          | Raw measurements for each field                                 |
| **CI/CD**                | [GitHub Actions](https://docs.github.com/actions)                              | Checks, builds and deploys automatically                        |

The background is drawn with a small WebGL shader (MIT-licensed), falling back to CSS
without WebGL; see [`src/styles/README.md`](src/styles/README.md).

---

## Getting started

Install Node.js (which includes npm) from the command line:

```sh
winget install OpenJS.NodeJS.LTS
```

Confirm the installation by checking the versions:

```sh
node -v
npm -v
```

Then install the project's dependencies (only needed the first time, or after
`package.json` changes):

```sh
npm install
```

Start the local development server:

```sh
npm start
```

Then open [http://localhost:4200](http://localhost:4200). The dev server has **hot
reload**: save a file and the browser updates automatically.

---

## Testing and checks

| Command                        | What it does                                    |
| ------------------------------ | ----------------------------------------------- |
| `npm test`                     | Run the unit and component tests                |
| `npm run lint`                 | Check the code for lint errors                  |
| `npm run typecheck`            | Type-check the app and the tests                |
| `npm run check`                | All three, as CI runs them                      |
| `npm run build`                | Make a production build in `dist/ThermoFLO-IoT` |
| `npx nx preview ThermoFLO-IoT` | Serve the production build locally to check it  |

Tests sit next to the code they cover. They run without a network: Firebase and IoT GURU
are mocked, and the clock is passed in so "today" and the live refresh can be tested.

---

## Deployment

Pushing to `main` deploys the site automatically. Progress is on the repo's
[GitHub Actions page](https://github.com/vhu474/thermoWEB/actions).

```
git push → GitHub Actions → npm ci → lint → typecheck → test → build → Firebase Hosting
                                                                   └→ storage.rules
```

- **Push to `main`** runs `.github/workflows/firebase-hosting-merge.yml`, which deploys to
  the **live** site, then deploys [`storage.rules`](storage.rules) as the live Storage
  security rules.
- **Open a pull request** runs `.github/workflows/firebase-hosting-pull-request.yml`, which
  deploys to a temporary **preview channel** and posts its link on the PR, so changes can be
  tried before merging. It also checks that `storage.rules` compiles.
- **Nothing deploys if lint, the type check or any test fails.**

> The site is also reachable at `thermoweb-d52d3.firebaseapp.com`. Firebase gives every
> project both domains and they serve the same thing. We use `web.app` everywhere.

---

## Project structure

```
thermoWEB/
├── .github/workflows/      # GitHub Actions: check, build and deploy on push / PR
├── docs/                   # Requirements and glossary
├── public/                 # Static files copied as-is into the build
├── src/
│   ├── app/                # Routes (app.tsx), including redirects from old addresses
│   ├── assets/             # Images (logo, icons, login artwork)
│   ├── auth/               # Sign-in logic (email link + Google)
│   ├── components/
│   │   └── PageTile/       # Header, pop-up and layout shared by the signed-in pages
│   ├── iotguru/            # Fetches measurements from IoT GURU
│   ├── storage/            # Reads and writes device files in Firebase Storage
│   ├── pages/
│   │   ├── LoginPage/      # Sign-in                       →  /
│   │   ├── DevicesPage/    # Devices, fields and the chart →  /devices
│   │   └── AdminPage/      # Users, devices and fields     →  /admin
│   ├── styles/             # Shared styles and the WebGL background
│   ├── firebase.ts         # Firebase project settings; sets up Auth and Storage once
│   └── main.tsx            # Entry point: starts React
├── firebase.json           # Firebase Hosting config
├── storage.rules           # The Storage security rules, deployed on every push to main
├── index.html              # The single HTML page the app loads into
├── vite.config.ts          # Vite build and test settings
├── nx.json / project.json  # Nx settings
└── package.json            # Dependencies and npm scripts
```

---

## Firebase setup

Firebase project ID: **`thermoweb-d52d3`**

| Where                                                                                                           | What's configured there                                                                           |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Firebase Console](https://console.firebase.google.com/project/thermoweb-d52d3) → Authentication                | Sign-in providers (email link, Google) and **Authorized domains**                                 |
| [Firebase Console](https://console.firebase.google.com/project/thermoweb-d52d3) → Storage                       | Device files. The **Storage security rules** shown here come from `storage.rules`                 |
| [Google Cloud Console](https://console.cloud.google.com/apis/credentials?project=thermoweb-d52d3) → Credentials | The OAuth client used for Google sign-in: **Authorized redirect URIs** and **JavaScript origins** |
| GitHub → Settings → Secrets                                                                                     | `FIREBASE_SERVICE_ACCOUNT_THERMOWEB_D52D3`, the key GitHub Actions uses to deploy                 |
| [Google Cloud Console](https://console.cloud.google.com/iam-admin/iam?project=thermoweb-d52d3) → IAM            | That key's service account, with the **Firebase Rules Admin** role so it can deploy the rules     |

The Storage security rules live in [`storage.rules`](storage.rules) and are deployed with the
site. Change them there, not in the Firebase Console: a console edit is overwritten by the
next deploy.

The Firebase web config in `src/firebase.ts` is public by design: it identifies the project,
and access is controlled by Firebase Auth and the security rules.

---

## Further docs

- [docs/requirements.md](docs/requirements.md): what the platform must do, the device file
  format, storage layout and access rules.
- [docs/glossary.md](docs/glossary.md): the terms used here, from npm to security rules.
- [src/styles/README.md](src/styles/README.md): how to change the background gradient.
