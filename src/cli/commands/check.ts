import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import { loadConfig } from '../../config';
import { fetchRepository, readRepositoryDeps } from '../../repository';
import { getAdapter } from '../../technologies';
import { compareProjectDeps } from '../compare';

export const checkCommand = new Command('check')
  .description('Verify project dependencies against the central repository')
  .option('--json', 'Output results as JSON', false)
  .action(async (opts) => {
    const config = loadConfig();
    const adapter = getAdapter(config.technology);

    const spinner = ora('Fetching dependencies repository...').start();
    const { localPath, cleanup } = await fetchRepository(config.repository);

    let exitCode = 0;
    try {
      const centralDeps = await readRepositoryDeps(localPath, adapter);
      const results = await compareProjectDeps(adapter, centralDeps, process.cwd());
      spinner.stop();

      if (opts.json) {
        console.log(JSON.stringify(results, null, 2));
      } else {
        printTable(results);
      }

      const issues = results.filter((r) => r.status !== 'ok');
      if (issues.length > 0) {
        const mismatches = issues.filter((r) => r.status === 'mismatch').length;
        const untracked = issues.filter((r) => r.status === 'untracked').length;
        const parts = [
          mismatches > 0 ? `${mismatches} mismatch(es)` : '',
          untracked  > 0 ? `${untracked} untracked` : '',
        ].filter(Boolean).join(', ');
        console.log(chalk.yellow(`\n${parts} found.`));
        if (config.strict) exitCode = 1;
      } else {
        console.log(chalk.green('\n✔ All dependencies match the central repository.'));
      }
    } finally {
      cleanup();
    }

    if (exitCode) process.exit(exitCode);
  });

function printTable(results: { package: string; expected: string | null; installed: string; status: string; dev: boolean }[]): void {
  const col = (s: string, w: number): string => s.padEnd(w);
  const w = [30, 12, 12, 8, 8];
  const header = [col('Package', w[0]!), col('Expected', w[1]!), col('Installed', w[2]!), col('Type', w[3]!), 'Status'];
  console.log(chalk.bold(header.join('  ')));
  console.log('─'.repeat(76));

  for (const r of results) {
    const status =
      r.status === 'ok'       ? chalk.green('ok') :
      r.status === 'mismatch' ? chalk.yellow('mismatch') :
                                chalk.red('untracked');
    const row = [
      col(r.package, w[0]!),
      col(r.expected ?? '—', w[1]!),
      col(r.installed, w[2]!),
      col(r.dev ? 'dev' : 'prod', w[3]!),
      status,
    ];
    console.log(row.join('  '));
  }
}
