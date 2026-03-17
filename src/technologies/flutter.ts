import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import execa from 'execa';
import type { ITechnologyAdapter, Dependency } from '../contracts/technology';

interface PubspecYaml {
  dependencies?: Record<string, unknown>;
  dev_dependencies?: Record<string, unknown>;
}

function parseVersion(value: unknown): string | null {
  if (typeof value === 'string') return value;
  // skip sdk: flutter / sdk: dart entries
  return null;
}

export class FlutterAdapter implements ITechnologyAdapter {
  readonly name = 'flutter';

  async detect(projectRoot: string): Promise<boolean> {
    return fs.existsSync(path.join(projectRoot, 'pubspec.yaml'));
  }

  async readDependencies(projectPath: string): Promise<Dependency[]> {
    const file = projectPath.endsWith('pubspec.yaml')
      ? projectPath
      : path.join(projectPath, 'pubspec.yaml');

    const pubspec = yaml.load(fs.readFileSync(file, 'utf-8')) as PubspecYaml;
    const deps: Dependency[] = [];

    for (const [name, value] of Object.entries(pubspec.dependencies ?? {})) {
      const version = parseVersion(value);
      if (version) deps.push({ name, version, dev: false });
    }
    for (const [name, value] of Object.entries(pubspec.dev_dependencies ?? {})) {
      const version = parseVersion(value);
      if (version) deps.push({ name, version, dev: true });
    }

    return deps;
  }

  async install(projectRoot: string, name: string, version: string, dev: boolean): Promise<void> {
    const spec = `${name}:${version}`;
    await execa('flutter', ['pub', 'add', spec, ...(dev ? ['--dev'] : [])], {
      cwd: projectRoot,
      stdio: 'inherit',
    });
  }
}
