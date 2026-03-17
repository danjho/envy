import { Command } from 'commander';

// ── mocks ──────────────────────────────────────────────────────────────────

jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  existsSync: jest.fn(),
}));

jest.mock('../../config');
jest.mock('../../repository');
jest.mock('../../technologies');

jest.mock('@inquirer/prompts', () => ({
  input: jest.fn(),
  select: jest.fn(),
  confirm: jest.fn(),
}));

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

import fs from 'fs';
import { writeConfig } from '../../config';
import { fetchRepository } from '../../repository';
import { detectAdapter, getAdapter } from '../../technologies';
import { input, select, confirm } from '@inquirer/prompts';

const mockExistsSync = jest.mocked(fs.existsSync);
const mockWriteConfig = jest.mocked(writeConfig);
const mockFetchRepository = jest.mocked(fetchRepository);
const mockDetectAdapter = jest.mocked(detectAdapter);
const mockGetAdapter = jest.mocked(getAdapter);
const mockInput = jest.mocked(input);
const mockSelect = jest.mocked(select);
const mockConfirm = jest.mocked(confirm);

// ── helpers ────────────────────────────────────────────────────────────────

const mockCleanup = jest.fn();
const mockAdapter = { name: 'node', detect: jest.fn(), readDependencies: jest.fn(), install: jest.fn() };

/**
 * Get a fresh initCommand instance each time so that commander's parsed option
 * state does not bleed between tests.
 */
function getFreshInitCommand(): Command {
  let cmd!: Command;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    cmd = require('./init').initCommand;
  });
  return cmd;
}

function makeProgram(): Command {
  const p = new Command();
  p.exitOverride();
  p.addCommand(getFreshInitCommand());
  return p;
}

// ── setup ──────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  // Default: no existing config file
  mockExistsSync.mockReturnValue(false);
  mockFetchRepository.mockResolvedValue({ localPath: '/mock/repo', cleanup: mockCleanup });
  mockGetAdapter.mockReturnValue(mockAdapter as any);
  mockDetectAdapter.mockResolvedValue(mockAdapter as any);
  mockWriteConfig.mockImplementation(() => undefined);
});

let exitSpy: jest.SpyInstance;
beforeAll(() => {
  exitSpy = jest.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
    throw new Error(`process.exit(${code ?? 0})`);
  }) as jest.SpyInstance;
});
afterAll(() => exitSpy.mockRestore());

const suppressConsole = () => jest.spyOn(console, 'log').mockImplementation();

// ── tests ──────────────────────────────────────────────────────────────────

