import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import { loadConfig } from '../../config';
import { fetchRepository, readRepositoryDeps } from '../../repository';
import { getAdapter } from '../../technologies';

export const addCommand = new Command('add')
  .description('Add a package using the version defined in the dependencies repository')
  .argument('<package>', 'Package name to add')
  .option('-D, --dev', 'Install as dev dependency', false)
  .action(async (packageName: string, opts) => {
    const config = loadConfig();
    const adapter = getAdapter(config.technology);

    const spinner = ora(`Fetching dependencies repository...`).start();
    const { localPath, cleanup } = await fetchRepository(config.repository);

    try {
      const depsFile = await readRepositoryDeps(localPath, adapter);
      const entry = depsFile.dependencies[packageName];

      if (!entry) {
        spinner.fail(chalk.red(`Package "${packageName}" not found in the dependencies repository.`));
        process.exit(1);
      }

      spinner.text = `Installing ${packageName}@${entry.version}...`;
      const dev = opts.dev || entry.dev;
      await adapter.install(process.cwd(), packageName, entry.version, dev);
      spinner.succeed(chalk.green(`${packageName}@${entry.version} added successfully.`));
    } finally {
      cleanup();
    }
  });
