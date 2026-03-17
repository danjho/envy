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
    typescript: { version: '5.4.2', dev: true },
  },
};

// ── setup ──────────────────────────────────────────────────────────────────

let program: Command;

beforeAll(() => {
  const { addCommand } = require('./add');
  program = new Command();
  program.exitOverride();
  program.addCommand(addCommand);
});

beforeEach(() => {
  jest.clearAllMocks();
  mockLoadConfig.mockReturnValue(baseConfig);
  mockGetAdapter.mockReturnValue(mockAdapter as any);
  mockFetchRepository.mockResolvedValue({ localPath: '/mock/repo', cleanup: mockCleanup });
  mockReadRepositoryDeps.mockResolvedValue(centralDeps);
  mockInstall.mockResolvedValue(undefined);
});

let exitSpy: jest.SpyInstance;
beforeAll(() => {
  exitSpy = jest.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
    throw new Error(`process.exit(${code ?? 0})`);
  }) as jest.SpyInstance;
});
afterAll(() => exitSpy.mockRestore());

// ── tests ──────────────────────────────────────────────────────────────────

describe('add command', () => {
  it('installs a prod dependency found in central deps', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      await program.parseAsync(['add', 'react'], { from: 'user' });

      expect(mockInstall).toHaveBeenCalledWith(
        expect.any(String), // process.cwd()
        'react',
        '18.3.1',
        false, // not dev
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('installs as dev when -D flag is passed', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      await program.parseAsync(['add', '-D', 'react'], { from: 'user' });

      expect(mockInstall).toHaveBeenCalledWith(
        expect.any(String),
        'react',
        '18.3.1',
        true, // dev because -D
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('installs as dev when entry.dev is true (typescript)', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    try {
      await program.parseAsync(['add', 'typescript'], { from: 'user' });

      expect(mockInstall).toHaveBeenCalledWith(
        expect.any(String),
        'typescript',
        '5.4.2',
        true, // dev from entry
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('exits with code 1 when package not found in central deps', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await expect(
      program.parseAsync(['add', 'nonexistent-pkg'], { from: 'user' })
    ).rejects.toThrow('process.exit(1)');
  });

  it('cleanup is always called on success', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await program.parseAsync(['add', 'react'], { from: 'user' });
    expect(mockCleanup).toHaveBeenCalled();
  });

  it('cleanup is always called when package not found', async () => {
    jest.spyOn(console, 'log').mockImplementation();
    await expect(
      program.parseAsync(['add', 'unknown'], { from: 'user' })
    ).rejects.toThrow('process.exit(1)');
    expect(mockCleanup).toHaveBeenCalled();
  });
});
