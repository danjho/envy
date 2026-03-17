import { Command } from 'commander';
import ora from 'ora';
import { loadConfig } from '../../config';
import { fetchRepository, readRepositoryDeps } from '../../repository';
import { getAdapter } from '../../technologies';
import { compareProjectDeps } from '../compare';

export const auditCommand = new Command('audit')
  .description('Audit project dependencies and output a JSON report')
  .action(async () => {
    const config = loadConfig();
    const adapter = getAdapter(config.technology);

    const spinner = ora('Auditing dependencies...').start();
    const { localPath, cleanup } = await fetchRepository(config.repository);

    try {
      const centralDeps = await readRepositoryDeps(localPath, adapter);
      const results = await compareProjectDeps(adapter, centralDeps, process.cwd());
      spinner.stop();

      const ok        = results.filter((r) => r.status === 'ok').length;
      const mismatches = results.filter((r) => r.status === 'mismatch').length;
      const untracked  = results.filter((r) => r.status === 'untracked').length;

      const report = {
        timestamp: new Date().toISOString(),
        config: {
          technology: config.technology,
          strict: config.strict,
          repository: config.repository,
        },
        summary: { total: results.length, ok, mismatches, untracked },
        dependencies: results,
      };

      console.log(JSON.stringify(report, null, 2));
      if (mismatches > 0 || untracked > 0) process.exit(1);
    } finally {
      cleanup();
    }
  });
