import fs from 'fs';
import path from 'path';
import os from 'os';
import yaml from 'js-yaml';
import { simpleGit } from 'simple-git';
import type { Repository } from './config';
import type { ITechnologyAdapter, Dependency } from './contracts/technology';

export interface DependenciesFile {
  technology: string;
  dependencies: Record<string, { version: string; dev: boolean }>;
}

/**
 * Fetches the dependencies repository (local or git) and returns its local path.
 * For git repos, clones into a temp directory.
 */
export async function fetchRepository(repo: Repository): Promise<{ localPath: string; cleanup: () => void }> {
  if (repo.type === 'local') {
    const resolved = path.resolve(repo.path);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Local repository not found: ${resolved}`);
    }
    return { localPath: resolved, cleanup: () => undefined };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-'));
  const git = simpleGit();
  const cloneArgs = ['--depth', '1', ...(repo.ref ? ['--branch', repo.ref] : [])];

  try {
    await git.clone(repo.url, tmpDir, cloneArgs);
  } catch (err) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw new Error(`Failed to clone repository: ${repo.url}\n${err}`);
  }

  return {
    localPath: tmpDir,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

/**
 * Reads the dependencies repository using the given adapter and produces
 * a normalized DependenciesFile (the in-memory equivalent of dependencies.yaml).
 */
export async function readRepositoryDeps(
  localPath: string,
  adapter: ITechnologyAdapter,
): Promise<DependenciesFile> {
  const deps = await adapter.readDependencies(localPath);
  const dependencies: DependenciesFile['dependencies'] = {};
  for (const dep of deps) {
    dependencies[dep.name] = { version: dep.version, dev: dep.dev };
  }
  return { technology: adapter.name, dependencies };
}

/**
 * Writes the normalized dependencies to a temporary dependencies.yaml file.
 * Returns the file path.
 */
export function writeDependenciesYaml(depsFile: DependenciesFile, dir?: string): string {
  const targetDir = dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'envy-deps-'));
  const filePath = path.join(targetDir, 'dependencies.yaml');
  fs.writeFileSync(filePath, yaml.dump(depsFile), 'utf-8');
  return filePath;
}

//