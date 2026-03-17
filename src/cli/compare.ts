import type { ITechnologyAdapter } from '../contracts/technology';
import type { DependenciesFile } from '../repository';

export type DepResult = {
  package: string;
  expected: string | null;
  installed: string;
  status: 'ok' | 'mismatch' | 'untracked';
  dev: boolean;
};

export async function compareProjectDeps(
  adapter: ITechnologyAdapter,
  centralDeps: DependenciesFile,
  projectRoot: string,
): Promise<DepResult[]> {
  const projectDeps = await adapter.readDependencies(projectRoot);
  const results: DepResult[] = [];

  for (const dep of projectDeps) {
    const central = centralDeps.dependencies[dep.name];
    if (!central) {
      results.push({ package: dep.name, expected: null, installed: dep.version, status: 'untracked', dev: dep.dev });
      continue;
    }
    results.push({
      package: dep.name,
      expected: central.version,
      installed: dep.version,
      status: dep.version === central.version ? 'ok' : 'mismatch',
      dev: dep.dev,
    });
  }

  return results;
}
