import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import { loadConfig } from '../../config';
import { fetchRepository, readRepositoryDeps } from '../../repository';
import { getAdapter } from '../../technologies';

export const listCommand = new Command('list')
  .description('List all packages available in the dependencies repository')
  .option('--json', 'Output as JSON', false)
  .action(async (opts) => {
    const config = loadConfig();
    const adapter = getAdapter(config.technology);

    const spinner = ora('Fetching dependencies repository...').start();
    const { localPath, cleanup } = await fetchRepository(config.repository);

    try {
      const centralDeps = await readRepositoryDeps(localPath, adapter);
      spinner.stop();

      const entries = Object.entries(centralDeps.dependencies);

      if (opts.json) {
        console.log(JSON.stringify(centralDeps.dependencies, null, 2));
        return;
      }

      if (entries.length === 0) {
        console.log(chalk.yellow('No packages found in the dependencies repository.'));
        return;
      }

      const col = (s: string, w: number) => s.padEnd(w);
      const w = [30, 12, 8];
      console.log(chalk.bold([col('Package', w[0]!), col('Version', w[1]!), 'Type'].join('  ')));
      console.log('─'.repeat(52));

      for (const [name, entry] of entries.sort(([a], [b]) => a.localeCompare(b))) {
        console.log([col(name, w[0]!), col(entry.version, w[1]!), entry.dev ? 'dev' : 'prod'].join('  '));
      }

      console.log(chalk.dim(`\n${entries.length} package(s) in the dependencies repository.`));
    } finally {
      cleanup();
    }
  });
