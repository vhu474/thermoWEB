# Glossary

Terms used in this project's docs and code.

| Term                          | Meaning                                                                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Monorepo**                  | One Git repository that can hold several apps or libraries together                                                                 |
| **CLI**                       | Command-line interface: the terminal (PowerShell, Command Prompt, etc.)                                                             |
| **Node.js**                   | Runs JavaScript outside the browser. Needed for the build tools                                                                     |
| **npm**                       | Node's package manager. Installs the libraries listed in `package.json` into `node_modules/`                                        |
| **`npm install` vs `npm ci`** | `install` is for everyday use. `ci` does a clean, exact install from `package-lock.json` (used by GitHub Actions)                   |
| **`npx`**                     | Runs a command from a project dependency without installing it globally                                                             |
| **Dependencies**              | External libraries the project uses (React, Firebase, …)                                                                            |
| **Build**                     | Turns the source code into optimised static files (`dist/`) that a browser can load                                                 |
| **Dev server**                | A local web server for development, with hot reload                                                                                 |
| **SPA (single-page app)**     | One HTML page where JavaScript swaps the content. `firebase.json` sends every URL to `index.html` so routes like `/devices` work    |
| **Routing**                   | Mapping URLs to pages                                                                                                               |
| **Component**                 | A reusable piece of UI written as a function (e.g. `DevicesPage`)                                                                   |
| **Hosting**                   | The service that serves the website to visitors                                                                                     |
| **CI/CD**                     | Continuous Integration / Continuous Deployment: code is automatically checked, built and deployed when you push                     |
| **Workflow**                  | A GitHub Actions config file (`.yml`) describing the automatic steps                                                                |
| **Preview channel**           | A temporary Firebase URL for testing a PR before it goes live                                                                       |
| **OAuth**                     | The standard behind "Sign in with Google"                                                                                           |
| **Auth domain**               | The domain Firebase uses to run the sign-in flow (`authDomain` in the config)                                                       |
| **Security rules**            | Firebase rules that decide who can read/write data. They are enforced on Google's servers, not in this code                         |
| **Environment**               | Where the code runs: _local_ (your PC) or _production_ (the live site)                                                              |
| **User**                      | A signed-in account, identified by its email. Has a collection of devices                                                           |
| **Device**                    | A monitored piece of equipment. Has a name and a collection of fields                                                               |
| **Device file**               | The JSON file that stores one device: `/users/{email}/{id}.json` (see [requirements](requirements.md#2-data-model))                 |
| **Field**                     | One quantity a device reports, such as temperature. Has a name, a unit and a collection of measurements, read from its IoT GURU URL |
| **Measurement**               | One value of a field at one time, fetched from IoT GURU; not stored by this app                                                     |
| **HMI**                       | Human–machine interface: the touch panel an operator uses to run a machine. ThermoFLO's HMIs send their telemetry to IoT GURU       |
| **Telemetry**                 | Data a machine reports automatically, such as temperatures and run times                                                            |
| **MQTT**                      | A lightweight messaging protocol for machines to publish telemetry; the only one the existing HMIs support                          |
| **IoT GURU**                  | The cloud service that receives the HMIs' telemetry and serves it back as measurements through its API                              |
