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

const mockInstall = jest.fn();
const mockAdapter = {
  name: 'node',
  detect: jest.fn(),
  readDependencies: jest.fn(),
  install: mockInstall,
};

const centralDeps = {
  technology: 'node',
  dependencies: {
    react: { version: '18.3.1', dev: false },
    lodash: { version: '4.17.21', dev: false },
  },
};

function makeResult(overrides: Partial<DepResult> = {}): DepResult {
  return {
    package: 'react',
    expected: '18.3.1',
    installed: '17.0.0',
    status: 'mismatch',
    dev: false,
    ...overrides,
  };
}

// ── setup ──────────────────────────────────────────────────────────────────

let program: Command;

beforeAll(() => {
  const { updateCommand } = require('./update');
  program = new Command();
  program.exitOverride();
  program.addCommand(updateCommand);
});

beforeEach(() => {
  jest.clearAllMocks();
  mockLoadConfig.mockReturnValue(baseConfig);
  mockGetAdapter.mockReturnValue(mockAdapter as any);
  mockFetchRepository.mockResolvedValue({ localPath: '/mock/repo', cleanup: mockCleanup });
  mockReadRepositoryDeps.mockResolvedValue(centralDeps);
  mockInstall.mockResolvedValue(undefined);
  mockCompareProjectDeps.mockResolvedValue([]);
});

let exitSpy: jest.SpyInstance;
beforeAll(() => {
  exitSpy = jest.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
    throw new Error(`process.exit(${code ?? 0})`);
  }) as jest.SpyInstance;
});
afterAll(() => exitSpy.mockRestore());

// ── tests ──────────────────────────────────────────────────────────────────

describe('update command', () => {
  it('updates a named package that exists in central deps', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await program.parseAsync(['update', 'react'], { from: 'user' });

    expect(mockInstall).toHaveBeenCalledWith(
      expect.any(String),
      'react',
      '18.3.1',
      false,
    );
  });

  it('exits with code 1 when named package not found in central deps', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await expect(
      program.parseAsync(['update', 'nonexistent'], { from: 'user' })
    ).rejects.toThrow('process.exit(1)');
  });

  it('updates all mismatched packages when no package name is given', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    mockCompareProjectDeps.mockResolvedValue([
      makeResult({ package: 'react', expected: '18.3.1', installed: '17.0.0' }),
      makeResult({ package: 'lodash', expected: '4.17.21', installed: '4.0.0' }),
    ]);

    await program.parseAsync(['update'], { from: 'user' });

    expect(mockInstall).toHaveBeenCalledTimes(2);
    expect(mockInstall).toHaveBeenCalledWith(expect.any(String), 'react', '18.3.1', false);
    expect(mockInstall).toHaveBeenCalledWith(expect.any(String), 'lodash', '4.17.21', false);
  });

  it('prints success and does not call install when no mismatches exist', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    mockCompareProjectDeps.mockResolvedValue([
      makeResult({ status: 'ok', installed: '18.3.1' }),
    ]);

    await program.parseAsync(['update'], { from: 'user' });

    expect(mockInstall).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('cleanup is always called on success', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await program.parseAsync(['update', 'react'], { from: 'user' });
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('cleanup is called when package not found', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await expect(
      program.parseAsync(['update', 'nonexistent'], { from: 'user' })
    ).rejects.toThrow('process.exit(1)');
    expect(mockCleanup).toHaveBeenCalled();
  });
});
