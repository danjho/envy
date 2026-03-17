import fs from 'fs';
import os from 'os';
import path from 'path';
import { NodeAdapter } from './node';

jest.mock('execa');
import execa from 'execa';
const mockExeca = execa as jest.MockedFunction<typeof execa>;

const FIXTURES = path.join(__dirname, '../__fixtures__');

describe('NodeAdapter', () => {
  const adapter = new NodeAdapter();

  beforeEach(() => {
    mockExeca.mockResolvedValue({} as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('detects a node project', async () => {
    expect(await adapter.detect(path.join(FIXTURES, 'deps-node'))).toBe(true);
    expect(await adapter.detect(path.join(FIXTURES, 'deps-flutter'))).toBe(false);
  });

  it('reads dependencies from package.json (directory path)', async () => {
    const deps = await adapter.readDependencies(path.join(FIXTURES, 'deps-node'));

    expect(deps).toContainEqual({ name: 'react',      version: '18.3.1',  dev: false });
    expect(deps).toContainEqual({ name: 'lodash',     version: '4.17.21', dev: false });
    expect(deps).toContainEqual({ name: 'typescript', version: '5.4.2',   dev: true  });
    expect(deps).toContainEqual({ name: 'eslint',     version: '8.57.0',  dev: true  });
  });

  it('reads dependencies when path ends with package.json (file path)', async () => {
    const filePath = path.join(FIXTURES, 'deps-node', 'package.json');
    const deps = await adapter.readDependencies(filePath);

    expect(deps).toContainEqual({ name: 'react', version: '18.3.1', dev: false });
    expect(deps).toContainEqual({ name: 'typescript', version: '5.4.2', dev: true });
  });

  it('returns empty array when package.json has no dependencies or devDependencies', async () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-node-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'empty', version: '1.0.0' }));
      const deps = await adapter.readDependencies(tmpDir);
      expect(deps).toEqual([]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('install calls execa with npm args (no lock files)', async () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-node-'));
    try {
      await adapter.install(tmpDir, 'lodash', '4.17.21', false);
      expect(mockExeca).toHaveBeenCalledWith(
        'npm',
        ['install', 'lodash@4.17.21', '--save', '--save-exact'],
        { cwd: tmpDir, stdio: 'inherit' },
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('install calls execa with npm --save-dev when dev=true', async () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-node-'));
    try {
      await adapter.install(tmpDir, 'typescript', '5.4.2', true);
      expect(mockExeca).toHaveBeenCalledWith(
        'npm',
        ['install', 'typescript@5.4.2', '--save-dev', '--save-exact'],
        { cwd: tmpDir, stdio: 'inherit' },
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('install uses yarn when yarn.lock is present', async () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-node-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'yarn.lock'), '');
      await adapter.install(tmpDir, 'react', '18.3.1', false);
      expect(mockExeca).toHaveBeenCalledWith(
        'yarn',
        ['add', 'react@18.3.1', '--exact'],
        { cwd: tmpDir, stdio: 'inherit' },
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('install uses yarn with --dev flag when dev=true and yarn.lock present', async () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-node-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'yarn.lock'), '');
      await adapter.install(tmpDir, 'eslint', '8.57.0', true);
      expect(mockExeca).toHaveBeenCalledWith(
        'yarn',
        ['add', 'eslint@8.57.0', '--dev', '--exact'],
        { cwd: tmpDir, stdio: 'inherit' },
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('install uses pnpm when pnpm-lock.yaml is present', async () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-node-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
      await adapter.install(tmpDir, 'axios', '1.7.2', false);
      expect(mockExeca).toHaveBeenCalledWith(
        'pnpm',
        ['add', 'axios@1.7.2', '--save-exact'],
        { cwd: tmpDir, stdio: 'inherit' },
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('install uses pnpm with --save-dev when dev=true and pnpm-lock.yaml present', async () => {
    let tmpDir: string;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-node-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
      await adapter.install(tmpDir, 'typescript', '5.4.2', true);
      expect(mockExeca).toHaveBeenCalledWith(
        'pnpm',
        ['add', 'typescript@5.4.2', '--save-dev', '--save-exact'],
        { cwd: tmpDir, stdio: 'inherit' },
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });
});
