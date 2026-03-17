import fs from 'fs';
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { input, select, confirm } from '@inquirer/prompts';
import { writeConfig, CONFIG_FILE } from '../../config';
import { fetchRepository } from '../../repository';
import { detectAdapter, getAdapter } from '../../technologies';
import type { Repository } from '../../config';

export const initCommand = new Command('init')
  .description('Initialize envy in the current project')
  .option('-t, --technology <name>', 'Technology (node, flutter). Auto-detected if omitted.')
  .option('-r, --repo <source>', 'Dependencies repository: local path or git URL')
  .option('--ref <ref>', 'Git branch or tag (only for git repos)')
  .option('--strict', 'Exit with error on any version mismatch during check', false)
  .option('-f, --force', 'Overwrite existing envy.config.yaml', false)
  .action(async (opts) => {
    const cwd = process.cwd();

    if (fs.existsSync(`${cwd}/${CONFIG_FILE}`) && !opts.force) {
      console.log(chalk.yellow('envy is already initialized. Use --force to overwrite.'));
      return;
    }

    let repoSource: string = opts.repo;
    let ref: string | undefined = opts.ref;
    let technology: string | undefined = opts.technology;
    let strict: boolean = opts.strict;

    if (!repoSource) {
      console.log(chalk.bold('\nInitializing envy\n'));

      const repoType = await select({
        message: 'Repository type',
        choices: [
          { name: 'Git URL', value: 'git' },
          { name: 'Local path', value: 'local' },
        ],
      });

      if (repoType === 'git') {
        repoSource = await input({
          message: 'Git URL',
          validate: (v) => v.trim() ? true : 'Required',
        });

        if (!ref) {
          ref = await input({
            message: 'Branch or tag (leave blank for default)',
          }) || undefined;
        }
      } else {
        repoSource = await input({
          message: 'Local path',
          validate: (v) => v.trim() ? true : 'Required',
        });
      }

      if (!technology) {
        technology = await select({
          message: 'Technology',
          choices: [
            { name: 'Auto-detect', value: '' },
            { name: 'Node', value: 'node' },
            { name: 'Flutter', value: 'flutter' },
          ],
        }) || undefined;
      }

      if (!opts.strict) {
        strict = await confirm({ message: 'Enable strict mode?', default: false });
      }

      console.log('');
    }

    const repository: Repository = repoSource.startsWith('http') || repoSource.startsWith('git@')
      ? { type: 'git', url: repoSource, ...(ref ? { ref } : {}) }
      : { type: 'local', path: repoSource };

    const spinner = ora('Validating repository...').start();

    try {
      const { localPath, cleanup } = await fetchRepository(repository);

      if (!technology) {
        spinner.text = 'Detecting technology...';
        const adapter = await detectAdapter(localPath);
        technology = adapter.name;
      } else {
        getAdapter(technology);
      }

      cleanup();
    } catch (err) {
      spinner.fail(chalk.red(err instanceof Error ? err.message : String(err)));
      process.exit(1);
    }

    spinner.stop();

    writeConfig(cwd, { version: 1, technology, repository, strict });
    console.log(chalk.green(`✔ envy initialized for ${technology} project.`));
    console.log(chalk.dim(`  Config written to ${CONFIG_FILE}`));
    console.log(chalk.dim(`  Run "envy check" to verify your dependencies.`));
  });
