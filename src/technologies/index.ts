import type { ITechnologyAdapter } from '../contracts/technology';
import { NodeAdapter } from './node';
import { FlutterAdapter } from './flutter';

const adapters: ITechnologyAdapter[] = [new NodeAdapter(), new FlutterAdapter()];

export function getAdapter(technology: string): ITechnologyAdapter {
  const adapter = adapters.find((a) => a.name === technology);
  if (!adapter) {
    throw new Error(`Unknown technology "${technology}". Supported: ${adapters.map((a) => a.name).join(', ')}`);
  }
  return adapter;
}

export async function detectAdapter(projectRoot: string): Promise<ITechnologyAdapter> {
  const matched = [];
  for (const adapter of adapters) {
    if (await adapter.detect(projectRoot)) matched.push(adapter);
  }
  if (matched.length === 0) throw new Error(`Could not detect technology in "${projectRoot}". Use --technology.`);
  if (matched.length > 1)   throw new Error(`Multiple technologies detected: ${matched.map((a) => a.name).join(', ')}. Use --technology.`);
  return matched[0]!;
}
