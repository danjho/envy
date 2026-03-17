import { Command } from 'commander';

// ── mocks ──────────────────────────────────────────────────────────────────

jest.mock('../../config');
jest.mock('../../repository');
jest.mock('../../technologies');

jest.mock('ora', () => {
  const spinner = {
    start: jest.fn().mockReturnThis(),
    stop: jest.fn().mockReturnThis(),
    succeed: jest.fn().mockReturnThis(),
    fail: jest.fn().mockReturnThis(),
    text: '',
  };
  return jest.fn(() => spinner);
});

jest.mock('chalk', () => {
  const id = (s: string) => s;
  return { red: id, green: id, yellow: id, bold: id, dim: id, cyan: id };
});

// ── imports (after mocks) ──────────────────────────────────────────────────

import { loadConfig } from '../../config';
import { fetchRepository, readRepositoryDeps } from '../../repository';
import { getAdapter } from '../../technologies';

const mockLoadConfig = jest.mocked(loadConfig);
const mockFetchRepository = jest.mocked(fetchRepository);
const mockReadRepositoryDeps = jest.mocked(readRepositoryDeps);
const mockGetAdapter = jest.mocked(getAdapter);

// ── helpers ────────────────────────────────────────────────────────────────

const mockCleanup = jest.fn();

const baseConfig = {
  version: 1 as const,
  technology: 'node',
  strict: false,
  repository: { type: 'local' as const, path: '../deps' },
};

const mockAdapter = { name: 'node', detect: jest.fn(), readDependencies: jest.fn(), install: jest.fn() };

const sampleDeps = {
  technology: 'node',
  dependencies: {
    react:      { version: '18.3.1',  dev: false },
    typescript: { version: '5.4.2',   dev: true  },
    lodash:     { version: '4.17.21', dev: false },
  },
};

/**
 * Get a fresh listCommand instance using jest.isolateModules so that commander's
 * option state does not leak between tests (the singleton Command remembers
 * parsed option values).
 */
function getFreshListCommand(): Command {
  let cmd!: Command;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cmd = require('./list').listCommand;
  });
  return cmd;
}

function makeProgram(): Command {
  const p = new Command();
  p.exitOverride();
  p.addCommand(getFreshListCommand());
  return p;
}

// ── setup ──────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockLoadConfig.mockReturnValue(baseConfig);
  mockGetAdapter.mockReturnValue(mockAdapter as any);
  mockFetchRepository.mockResolvedValue({ localPath: '/mock/repo', cleanup: mockCleanup });
  mockReadRepositoryDeps.mockResolvedValue(sampleDeps);
});

// ── tests ──────────────────────────────────────────────────────────────────

describe('list command', () => {
  it('prints a table of packages', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      await makeProgram().parseAsync(['list'], { from: 'user' });

      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('react');
      expect(output).toContain('18.3.1');
      expect(output).toContain('typescript');
      expect(output).toContain('Package');
      expect(output).toContain('Version');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('prints "No packages" message when dependencies are empty', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockReadRepositoryDeps.mockResolvedValue({ technology: 'node', dependencies: {} });
      await makeProgram().parseAsync(['list'], { from: 'user' });

      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('No packages found');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('outputs JSON when --json flag is passed', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      await makeProgram().parseAsync(['list', '--json'], { from: 'user' });

      const jsonCall = consoleSpy.mock.calls.find((c) => {
        try { JSON.parse(c[0]); return true; } catch { return false; }
      });
      expect(jsonCall).toBeDefined();
      const parsed = JSON.parse(jsonCall![0]);
      expect(parsed).toHaveProperty('react');
      expect(parsed.react).toEqual({ version: '18.3.1', dev: false });
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('cleanup is always called', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await makeProgram().parseAsync(['list'], { from: 'user' });
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('cleanup is called when deps are empty', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    mockReadRepositoryDeps.mockResolvedValue({ technology: 'node', dependencies: {} });
    await makeProgram().parseAsync(['list'], { from: 'user' });
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('prints count of packages at the bottom of table', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      await makeProgram().parseAsync(['list'], { from: 'user' });
      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('3 package(s)');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('labels dev packages as "dev" and prod as "prod"', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      await makeProgram().parseAsync(['list'], { from: 'user' });
      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('prod');
      expect(output).toContain('dev');
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
