import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import { loadConfig } from '../../config';
import { fetchRepository, readRepositoryDeps } from '../../repository';
import { getAdapter } from '../../technologies';
import { compareProjectDeps } from '../compare';

export const updateCommand = new Command('update')
  .description('Update packages to the versions defined in the dependencies repository')
  .argument('[package]', 'Package name to update (omit to update all mismatches)')
  .action(async (packageName?: string) => {
    const config = loadConfig();
    const adapter = getAdapter(config.technology);

    const spinner = ora('Fetching dependencies repository...').start();
    const { localPath, cleanup } = await fetchRepository(config.repository);

    try {
      const centralDeps = await readRepositoryDeps(localPath, adapter);

      if (packageName) {
        const entry = centralDeps.dependencies[packageName];
        if (!entry) {
          spinner.fail(chalk.red(`Package "${packageName}" not found in the dependencies repository.`));
          process.exit(1);
        }
        spinner.text = `Updating ${packageName} to ${entry.version}...`;
        await adapter.install(process.cwd(), packageName, entry.version, entry.dev);
        spinner.succeed(chalk.green(`${packageName} updated to ${entry.version}.`));
      } else {
        const results = await compareProjectDeps(adapter, centralDeps, process.cwd());
        const mismatches = results.filter((r) => r.status === 'mismatch');

        if (mismatches.length === 0) {
          spinner.succeed(chalk.green('All dependencies are up to date.'));
          return;
        }

        spinner.stop();
        let updated = 0;
        for (const dep of mismatches) {
          const s = ora(`Updating ${dep.package} to ${dep.expected}...`).start();
          await adapter.install(process.cwd(), dep.package, dep.expected!, dep.dev);
          s.succeed(chalk.green(`${dep.package} updated to ${dep.expected}.`));
          updated++;
        }
        console.log(chalk.green(`\n✔ ${updated} package(s) updated.`));
      }
    } finally {
      cleanup();
    }
  });
