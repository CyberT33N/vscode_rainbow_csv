import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const stagePrefix = path.join(os.tmpdir(), "rainbow-csv-secured-stage-");
const stageDir = fs.mkdtempSync(stagePrefix);

function stripQuotes(value) {
  if (
    (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function readCatalog(workspaceYamlText) {
  const catalog = {};
  const lines = workspaceYamlText.split(/\r?\n/u);
  let inCatalog = false;

  for (const line of lines) {
    if (!inCatalog) {
      if (line.trim() === "catalog:") {
        inCatalog = true;
      }
      continue;
    }

    if (/^\S/u.test(line)) {
      break;
    }

    if (!line.trim() || line.trimStart().startsWith("#")) {
      continue;
    }

    const match = line.match(/^  ([^:]+):\s*(.+?)\s*$/u);
    if (!match) {
      continue;
    }

    const [, rawKey, rawValue] = match;
    catalog[stripQuotes(rawKey.trim())] = stripQuotes(rawValue.trim());
  }

  return catalog;
}

function materializeCatalogSpecifiers(manifest, catalog) {
  const nextManifest = structuredClone(manifest);
  const dependencyGroups = [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies"
  ];

  for (const groupName of dependencyGroups) {
    const group = nextManifest[groupName];
    if (!group) {
      continue;
    }

    for (const [packageName, specifier] of Object.entries(group)) {
      if (specifier !== "catalog:") {
        continue;
      }

      const resolvedVersion = catalog[packageName];
      if (!resolvedVersion) {
        throw new Error(
          `Missing catalog entry for ${packageName} while materializing staged manifest.`,
        );
      }

      group[packageName] = resolvedVersion;
    }
  }

  return nextManifest;
}

function copyRelativePath(relativePath) {
  const sourcePath = path.join(repoRoot, relativePath);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Required packaging path is missing: ${relativePath}`);
  }

  const destinationPath = path.join(stageDir, relativePath);
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });

  const stats = fs.statSync(sourcePath);
  if (stats.isDirectory()) {
    fs.cpSync(sourcePath, destinationPath, { recursive: true });
    return;
  }

  fs.copyFileSync(sourcePath, destinationPath);
}

function getVsceNodeModulesDir() {
  const vscePackageDir = fs.realpathSync(
    path.dirname(require.resolve("@vscode/vsce/package.json")),
  );
  return path.resolve(vscePackageDir, "..", "..");
}

function getVsceCliEntry() {
  const vscePackageJsonPath = require.resolve("@vscode/vsce/package.json");
  const vscePackageDir = fs.realpathSync(path.dirname(vscePackageJsonPath));
  const vscePackageJson = JSON.parse(
    fs.readFileSync(vscePackageJsonPath, "utf8"),
  );
  const binField = vscePackageJson.bin;
  const binRelativePath =
    typeof binField === "string" ? binField : binField?.vsce;

  if (!binRelativePath) {
    throw new Error("Unable to resolve the @vscode/vsce CLI entry.");
  }

  return path.join(vscePackageDir, binRelativePath);
}

try {
  const packageJsonPath = path.join(repoRoot, "package.json");
  const workspaceYamlPath = path.join(repoRoot, "pnpm-workspace.yaml");
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
  const workspaceYaml = fs.readFileSync(workspaceYamlPath, "utf8");
  const catalog = readCatalog(workspaceYaml);
  const stagedManifest = materializeCatalogSpecifiers(packageJson, catalog);

  delete stagedManifest.scripts;
  delete stagedManifest.devDependencies;

  const stagePaths = [
    ".vscodeignore",
    "LICENSE",
    "README.md",
    "language-configuration.json",
    "syntaxes",
  ];

  if (packageJson.icon) {
    stagePaths.push(packageJson.icon);
  }

  for (const relativePath of stagePaths) {
    copyRelativePath(relativePath);
  }

  fs.writeFileSync(
    path.join(stageDir, "package.json"),
    `${JSON.stringify(stagedManifest, null, 2)}\n`,
  );

  const artifactsDir = path.join(repoRoot, "artifacts", "vsix");
  fs.mkdirSync(artifactsDir, { recursive: true });

  const vsceNodeModulesDir = getVsceNodeModulesDir();
  const nodePath = process.env.NODE_PATH
    ? `${vsceNodeModulesDir}${path.delimiter}${process.env.NODE_PATH}`
    : vsceNodeModulesDir;

  fs.symlinkSync(
    vsceNodeModulesDir,
    path.join(stageDir, "node_modules"),
    process.platform === "win32" ? "junction" : "dir",
  );

  const outputFile = path.join(
    artifactsDir,
    `${packageJson.name}-${packageJson.version}.vsix`,
  );
  const vsceCliEntry = getVsceCliEntry();
  const result = spawnSync(
    process.execPath,
    [vsceCliEntry, "package", "--no-dependencies", "--out", outputFile],
    {
      cwd: stageDir,
      env: {
        ...process.env,
        NODE_PATH: nodePath,
      },
      stdio: "inherit",
    },
  );

  if (typeof result.status === "number" && result.status !== 0) {
    throw new Error(`VSIX packaging failed with exit code ${result.status}.`);
  }

  if (result.error) {
    throw result.error;
  }

  console.log(`VSIX created at ${outputFile}`);
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}
