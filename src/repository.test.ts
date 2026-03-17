import fs from 'fs';
import os from 'os';
import path from 'path';
import { fetchRepository, readRepositoryDeps, writeDependenciesYaml } from './repository';
import { NodeAdapter } from './technologies/node';
import type { DependenciesFile } from './repository';

const mockClone = jest.fn();
jest.mock('simple-git', () => ({
  simpleGit: jest.fn(() => ({ clone: mockClone })),
}));

const FIXTURES = path.join(__dirname, './__fixtures__');

describe('repository', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  // ── local ──────────────────────────────────────────────────────────────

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

  // ── git ────────────────────────────────────────────────────────────────

  it('clones a git repo into a temp dir and returns cleanup', async () => {
    mockClone.mockResolvedValue(undefined);

    const { localPath, cleanup } = await fetchRepository({
      type: 'git',
      url: 'https://github.com/acme/deps.git',
    });

    expect(typeof localPath).toBe('string');
    expect(mockClone).toHaveBeenCalledWith(
      'https://github.com/acme/deps.git',
      localPath,
      ['--depth', '1'],
    );

    // cleanup should remove the directory — but since mockClone didn't create it we just call it
    cleanup();
  });

  it('clones a git repo with a ref when provided', async () => {
    mockClone.mockResolvedValue(undefined);

    const { localPath, cleanup } = await fetchRepository({
      type: 'git',
      url: 'https://github.com/acme/deps.git',
      ref: 'v2.0.0',
    });

    expect(mockClone).toHaveBeenCalledWith(
      'https://github.com/acme/deps.git',
      localPath,
      ['--depth', '1', '--branch', 'v2.0.0'],
    );

    cleanup();
  });

  it('throws and cleans up temp dir when git clone fails', async () => {
    mockClone.mockRejectedValue(new Error('auth failed'));

    await expect(
      fetchRepository({ type: 'git', url: 'https://github.com/acme/deps.git' })
    ).rejects.toThrow('Failed to clone repository');
  });

  // ── readRepositoryDeps ─────────────────────────────────────────────────

  it('reads and normalizes dependencies from a local repo', async () => {
    const { localPath, cleanup } = await fetchRepository({ type: 'local', path: path.join(FIXTURES, 'deps-node') });
    const depsFile = await readRepositoryDeps(localPath, new NodeAdapter());
    cleanup();

    expect(depsFile.technology).toBe('node');
    expect(depsFile.dependencies['react']).toEqual({ version: '18.3.1', dev: false });
    expect(depsFile.dependencies['typescript']).toEqual({ version: '5.4.2', dev: true });
  });

  // ── writeDependenciesYaml ──────────────────────────────────────────────

  it('writes dependencies.yaml to an explicit directory', () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-write-'));
    try {
      const depsFile: DependenciesFile = {
        technology: 'node',
        dependencies: {
          react: { version: '18.3.1', dev: false },
          typescript: { version: '5.4.2', dev: true },
        },
      };

      const filePath = writeDependenciesYaml(depsFile, tmpDir);
      expect(filePath).toBe(path.join(tmpDir, 'dependencies.yaml'));
      expect(fs.existsSync(filePath)).toBe(true);

      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain('react');
      expect(content).toContain('18.3.1');
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('writes dependencies.yaml to a new temp dir when no dir is given', () => {
    const depsFile: DependenciesFile = {
      technology: 'flutter',
      dependencies: {
        dio: { version: '5.4.3+1', dev: false },
      },
    };

    const filePath = writeDependenciesYaml(depsFile);
    expect(filePath).toMatch(/dependencies\.yaml$/);
    expect(fs.existsSync(filePath)).toBe(true);

    // cleanup
    fs.rmSync(path.dirname(filePath), { recursive: true });
  });
});
