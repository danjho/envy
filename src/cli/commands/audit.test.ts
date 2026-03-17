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

// ── setup ──────────────────────────────────────────────────────────────────

let program: Command;

beforeAll(() => {
  const { auditCommand } = require('./audit');
  program = new Command();
  program.exitOverride();
  program.addCommand(auditCommand);
});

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

describe('audit command', () => {
  it('outputs a JSON report when all deps are ok', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([makeResult({ status: 'ok' })]);
      await program.parseAsync(['audit'], { from: 'user' });

      const jsonCall = consoleSpy.mock.calls.find((c) => {
        try { JSON.parse(c[0]); return true; } catch { return false; }
      });
      expect(jsonCall).toBeDefined();
      const report = JSON.parse(jsonCall![0]);
      expect(report).toHaveProperty('summary');
      expect(report.summary.ok).toBe(1);
      expect(report.summary.mismatches).toBe(0);
      expect(report.summary.untracked).toBe(0);
      expect(report).toHaveProperty('timestamp');
      expect(report).toHaveProperty('config');
      expect(report).toHaveProperty('dependencies');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('exits with code 1 when there are mismatches', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([
        makeResult({ status: 'mismatch', installed: '17.0.0' }),
      ]);
      await expect(program.parseAsync(['audit'], { from: 'user' })).rejects.toThrow('process.exit(1)');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('exits with code 1 when there are untracked deps', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([
        makeResult({ status: 'untracked', expected: null }),
      ]);
      await expect(program.parseAsync(['audit'], { from: 'user' })).rejects.toThrow('process.exit(1)');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('report includes correct summary counts', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      mockCompareProjectDeps.mockResolvedValue([
        makeResult({ package: 'react', status: 'ok' }),
        makeResult({ package: 'lodash', status: 'mismatch', installed: '4.0.0' }),
        makeResult({ package: 'axios', status: 'untracked', expected: null }),
      ]);
      await expect(program.parseAsync(['audit'], { from: 'user' })).rejects.toThrow('process.exit(1)');

      const jsonCall = consoleSpy.mock.calls.find((c) => {
        try { JSON.parse(c[0]); return true; } catch { return false; }
      });
      const report = JSON.parse(jsonCall![0]);
      expect(report.summary.total).toBe(3);
      expect(report.summary.ok).toBe(1);
      expect(report.summary.mismatches).toBe(1);
      expect(report.summary.untracked).toBe(1);
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('cleanup is always called', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await program.parseAsync(['audit'], { from: 'user' });
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('cleanup is called even when issues cause exit', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    mockCompareProjectDeps.mockResolvedValue([
      makeResult({ status: 'mismatch', installed: '17.0.0' }),
    ]);
    await expect(program.parseAsync(['audit'], { from: 'user' })).rejects.toThrow('process.exit(1)');
    expect(mockCleanup).toHaveBeenCalled();
  });
});
