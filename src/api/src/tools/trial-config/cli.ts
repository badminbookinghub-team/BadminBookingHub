/**
 * `npm run trial:config -w @bbh/api -- [--dry-run]` (spec 21): loads the starting configuration into
 * the trial through the Admin API. Needs BBH_URL, BBH_ADMIN_EMAIL and BBH_ADMIN_PASSWORD.
 */
import { AdminClient, applyTrialConfig } from './apply.js';
import { COURT_CREATION_DEFAULTS, TRIAL_CONFIG } from './config.js';

function required(name: string): string {
  const value = process.env[name]?.trim() ?? '';
  if (value === '') throw new Error(`${name} is required`);
  return value;
}

async function main(): Promise<void> {
  const baseUrl = required('BBH_URL').replace(/\/+$/, '');
  const dryRun = process.argv.includes('--dry-run');
  const result = await applyTrialConfig(new AdminClient(baseUrl), TRIAL_CONFIG, {
    adminEmail: required('BBH_ADMIN_EMAIL'),
    adminPassword: required('BBH_ADMIN_PASSWORD'),
    dryRun,
    defaults: COURT_CREATION_DEFAULTS,
    log: (line) => {
      console.log(line);
    },
  });
  console.log(
    dryRun
      ? `Dry run: ${String(result.plan.steps.length)} bước sẽ làm, ${String(result.plan.differences.length)} khác biệt giữ nguyên`
      : `Xong: ${String(result.applied)} bước đã làm, ${String(result.plan.differences.length)} khác biệt giữ nguyên`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
