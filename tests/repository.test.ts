import path from 'path';
import { fetchRepository, readRepositoryDeps } from '../src/repository';
import { NodeAdapter } from '../src/technologies/node';

const FIXTURES = path.join(__dirname, 'fixtures');

describe('repository', () => {
  it('fetches a local repository and returns its path', async () => {
    const localPath = path.join(FIXTURES, 'deps-node');
    const { localPath: resolved, cleanup } = await fetchRepository({ type: 'local', path: localPath });
    expect(resolved).toBe(localPath);
    cleanup(); // no-op for local
  });

  it('throws when local path does not exist', async () => {
    await expect(
      fetchRepository({ type: 'local', path: '/nonexistent/path' })
    ).rejects.toThrow('not found');
  });

  it('reads and normalizes dependencies from a local repo', async () => {
    const { localPath, cleanup } = await fetchRepository({ type: 'local', path: path.join(FIXTURES, 'deps-node') });
    const depsFile = await readRepositoryDeps(localPath, new NodeAdapter());
    cleanup();

    expect(depsFile.technology).toBe('node');
    expect(depsFile.dependencies['react']).toEqual({ version: '18.3.1', dev: false });
    expect(depsFile.dependencies['typescript']).toEqual({ version: '5.4.2', dev: true });
  });
});
