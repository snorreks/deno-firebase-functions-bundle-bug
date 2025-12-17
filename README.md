# Deno Bundle vs Esbuild: Firebase Functions Bug

This repository demonstrates a critical bug where `deno bundle` produces a bundled artifact that results in "Error: Failed to find location of Firebase Functions SDK." when deployed to Firebase Functions, whereas `esbuild` produces a working bundle from the same source.

Interestingly, this issue also occurs when using `esbuild` _via_ Deno (using `@luca/esbuild-deno-loader`), suggesting the root cause lies deep within how Deno interacts with bundling logic or module resolution, rather than just `deno bundle` itself.

## The Scenarios

We test three build strategies to isolate the issue:

1.  **esbuild (Works):** Uses the standard `esbuild` npm package to bundle the TypeScript code.
2.  **deno bundle (Fails):** Uses the native `Deno.bundle` API to resolve and bundle dependencies.
3.  **deno external (Works):** Uses `Deno.bundle` only for source code, treating `firebase-*` packages as external. Dependencies are then installed via `npm` in the output folder.

## Prerequisites

- Deno (requires `--unstable-bundle` or older version supporting `Deno.bundle`)
- Node.js & npm
- Firebase CLI

## Setup

1.  Clone the repository.
2.  Install dependencies:
    ```sh
    deno install
    ```

## How to Reproduce

You can run the deploy scripts directly using `deno run`. You must suffix the command with your Firebase project ID using the `--project` flag.

### 1. Test Esbuild (Success)

This builds using pure `esbuild` and deploys.

```sh
deno run deploy:esbuild --project YOUR_PROJECT_ID
```

Result: ✅ Deployment succeeds. Functions initialize correctly.

### 2. Test Deno Bundle (Failure)

This builds using `Deno.bundle` to inline all dependencies.

```sh
deno run deploy:deno --project YOUR_PROJECT_ID
```

Result: ❌ Deployment fails with "Error: Failed to find location of Firebase Functions SDK."

### 3. Test Deno External (Workaround)

This builds using `Deno.bundle` but keeps dependencies in node_modules (handled by npm).

```sh
deno run deploy:external --project YOUR_PROJECT_ID
```

## Technical Details

The build script build.ts automates the creation of the dist/ artifacts. It:

1. Generates a valid package.json (with name and version to satisfy npm).
2. Runs the specific bundler logic.
3. Installs dependencies if required (using npm to avoid pnpm compatibility issues).

### Bug Context

The fact that Scenario 2 fails while Scenario 1 succeeds highlights a discrepancy in how Deno processes/outputs the bundle compared to standard Node.js toolchains. Since deno bundle is deprecated in favor of deno_emit (and eventually standard deno build workflows), this serves as a reproduction case for migration or toolchain issues.
