import path from 'path';
import { getAdapter, detectAdapter } from './index';

const FIXTURES = path.join(__dirname, '../__fixtures__');

describe('technologies/index', () => {
  describe('getAdapter', () => {
    it('returns NodeAdapter for "node"', () => {
      const adapter = getAdapter('node');
      expect(adapter.name).toBe('node');
    });

    it('returns FlutterAdapter for "flutter"', () => {
      const adapter = getAdapter('flutter');
      expect(adapter.name).toBe('flutter');
    });

    it('throws for unknown technology', () => {
      expect(() => getAdapter('rust')).toThrow('Unknown technology "rust"');
      expect(() => getAdapter('rust')).toThrow('Supported:');
    });
  });

  describe('detectAdapter', () => {
    it('detects node from a node project', async () => {
      const adapter = await detectAdapter(path.join(FIXTURES, 'deps-node'));
      expect(adapter.name).toBe('node');
    });

    it('detects flutter from a flutter project', async () => {
      const adapter = await detectAdapter(path.join(FIXTURES, 'deps-flutter'));
      expect(adapter.name).toBe('flutter');
    });

    it('throws when no technology is detected', async () => {
      await expect(detectAdapter('/tmp')).rejects.toThrow('Could not detect technology');
    });

    it('throws when multiple technologies are detected', async () => {
      await expect(detectAdapter(path.join(FIXTURES, 'deps-both'))).rejects.toThrow(
        'Multiple technologies detected',
      );
    });
  });
});
