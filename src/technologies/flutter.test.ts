import path from 'path';
import { FlutterAdapter } from './flutter';

jest.mock('execa');
import execa from 'execa';
const mockExeca = execa as jest.MockedFunction<typeof execa>;

const FIXTURES = path.join(__dirname, '../__fixtures__');

describe('FlutterAdapter', () => {
  const adapter = new FlutterAdapter();

  beforeEach(() => {
    mockExeca.mockResolvedValue({} as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('detects a flutter project', async () => {
    expect(await adapter.detect(path.join(FIXTURES, 'deps-flutter'))).toBe(true);
    expect(await adapter.detect(path.join(FIXTURES, 'deps-node'))).toBe(false);
  });

  it('reads dependencies from pubspec.yaml (directory path)', async () => {
    const deps = await adapter.readDependencies(path.join(FIXTURES, 'deps-flutter'));

    expect(deps).toContainEqual({ name: 'dio',           version: '5.4.3+1', dev: false });
    expect(deps).toContainEqual({ name: 'provider',      version: '6.1.2',   dev: false });
    expect(deps).toContainEqual({ name: 'flutter_lints', version: '3.0.2',   dev: true  });
    expect(deps).toContainEqual({ name: 'build_runner',  version: '2.4.8',   dev: true  });
  });

  it('skips sdk entries (flutter, dart)', async () => {
    const deps = await adapter.readDependencies(path.join(FIXTURES, 'deps-flutter'));
    const names = deps.map((d) => d.name);
    expect(names).not.toContain('flutter');
    expect(names).not.toContain('flutter_test');
  });

  it('reads dependencies when path ends with pubspec.yaml (file path)', async () => {
    const filePath = path.join(FIXTURES, 'deps-flutter', 'pubspec.yaml');
    const deps = await adapter.readDependencies(filePath);

    expect(deps).toContainEqual({ name: 'dio',     version: '5.4.3+1', dev: false });
    expect(deps).toContainEqual({ name: 'flutter_lints', version: '3.0.2', dev: true });
  });

  it('returns empty array when pubspec.yaml has no dependencies or dev_dependencies', async () => {
    const fs = require('fs') as typeof import('fs');
    const os = require('os') as typeof import('os');
    const pathMod = require('path') as typeof import('path');
    const yaml = require('js-yaml') as typeof import('js-yaml');

    const tmpDir = fs.mkdtempSync(pathMod.join(os.tmpdir(), 'envy-test-flutter-'));
    try {
      fs.writeFileSync(
        pathMod.join(tmpDir, 'pubspec.yaml'),
        yaml.dump({ name: 'empty_project', version: '1.0.0' }),
      );
      const deps = await adapter.readDependencies(tmpDir);
      expect(deps).toEqual([]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('install calls execa with flutter pub add (prod)', async () => {
    await adapter.install('/some/project', 'dio', '5.4.3+1', false);
    expect(mockExeca).toHaveBeenCalledWith(
      'flutter',
      ['pub', 'add', 'dio:5.4.3+1'],
      { cwd: '/some/project', stdio: 'inherit' },
    );
  });

  it('install calls execa with --dev flag when dev=true', async () => {
    await adapter.install('/some/project', 'flutter_lints', '3.0.2', true);
    expect(mockExeca).toHaveBeenCalledWith(
      'flutter',
      ['pub', 'add', 'flutter_lints:3.0.2', '--dev'],
      { cwd: '/some/project', stdio: 'inherit' },
    );
  });
});
