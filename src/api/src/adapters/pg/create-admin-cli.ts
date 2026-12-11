import { buildRuntime } from '../../composition-root.js';
import { loadConfig } from '../../config.js';

/** Operator CLI: creates the first Admin of a new installation (D-20, D-28). */
async function main(): Promise<void> {
  const env = process.env;
  const runtime = buildRuntime(loadConfig(env));
  try {
    const admin = await runtime.userAdmin.bootstrapAdmin({
      fullName: env.ADMIN_FULL_NAME ?? '',
      phone: env.ADMIN_PHONE ?? '',
      email: env.ADMIN_EMAIL ?? '',
      password: env.ADMIN_PASSWORD ?? '',
    });
    console.log(`Admin account created: ${admin.email ?? ''}`);
  } finally {
    await runtime.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
