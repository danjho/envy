import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import { z } from 'zod';

export const CONFIG_FILE = 'envy.config.yaml';

const RepositorySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('local'), path: z.string() }),
  z.object({ type: z.literal('git'), url: z.string(), ref: z.string().optional() }),
]);

const ConfigSchema = z.object({
  version: z.literal(1),
  technology: z.string(),
  repository: RepositorySchema,
  strict: z.boolean().default(false),
});

export type EnvyConfig = z.infer<typeof ConfigSchema>;
export type Repository = z.infer<typeof RepositorySchema>;

export function loadConfig(cwd = process.cwd()): EnvyConfig {
  const file = path.join(cwd, CONFIG_FILE);
  if (!fs.existsSync(file)) {
    throw new Error(`envy.config.yaml not found. Run "envy init" first.`);
  }
  const raw = yaml.load(fs.readFileSync(file, 'utf-8'));
  return ConfigSchema.parse(raw);
}

export function writeConfig(cwd: string, config: EnvyConfig): void {
  const file = path.join(cwd, CONFIG_FILE);
  fs.writeFileSync(file, yaml.dump(config), 'utf-8');
}
