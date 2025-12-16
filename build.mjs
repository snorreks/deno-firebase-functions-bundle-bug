import { build } from "esbuild";
import { exec } from "child_process";
import { mkdir, writeFile, readFile, rm } from "fs/promises";
import { join } from "path";
import { promisify } from "util";

const execAsync = promisify(exec);

const scenarios = {
  esbuild: buildEsbuild,
  deno: buildDeno,
  "deno-external": buildDenoExternal,
};

const entryPoint = "src/index.ts";

async function setupDist(distDir, pkgJsonContent) {
  const srcDir = join(distDir, "src");
  await mkdir(srcDir, { recursive: true });

  const firebaseJson = {
    functions: {
      source: ".",
    },
  };

  await writeFile(
    join(distDir, "package.json"),
    JSON.stringify(pkgJsonContent, null, 2)
  );

  await writeFile(
    join(distDir, "firebase.json"),
    JSON.stringify(firebaseJson, null, 2)
  );
}

// Scenario 1: esbuild (works)
async function buildEsbuild() {
  const distDir = "dist/esbuild";
  console.log(`[1/3] Building esbuild scenario...`);
  const pkgJson = {
    type: "module",
    main: "src/index.js",
    engines: {
      node: "20",
    },
  };
  await setupDist(distDir, pkgJson);

  await build({
    entryPoints: [entryPoint],
    bundle: true,
    outfile: join(distDir, "src/index.js"),
    platform: "node",
    format: "esm",
    target: "node20",
  });
  console.log(`✅ esbuild build complete in ${distDir}`);
}

// Scenario 2: deno bundle (fails)
async function buildDeno() {
  const distDir = "dist/deno";
  console.log(`\n[2/3] Building deno bundle scenario...`);
  const pkgJson = {
    type: "module",
    main: "src/index.js",
    engines: {
      node: "20",
    },
  };
  await setupDist(distDir, pkgJson);

  const importMap = {
    imports: {
      "firebase-admin/app": "npm:firebase-admin/app",
      "firebase-functions/v2/https": "npm:firebase-functions/v2/https",
      "firebase-functions/logger": "npm:firebase-functions/logger",
    },
  };
  const denoConfig = { importMap: "import_map.json" };
  await writeFile("deno.jsonc", JSON.stringify(denoConfig, null, 2));
  await writeFile("import_map.json", JSON.stringify(importMap, null, 2));

  try {
    const command = `deno bundle --config deno.jsonc ${entryPoint} ${join(
      distDir,
      "src/index.js"
    )}`;
    await execAsync(command);
    console.log(`✅ deno bundle build complete in ${distDir}`);
  } catch (error) {
    console.error("Error during deno bundle:", error);
  } finally {
    await rm("deno.jsonc");
    await rm("import_map.json");
  }
}

// Scenario 3: deno with external dependencies (works)
async function buildDenoExternal() {
  const distDir = "dist/deno-external";
  console.log(`\n[3/3] Building deno (transpile-only) scenario...`);
  const pkgJson = {
    type: "module",
    main: "src/index.js",
    engines: {
      node: "20",
    },
    dependencies: {
      "firebase-admin": "^12.1.0",
      "firebase-functions": "^5.0.1",
    },
  };
  await setupDist(distDir, pkgJson);

  // Here we use Deno to transpile TypeScript to JavaScript, keeping imports.
  // This is not 'deno bundle', but it's a way to use Deno to get a working build.
  try {
    const tempOutFile = "temp_transpiled.js";
    const command = `deno eval "
      import { emit } from 'https://deno.land/x/emit@0.40.0/mod.ts';
      const source = await Deno.readTextFile('${entryPoint}');
      const result = await emit(source, {
        importMap: {},
        compilerOptions: {
          target: 'esnext',
          module: 'esnext',
        },
      });
      console.log(result.code);" > ${tempOutFile}`;

    await execAsync(command, { shell: "/bin/bash" });
    const content = await readFile(tempOutFile, "utf-8");
    await writeFile(join(distDir, "src/index.js"), content);
    await rm(tempOutFile);

    console.log(`✅ deno transpile complete in ${distDir}`);
  } catch (error) {
    console.error("Error during deno transpile:", error);
  }
}

(async () => {
  await buildEsbuild();
  await buildDeno();
  await buildDenoExternal();
})();
