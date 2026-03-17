import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import { loadConfig } from '../../config';
import { fetchRepository, readRepositoryDeps } from '../../repository';
import { getAdapter } from '../../technologies';

export const updateCommand = new Command('update')
  .description('Update a package to the version defined in the dependencies repository')
  .argument('<package>', 'Package name to update')
  .action(async (packageName: string) => {
    const config = loadConfig();
    const adapter = getAdapter(config.technology);

    const spinner = ora('Fetching dependencies repository...').start();
    const { localPath, cleanup } = await fetchRepository(config.repository);

    try {
      const depsFile = await readRepositoryDeps(localPath, adapter);
      const entry = depsFile.dependencies[packageName];

      if (!entry) {
        spinner.fail(chalk.red(`Package "${packageName}" not found in the dependencies repository.`));
        process.exit(1);
      }

      spinner.text = `Updating ${packageName} to ${entry.version}...`;
      await adapter.install(process.cwd(), packageName, entry.version, entry.dev);
      spinner.succeed(chalk.green(`${packageName} updated to ${entry.version}.`));
    } finally {
      cleanup();
    }
  });
