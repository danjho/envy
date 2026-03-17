import fs from 'fs';
import os from 'os';
import path from 'path';
import { writeConfig, loadConfig } from './config';

describe('config', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'envy-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true });
  });

  it('writes and reads back a local config', () => {
    const config = {
      version: 1 as const,
      technology: 'node',
      strict: false,
      repository: { type: 'local' as const, path: '../deps' },
    };

    writeConfig(tmpDir, config);
    const loaded = loadConfig(tmpDir);
    expect(loaded).toEqual(config);
  });

  it('writes and reads back a git config with ref', () => {
    const config = {
      version: 1 as const,
      technology: 'flutter',
      strict: true,
      repository: { type: 'git' as const, url: 'https://github.com/acme/deps.git', ref: 'v2.0.0' },
    };

    writeConfig(tmpDir, config);
    const loaded = loadConfig(tmpDir);
    expect(loaded).toEqual(config);
  });

  it('throws when config file does not exist', () => {
    expect(() => loadConfig(tmpDir)).toThrow('envy.config.yaml not found');
  });

  it('throws when called with default cwd (no config in process.cwd())', () => {
    // Temporarily switch cwd to a directory without an envy.config.yaml
    const original = process.cwd();
    process.chdir(os.tmpdir());
    try {
      expect(() => loadConfig()).toThrow('envy.config.yaml not found');
    } finally {
      process.chdir(original);
    }
  });
});
