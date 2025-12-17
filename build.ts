// build.ts
import { ensureDir } from "https://deno.land/std@0.224.0/fs/ensure_dir.ts";
import { build } from "esbuild";
import { dirname as _dirname } from "node:path";

// ----------------------------------------------------------------------------
// CONFIGURATION
// ----------------------------------------------------------------------------

const DIST_DIR = new URL("./dist/", import.meta.url);
const INPUT_FILE = new URL("./src/index.ts", import.meta.url);

const NODE_VERSION = "22";

// Dependencies required by Firebase Functions at runtime
const FIREBASE_DEPS = {
  "firebase-admin": "^13.6.0",
  "firebase-functions": "^7.0.2",
};

// ----------------------------------------------------------------------------
// MAIN ENTRY POINT
// ----------------------------------------------------------------------------

const mode = Deno.args[0];
const VALID_MODES = ["esbuild", "deno-bundle", "deno-external"];

if (!VALID_MODES.includes(mode)) {
  console.error(`❌ Error: Please provide a valid build mode.`);
  console.error(`Usage: deno run -A --unstable-bundle build.ts [mode]`);
  console.error(`Available modes: ${VALID_MODES.join(", ")}`);
  Deno.exit(1);
}

console.log(`🚀 Starting build for mode: ${mode}`);

try {
  switch (mode) {
    case "esbuild":
      await buildEsbuild();
      break;
    case "deno-bundle":
      await buildDenoBundle();
      break;
    case "deno-external":
      await buildDenoExternal();
      break;
  }
} catch (error) {
  console.error(`\n❌ Build failed for ${mode}:`, error);
  Deno.exit(1);
}

// ----------------------------------------------------------------------------
// BUILD SCENARIOS
// ----------------------------------------------------------------------------

/**
 * SCENARIO 1: ESBUILD
 * Bundles everything using Esbuild. Dependencies are installed solely for resolution
 * during the build, then bundled into a single file.
 */
async function buildEsbuild() {
  console.log("\n--- Building Scenario: esbuild ---");
  const outputDir = new URL("./esbuild/", DIST_DIR);
  const inputPath = INPUT_FILE.pathname;
  const outputPath = new URL("./src/index.js", outputDir).pathname;

  // 1. Setup dist folder without adding deps to package.json (we bundle them)
  await setupBuild(outputDir, {
    withDependencies: false,
    name: "firebase-build-esbuild",
  });

  // 2. Install dependencies locally so esbuild can resolve them
  // Note: We install purely for the build step.
  await installDependencies(outputDir);

  const dirname = _dirname(inputPath).replace(/\\/g, "\\\\");
  const filename = inputPath.replace(/\\/g, "\\\\");

  // Node compatibility banner
  const banner = {
    js:
      `const __dirname='${dirname}';const __filename='${filename}';` +
      "import {createRequire} from 'module';const require=createRequire(import.meta.url);",
  };

  // 3. Run esbuild
  const result = await build({
    banner,
    bundle: true,
    entryPoints: [inputPath],
    format: "esm",
    treeShaking: true,
    outfile: outputPath,
    platform: "node",
    target: `node${NODE_VERSION}`,
  });

  if (result.errors?.length) {
    console.error("esbuild failed:", result.errors[0].text);
    Deno.exit(1);
  }

  console.log("✅ esbuild bundle created.");
}

/**
 * SCENARIO 2: DENO BUNDLE (Native)
 * Uses `Deno.bundle` (deprecated/unstable) to bundle everything.
 * This is the scenario that currently FAILS with Firebase.
 */
async function buildDenoBundle() {
  console.log("\n--- Building Scenario: deno bundle ---");
  const outputDir = new URL("./deno/", DIST_DIR);

  await setupBuild(outputDir, {
    withDependencies: false,
    name: "firebase-build-deno",
  });

  // Deno bundle resolves imports natively
  await Deno.bundle({
    entrypoints: [INPUT_FILE.pathname],
    outputPath: new URL("./src/index.js", outputDir).pathname,
  });

  console.log("✅ Deno bundle created.");
}

/**
 * SCENARIO 3: DENO EXTERNAL
 * Uses `Deno.bundle` but marks Firebase deps as external.
 * Dependencies are installed via npm in the dist folder.
 */
async function buildDenoExternal() {
  console.log("\n--- Building Scenario: deno external ---");
  const outputDir = new URL("./deno-external/", DIST_DIR);

  // 1. Setup package.json WITH dependencies
  await setupBuild(outputDir, {
    withDependencies: true,
    name: "firebase-build-deno-external",
  });

  // 2. Bundle, treating firebase libs as external
  await Deno.bundle({
    entrypoints: [INPUT_FILE.pathname],
    outputPath: new URL("./src/index.js", outputDir).pathname,
    external: Object.keys(FIREBASE_DEPS),
  });

  console.log("Deno bundle (external) created.");

  // 3. Install the external dependencies for runtime
  await installDependencies(outputDir);
  console.log("✅ Deno external build complete.");
}

// ----------------------------------------------------------------------------
// HELPERS
// ----------------------------------------------------------------------------

async function setupBuild(
  outputDir: URL,
  options: { withDependencies: boolean; name: string },
) {
  await ensureDir(new URL("./src/", outputDir).pathname);

  // Create package.json
  // Crucial: Must include name/version for npm to work without errors
  const packageJsonContent: any = {
    name: options.name,
    type: "module",
    main: "src/index.js",
    engines: { node: NODE_VERSION },
  };

  if (options.withDependencies) {
    packageJsonContent.dependencies = FIREBASE_DEPS;
  } else {
    // Even if we bundle deps, we might need them in devDependencies for resolution
    // during the build step (like for esbuild)
    packageJsonContent.devDependencies = FIREBASE_DEPS;
  }

  await Deno.writeTextFile(
    new URL("package.json", outputDir).pathname,
    JSON.stringify(packageJsonContent, null, 2),
  );

  // Create firebase.json
  await Deno.writeTextFile(
    new URL("firebase.json", outputDir).pathname,
    JSON.stringify({ functions: { source: "." } }, null, 2),
  );

  console.log(`Setup complete for ${outputDir.pathname}`);
}

async function installDependencies(cwd: URL) {
  console.log(`Installing npm dependencies in ${cwd.pathname}...`);

  // Use npm install.
  const npmInstall = new Deno.Command("npm", {
    args: ["install"],
    cwd: cwd.pathname,
  });

  const { code, stderr, stdout } = await npmInstall.output();

  if (code !== 0) {
    console.error("npm install failed:");
    console.error(new TextDecoder().decode(stderr));
    console.error(new TextDecoder().decode(stdout));
    Deno.exit(1);
  }
  console.log("Dependencies installed.");
}