describe('init command', () => {
  it('warns and returns when already initialized without --force', async () => {
    mockExistsSync.mockReturnValue(true);
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(['init', '--repo', 'local/path'], { from: 'user' });
      const output = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(output).toContain('already initialized');
      expect(mockWriteConfig).not.toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('overwrites config when --force is passed', async () => {
    mockExistsSync.mockReturnValue(true);
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', '/local/deps', '--technology', 'node', '--force'],
        { from: 'user' }
      );
      expect(mockWriteConfig).toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('creates a local repository config from --repo local path', async () => {
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', '/path/to/deps', '--technology', 'node'],
        { from: 'user' }
      );
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          repository: { type: 'local', path: '/path/to/deps' },
          technology: 'node',
        }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('creates a git repository config from --repo https:// URL', async () => {
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', 'https://github.com/acme/deps.git', '--technology', 'node'],
        { from: 'user' }
      );
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          repository: { type: 'git', url: 'https://github.com/acme/deps.git' },
          technology: 'node',
        }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('creates a git repository config from --repo git@ URL', async () => {
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', 'git@github.com:acme/deps.git', '--technology', 'node'],
        { from: 'user' }
      );
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          repository: { type: 'git', url: 'git@github.com:acme/deps.git' },
        }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('includes ref in git repository config when --ref is provided', async () => {
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', 'https://github.com/acme/deps.git', '--ref', 'v2.0.0', '--technology', 'node'],
        { from: 'user' }
      );
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          repository: { type: 'git', url: 'https://github.com/acme/deps.git', ref: 'v2.0.0' },
        }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('calls getAdapter to validate when --technology is specified', async () => {
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', '/local/deps', '--technology', 'flutter'],
        { from: 'user' }
      );
      expect(mockGetAdapter).toHaveBeenCalledWith('flutter');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('calls detectAdapter when --technology is not specified', async () => {
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', '/local/deps'],
        { from: 'user' }
      );
      expect(mockDetectAdapter).toHaveBeenCalledWith('/mock/repo');
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('sets strict: true when --strict flag is passed', async () => {
    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(
        ['init', '--repo', '/local/deps', '--technology', 'node', '--strict'],
        { from: 'user' }
      );
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ strict: true }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('exits with code 1 when fetchRepository fails with an Error instance', async () => {
    mockFetchRepository.mockRejectedValue(new Error('network failure'));
    jest.spyOn(console, 'log').mockImplementation();
    await expect(
      makeProgram().parseAsync(
        ['init', '--repo', 'https://github.com/acme/deps.git', '--technology', 'node'],
        { from: 'user' }
      )
    ).rejects.toThrow('process.exit(1)');
  });

  it('exits with code 1 when fetchRepository fails with a non-Error value', async () => {
    mockFetchRepository.mockRejectedValue('plain string error');
    jest.spyOn(console, 'log').mockImplementation();
    await expect(
      makeProgram().parseAsync(
        ['init', '--repo', 'https://github.com/acme/deps.git', '--technology', 'node'],
        { from: 'user' }
      )
    ).rejects.toThrow('process.exit(1)');
  });

  // ── interactive mode ───────────────────────────────────────────────────

  it('interactive: git URL flow', async () => {
    mockSelect
      .mockResolvedValueOnce('git' as any)    // repository type
      .mockResolvedValueOnce('node' as any);  // technology
    mockInput
      .mockResolvedValueOnce('https://github.com/acme/deps.git' as any) // git URL
      .mockResolvedValueOnce('' as any);      // branch (blank = default)
    mockConfirm.mockResolvedValueOnce(false as any); // strict mode

    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(['init'], { from: 'user' });
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          repository: { type: 'git', url: 'https://github.com/acme/deps.git' },
          technology: 'node',
          strict: false,
        }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('interactive: git URL flow with ref', async () => {
    mockSelect
      .mockResolvedValueOnce('git' as any)
      .mockResolvedValueOnce('node' as any);
    mockInput
      .mockResolvedValueOnce('https://github.com/acme/deps.git' as any)
      .mockResolvedValueOnce('v1.0.0' as any); // non-empty branch
    mockConfirm.mockResolvedValueOnce(false as any);

    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(['init'], { from: 'user' });
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          repository: { type: 'git', url: 'https://github.com/acme/deps.git', ref: 'v1.0.0' },
        }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('interactive: local path flow', async () => {
    mockSelect
      .mockResolvedValueOnce('local' as any)    // repository type
      .mockResolvedValueOnce('flutter' as any); // technology
    mockInput.mockResolvedValueOnce('/local/deps' as any); // local path
    mockConfirm.mockResolvedValueOnce(true as any); // strict mode

    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(['init'], { from: 'user' });
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          repository: { type: 'local', path: '/local/deps' },
          technology: 'flutter',
          strict: true,
        }),
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('interactive: auto-detect technology when select returns empty string', async () => {
    mockSelect
      .mockResolvedValueOnce('local' as any)  // repository type
      .mockResolvedValueOnce('' as any);       // technology = auto-detect
    mockInput.mockResolvedValueOnce('/local/deps' as any);
    mockConfirm.mockResolvedValueOnce(false as any);

    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(['init'], { from: 'user' });
      expect(mockDetectAdapter).toHaveBeenCalledWith('/mock/repo');
      expect(mockWriteConfig).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ technology: 'node' }), // from mockAdapter.name
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  // ── validate callback coverage ─────────────────────────────────────────

  it('interactive git URL: validate rejects empty string and accepts non-empty', async () => {
    // Capture the options object passed to the first input() call (Git URL prompt)
    let capturedValidate: ((v: string) => true | string) | undefined;

    mockSelect
      .mockResolvedValueOnce('git' as any)
      .mockResolvedValueOnce('node' as any);
    mockInput.mockImplementationOnce(async (opts: any) => {
      capturedValidate = opts.validate;
      return 'https://github.com/acme/deps.git';
    }).mockResolvedValueOnce('' as any);
    mockConfirm.mockResolvedValueOnce(false as any);

    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(['init'], { from: 'user' });
    } finally {
      consoleSpy.mockRestore();
    }

    expect(capturedValidate).toBeDefined();
    expect(capturedValidate!('')).toBe('Required');
    expect(capturedValidate!('  ')).toBe('Required');
    expect(capturedValidate!('https://github.com/acme/deps.git')).toBe(true);
  });

  it('interactive local path: validate rejects empty string and accepts non-empty', async () => {
    let capturedValidate: ((v: string) => true | string) | undefined;

    mockSelect
      .mockResolvedValueOnce('local' as any)
      .mockResolvedValueOnce('node' as any);
    mockInput.mockImplementationOnce(async (opts: any) => {
      capturedValidate = opts.validate;
      return '/local/deps';
    });
    mockConfirm.mockResolvedValueOnce(false as any);

    const consoleSpy = suppressConsole();
    try {
      await makeProgram().parseAsync(['init'], { from: 'user' });
    } finally {
      consoleSpy.mockRestore();
    }

    expect(capturedValidate).toBeDefined();
    expect(capturedValidate!('')).toBe('Required');
    expect(capturedValidate!('  ')).toBe('Required');
    expect(capturedValidate!('/valid/path')).toBe(true);
  });
});
