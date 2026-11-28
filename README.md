# ThermoFLO
A MonoRepo for ThermoFLO Smart IoT

# How to Run The Server 
Install Node, NPM in your CLI

`winget install OpenJS.NodeJS.LTS`

Confirm correct Installation by

`node -v`

`npm -v`

Install Firebase Tools to Deploy to Google Hosting:

`npm install -g firebase-tools`

Then login with `firebase login` on PowerShell

## Start the application

`npx nx serve ThermoFLO-IoT`

 vhu474/thermoWEB



## Deploy Build
First Run `npm install -g firebase-tools`

`npx nx build ThermoFLO-IoT`

## Running tasks

To execute tasks with Nx use the following syntax:

```
npx nx <target> <project> <...options>
```

You can also run multiple targets:

```
npx nx run-many -t <target1> <target2>
```

..or add `-p` to filter specific projects

```
npx nx run-many -t <target1> <target2> -p <proj1> <proj2>
```

Targets can be defined in the `package.json` or `projects.json`. Learn more [in the docs](https://nx.dev/features/run-tasks).

## Set up CI!

Nx comes with local caching already built-in (check your `nx.json`). On CI you might want to go a step further.

- [Set up remote caching](https://nx.dev/features/share-your-cache)
- [Set up task distribution across multiple machines](https://nx.dev/nx-cloud/features/distribute-task-execution)
- [Learn more how to setup CI](https://nx.dev/recipes/ci)

## Explore the project graph

Run `npx nx graph` to show the graph of the workspace.
It will show tasks that you can run with Nx.

- [Learn more about Exploring the Project Graph](https://nx.dev/core-features/explore-graph)

N