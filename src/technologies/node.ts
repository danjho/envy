import fs from 'fs';
import path from 'path';
import execa from 'execa';
import type { ITechnologyAdapter, Dependency } from '../contracts/technology';

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export class NodeAdapter implements ITechnologyAdapter {
  readonly name = 'node';

  async detect(projectRoot: string): Promise<boolean> {
    return fs.existsSync(path.join(projectRoot, 'package.json'));
  }

  async readDependencies(projectPath: string): Promise<Dependency[]> {
    const file = projectPath.endsWith('package.json')
      ? projectPath
      : path.join(projectPath, 'package.json');

    const pkg: PackageJson = JSON.parse(fs.readFileSync(file, 'utf-8'));
    const deps: Dependency[] = [];

    for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
      deps.push({ name, version, dev: false });
    }
    for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
      deps.push({ name, version, dev: true });
    }

    return deps;
  }

  async install(projectRoot: string, name: string, version: string, dev: boolean): Promise<void> {
    const pm = this.detectPackageManager(projectRoot);
    const spec = `${name}@${version}`;

    const args: Record<string, string[]> = {
      npm:  ['install', spec, dev ? '--save-dev' : '--save', '--save-exact'],
      yarn: ['add', spec, ...(dev ? ['--dev'] : []), '--exact'],
      pnpm: ['add', spec, ...(dev ? ['--save-dev'] : []), '--save-exact'],
    };

    await execa(pm, args[pm]!, { cwd: projectRoot, stdio: 'inherit' });
  }

  private detectPackageManager(projectRoot: string): string {
    if (fs.existsSync(path.join(projectRoot, 'pnpm-lock.yaml'))) return 'pnpm';
    if (fs.existsSync(path.join(projectRoot, 'yarn.lock')))      return 'yarn';
    return 'npm';
  }
}
