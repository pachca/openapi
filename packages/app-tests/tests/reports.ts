import { build } from '@pachca/app-sdk/build';
import { copy, json } from './apps.js';

export const REPORTS = 'k3x9q2m7a1bz';

type ReportFunction = {
  kind: 'query' | 'mutation' | 'action' | 'job';
  docs: string;
  args: Record<string, unknown> & { required: string[] };
  returns?: Record<string, unknown>;
  callers?: { ui?: boolean; api?: boolean };
  audiences?: string[];
};

// Отдаём только открытые функции настоящего примера, как GET /apps/{id}/contract.
export async function reportsContract(name: string) {
  const dir = copy('docs-reports', name);
  await build(dir, { skipCheck: true, log: () => {} });
  const { functions } = json(dir, 'app.json') as { functions: Record<string, ReportFunction> };
  return Object.entries(functions)
    .filter(([, f]) => f.callers?.api)
    .map(([fn, f]) => ({
      fn, kind: f.kind, docs: f.docs, args: f.args, returns: f.returns,
      callers: { ui: Boolean(f.callers?.ui), api: true }, audiences: f.audiences ?? [],
    }));
}
