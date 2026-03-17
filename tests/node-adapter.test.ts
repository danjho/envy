import path from 'path';
import { NodeAdapter } from '../src/technologies/node';

const FIXTURES = path.join(__dirname, 'fixtures');

describe('NodeAdapter', () => {
  const adapter = new NodeAdapter();

  it('detects a node project', async () => {
    expect(await adapter.detect(path.join(FIXTURES, 'deps-node'))).toBe(true);
    expect(await adapter.detect(path.join(FIXTURES, 'deps-flutter'))).toBe(false);
  });

  it('reads dependencies from package.json', async () => {
    const deps = await adapter.readDependencies(path.join(FIXTURES, 'deps-node'));

    expect(deps).toContainEqual({ name: 'react',    version: '18.3.1',  dev: false });
    expect(deps).toContainEqual({ name: 'lodash',   version: '4.17.21', dev: false });
    expect(deps).toContainEqual({ name: 'typescript', version: '5.4.2', dev: true  });
    expect(deps).toContainEqual({ name: 'eslint',   version: '8.57.0',  dev: true  });
  });
});
