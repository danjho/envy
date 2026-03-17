import path from 'path';
import { compareProjectDeps } from './compare';
import { NodeAdapter } from '../technologies/node';
import type { ITechnologyAdapter } from '../contracts/technology';
import type { DependenciesFile } from '../repository';

const FIXTURES = path.join(__dirname, '../__fixtures__');
const adapter = new NodeAdapter();

const centralDeps: DependenciesFile = {
  technology: 'node',
  dependencies: {
    react:      { version: '18.3.1',  dev: false },
    lodash:     { version: '4.17.21', dev: false },
    axios:      { version: '1.7.2',   dev: false },
    typescript: { version: '5.4.2',   dev: true  },
    eslint:     { version: '8.57.0',  dev: true  },
  },
};

describe('compareProjectDeps', () => {
  it('marks matching versions as ok', async () => {
    const results = await compareProjectDeps(adapter, centralDeps, path.join(FIXTURES, 'deps-node'));
    const ok = results.filter((r) => r.status === 'ok');
    expect(ok.map((r) => r.package)).toEqual(expect.arrayContaining(['react', 'lodash', 'axios', 'typescript', 'eslint']));
  });

  it('marks version differences as mismatch', async () => {
    const central: DependenciesFile = {
      ...centralDeps,
      dependencies: {
        ...centralDeps.dependencies,
        react: { version: '19.0.0', dev: false },
      },
    };

    const results = await compareProjectDeps(adapter, central, path.join(FIXTURES, 'deps-node'));
    const mismatch = results.find((r) => r.package === 'react');
    expect(mismatch?.status).toBe('mismatch');
    expect(mismatch?.expected).toBe('19.0.0');
    expect(mismatch?.installed).toBe('18.3.1');
  });

  it('marks packages not in central as untracked', async () => {
    const central: DependenciesFile = {
      technology: 'node',
      dependencies: {
        react: { version: '18.3.1', dev: false },
      },
    };

    const results = await compareProjectDeps(adapter, central, path.join(FIXTURES, 'deps-node'));
    const untracked = results.filter((r) => r.status === 'untracked');
    expect(untracked.map((r) => r.package)).toEqual(expect.arrayContaining(['lodash', 'axios', 'typescript', 'eslint']));
  });

  it('returns empty when project has no dependencies', async () => {
    const emptyAdapter: ITechnologyAdapter = {
      name: 'node',
      detect: async () => false,
      readDependencies: async () => [],
      install: async () => {},
    };

    const results = await compareProjectDeps(emptyAdapter, centralDeps, '.');
    expect(results).toHaveLength(0);
  });

  it('preserves dev flag from project dependency', async () => {
    const results = await compareProjectDeps(adapter, centralDeps, path.join(FIXTURES, 'deps-node'));
    const ts = results.find((r) => r.package === 'typescript');
    expect(ts?.dev).toBe(true);

    const react = results.find((r) => r.package === 'react');
    expect(react?.dev).toBe(false);
  });
});
