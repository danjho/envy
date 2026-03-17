import path from 'path';
import { FlutterAdapter } from '../src/technologies/flutter';

const FIXTURES = path.join(__dirname, 'fixtures');

describe('FlutterAdapter', () => {
  const adapter = new FlutterAdapter();

  it('detects a flutter project', async () => {
    expect(await adapter.detect(path.join(FIXTURES, 'deps-flutter'))).toBe(true);
    expect(await adapter.detect(path.join(FIXTURES, 'deps-node'))).toBe(false);
  });

  it('reads dependencies from pubspec.yaml', async () => {
    const deps = await adapter.readDependencies(path.join(FIXTURES, 'deps-flutter'));

    expect(deps).toContainEqual({ name: 'dio',          version: '5.4.3+1', dev: false });
    expect(deps).toContainEqual({ name: 'provider',     version: '6.1.2',   dev: false });
    expect(deps).toContainEqual({ name: 'flutter_lints',version: '3.0.2',   dev: true  });
    expect(deps).toContainEqual({ name: 'build_runner', version: '2.4.8',   dev: true  });
  });

  it('skips sdk entries (flutter, dart)', async () => {
    const deps = await adapter.readDependencies(path.join(FIXTURES, 'deps-flutter'));
    const names = deps.map((d) => d.name);
    expect(names).not.toContain('flutter');
    expect(names).not.toContain('flutter_test');
  });
});
