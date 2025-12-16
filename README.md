# Deno Bundle Firebase Functions Bug

This repository demonstrates a bug where `deno bundle` fails to produce a working artifact for Firebase Functions, while `esbuild` succeeds. Firebase Tools fails to recognize the functions in the `deno bundle` output.

The repository is structured to test three scenarios:

1.  **esbuild**: Bundles the code with `esbuild`. **This works.**
2.  **deno bundle**: Bundles the code with `deno bundle`. **This fails.**
3.  **deno (transpile-only)**: Uses Deno's compiler to convert TypeScript to JavaScript *without* bundling dependencies. **This works**, serving as a workaround that still uses the Deno toolchain.

## Prerequisites

- Node.js (v20 or later)
- Deno
- Firebase CLI (`firebase-tools`)

## Setup

1.  Clone the repository.
2.  Install npm dependencies:
    ```sh
    npm install
    ```
3.  The build process will run automatically after installation, creating the `dist` directory with all three scenarios. If you need to rebuild, you can run:
    ```sh
    npm run build
    ```

## How to Test

You will need a Firebase project to test the deployment.

For each scenario, navigate to the corresponding directory in `dist` and deploy.

### Scenario 1: `esbuild` (Works)

This scenario uses `esbuild` to bundle the Typescript code into a single ESM file.

```sh
# Replace YOUR_PROJECT_ID with your actual Firebase project ID
firebase deploy --only functions --project YOUR_PROJECT_ID -C dist/esbuild
```

**Expected Outcome:** The deployment succeeds.

### Scenario 2: `deno bundle` (Fails)

This scenario uses `deno bundle` to bundle the code. `deno bundle` will resolve the npm dependencies and create a single file.

```sh
# Replace YOUR_PROJECT_ID with your actual Firebase project ID
firebase deploy --only functions --project YOUR_PROJECT_ID -C dist/deno
```

**Expected Outcome:** The deployment **fails**. You will see an error message from Firebase Tools indicating that it could not find any functions to deploy, even though the code is present in the bundled file. This demonstrates the bug.

### Scenario 3: `deno` Transpile-Only (Works)

This scenario demonstrates a workaround. Instead of using `deno bundle`, we use Deno's compiler (`deno_emit`) to transpile the TypeScript to JavaScript, leaving the `import` statements for `firebase-functions` and `firebase-admin` intact. These are then treated as external dependencies and installed with `npm`.

```sh
# 1. Install dependencies inside the function directory
npm i --prefix dist/deno-external

# 2. Deploy
# Replace YOUR_PROJECT_ID with your actual Firebase project ID
firebase deploy --only functions --project YOUR_PROJECT_ID -C dist/deno-external
```

**Expected Outcome:** The deployment succeeds. This shows that the issue is with `deno bundle`'s output, and that by not bundling the Firebase dependencies, the function can be deployed correctly.
