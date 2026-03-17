import { Command } from 'commander';
import { initCommand } from './commands/init';
import { addCommand } from './commands/add';
import { checkCommand } from './commands/check';
import { updateCommand } from './commands/update';
import { auditCommand } from './commands/audit';
import { listCommand } from './commands/list';

export function buildProgram(): Command {
  const program = new Command()
    .name('envy')
    .description('Manage third-party package versions across multi-repo projects')
    .version('0.1.0');

  program.addCommand(initCommand);
  program.addCommand(addCommand);
  program.addCommand(checkCommand);
  program.addCommand(updateCommand);
  program.addCommand(auditCommand);
  program.addCommand(listCommand);

  return program;
}
