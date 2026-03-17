import { Command } from 'commander';

// ── mocks ──────────────────────────────────────────────────────────────────

jest.mock('../../config');
jest.mock('../../repository');
jest.mock('../../technologies');
jest.mock('../compare');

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
import { compareProjectDeps } from '../compare';
import type { DepResult } from '../compare';

const mockLoadConfig = jest.mocked(loadConfig);
const mockFetchRepository = jest.mocked(fetchRepository);
const mockReadRepositoryDeps = jest.mocked(readRepositoryDeps);
const mockGetAdapter = jest.mocked(getAdapter);
const mockCompareProjectDeps = jest.mocked(compareProjectDeps);

// ── helpers ────────────────────────────────────────────────────────────────

const mockCleanup = jest.fn();

const baseConfig = {
  version: 1 as const,
  technology: 'node',
  strict: false,
  repository: { type: 'local' as const, path: '../deps' },
};

const mockAdapter = { name: 'node', detect: jest.fn(), readDependencies: jest.fn(), install: jest.fn() };

function makeResult(overrides: Partial<DepResult> = {}): DepResult {
  return {
    package: 'react',
    expected: '18.3.1',
    installed: '18.3.1',
    status: 'ok',
    dev: false,
    ...overrides,
  };
}

/**
 * Get a fresh checkCommand instance each time so commander's option state
 * (--json) does not bleed across tests.
 */
function getFreshCheckCommand(): Command {
  let cmd!: Command;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cmd = require('./check').checkCommand;
  });
  return cmd;
}

function makeProgram(): Command {
  const p = new Command();
  p.exitOverride();
  p.addCommand(getFreshCheckCommand());
  return p;
}

// ── setup ──────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockLoadConfig.mockReturnValue(baseConfig);
  mockGetAdapter.mockReturnValue(mockAdapter as any);
  mockFetchRepository.mockResolvedValue({ localPath: '/mock/repo', cleanup: mockCleanup });
  mockReadRepositoryDeps.mockResolvedValue({ technology: 'node', dependencies: {} });
  mockCompareProjectDeps.mockResolvedValue([makeResult()]);
});

let exitSpy: jest.SpyInstance;
beforeAll(() => {
  exitSpy = jest.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
    throw new Error(`process.exit(${code ?? 0})`);
  }) as jest.SpyInstance;
});
afterAll(() => exitSpy.mockRestore());

// ── tests ──────────────────────────────────────────────────────────────────

describe('check command', () => {
  it('prints success when all deps match', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([makeResult({ status: 'ok' })]);
      await makeProgram().parseAsync(['check'], { from: 'user' });

      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('All dependencies match');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('prints mismatch warning when mismatches found', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([
        makeResult({ status: 'mismatch', installed: '17.0.0' }),
      ]);
      await makeProgram().parseAsync(['check'], { from: 'user' });

      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('mismatch');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('prints untracked warning when untracked deps found', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([
        makeResult({ status: 'untracked', expected: null }),
      ]);
      await makeProgram().parseAsync(['check'], { from: 'user' });

      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('untracked');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('exits with code 1 when strict mode is on and there are issues', async () => {
    mockLoadConfig.mockReturnValue({ ...baseConfig, strict: true });
    mockCompareProjectDeps.mockResolvedValue([
      makeResult({ status: 'mismatch', installed: '17.0.0' }),
    ]);
    jest.spyOn(console, 'log').mockImplementation();

    await expect(makeProgram().parseAsync(['check'], { from: 'user' })).rejects.toThrow('process.exit(1)');
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('does not exit when strict mode is on but no issues', async () => {
    mockLoadConfig.mockReturnValue({ ...baseConfig, strict: true });
    mockCompareProjectDeps.mockResolvedValue([makeResult({ status: 'ok' })]);
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

    await makeProgram().parseAsync(['check'], { from: 'user' });
    expect(exitSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('outputs JSON when --json flag is passed', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      const results = [makeResult({ status: 'ok' })];
      mockCompareProjectDeps.mockResolvedValue(results);

      await makeProgram().parseAsync(['check', '--json'], { from: 'user' });

      const jsonCall = consoleSpy.mock.calls.find((c) => {
        try { JSON.parse(c[0]); return true; } catch { return false; }
      });
      expect(jsonCall).toBeDefined();
      const parsed = JSON.parse(jsonCall![0]);
      expect(Array.isArray(parsed)).toBe(true);
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('cleanup is always called', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await makeProgram().parseAsync(['check'], { from: 'user' });
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('cleanup is called even when an error occurs', async () => {
    mockCompareProjectDeps.mockRejectedValue(new Error('comparison failed'));
    await expect(makeProgram().parseAsync(['check'], { from: 'user' })).rejects.toThrow('comparison failed');
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('message includes both mismatch and untracked counts', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([
        makeResult({ package: 'react', status: 'mismatch', installed: '17.0.0' }),
        makeResult({ package: 'lodash', status: 'untracked', expected: null }),
      ]);
      await makeProgram().parseAsync(['check'], { from: 'user' });

      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('mismatch');
      expect(output).toContain('untracked');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('prints dev and prod type labels in table', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([
        makeResult({ package: 'react',      status: 'ok', dev: false }),
        makeResult({ package: 'typescript', status: 'ok', dev: true  }),
      ]);
      await makeProgram().parseAsync(['check'], { from: 'user' });

      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('prod');
      expect(output).toContain('dev');
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
