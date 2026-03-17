// @inquirer/prompts uses ESM, so we mock it before importing CLI code
jest.mock('@inquirer/prompts', () => ({
  input: jest.fn(),
  select: jest.fn(),
  confirm: jest.fn(),
}));

// Mock other heavy deps that cause issues when loading the CLI
jest.mock('../config');
jest.mock('../repository');
jest.mock('../technologies');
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

import { buildProgram } from './index';

describe('buildProgram', () => {
  it('returns a Command named "envy"', () => {
    const program = buildProgram();
    expect(program.name()).toBe('envy');
  });

  it('has all expected subcommands registered', () => {
    const program = buildProgram();
    const names = program.commands.map((c) => c.name());
    expect(names).toContain('init');
    expect(names).toContain('add');
    expect(names).toContain('check');
    expect(names).toContain('update');
    expect(names).toContain('audit');
    expect(names).toContain('list');
  });

  it('has the correct description', () => {
    const program = buildProgram();
    expect(program.description()).toMatch(/multi-repo/);
  });
});
