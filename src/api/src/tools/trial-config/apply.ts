/**
 * Spec 21 §3: reads the trial's current state through the Admin API, plans, and applies the steps
 * in order. Every write goes through the same validation and business rules as the Admin screens.
 */
import type { TrialConfig } from './config.js';
import {
  type CreationDefaults,
  type CurrentCourt,
  type CurrentState,
  describeStep,
  type Plan,
  planTrialConfig,
  type Step,
} from './plan.js';

/** An answer other than the expected status; names the request and carries the API's message. */
export class ApiCallError extends Error {
  constructor(
    readonly request: string,
    readonly status: number,
    readonly code: string,
    readonly apiMessage: string,
  ) {
    super(`${request} → ${String(status)} ${code}: ${apiMessage}`);
  }
}

type Method = 'GET' | 'POST' | 'PUT';

/** A minimal Admin API client: same-origin CSRF header (D-07) and the session cookie. */
export class AdminClient {
  private cookie = '';

  constructor(private readonly baseUrl: string) {}

  async login(email: string, password: string): Promise<void> {
    const response = await this.send('POST', '/auth/login', { email, password }, 200);
    const setCookie = response.headers.get('set-cookie') ?? '';
    this.cookie = setCookie.split(';')[0] ?? '';
    if (this.cookie === '') {
      throw new ApiCallError(
        'POST /auth/login',
        response.status,
        'NO_SESSION',
        'no session cookie',
      );
    }
  }

  async call<T>(method: Method, path: string, body: unknown, expected: number): Promise<T> {
    const response = await this.send(method, path, body, expected);
    return (await response.json()) as T;
  }

  private async send(
    method: Method,
    path: string,
    body: unknown,
    expected: number,
  ): Promise<Response> {
    const headers: Record<string, string> = { Origin: this.baseUrl };
    if (this.cookie !== '') headers.Cookie = this.cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${this.baseUrl}/api/v1${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status !== expected) {
      let code = 'UNEXPECTED_STATUS';
      let message = response.statusText;
      try {
        const parsed = (await response.json()) as { error?: { code?: string; message?: string } };
        code = parsed.error?.code ?? code;
        message = parsed.error?.message ?? message;
      } catch {
        // Not JSON: keep the status text.
      }
      throw new ApiCallError(`${method} ${path}`, response.status, code, message);
    }
    return response;
  }
}

interface AdminCourtView {
  readonly id: string;
  readonly name: string;
  readonly location: string;
  readonly capacity: number;
  readonly surfaceType: string;
  readonly openTime: string;
  readonly closeTime: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
}

interface PriceListView {
  readonly normal: number;
  readonly peak: number;
  readonly weekend: number;
}

/** GET of everything the plan compares. */
export async function readCurrentState(client: AdminClient): Promise<CurrentState> {
  const { courts } = await client.call<{ courts: AdminCourtView[] }>(
    'GET',
    '/admin/courts',
    undefined,
    200,
  );
  const withRates: CurrentCourt[] = [];
  for (const court of courts) {
    const { priceList } = await client.call<{ priceList: PriceListView }>(
      'GET',
      `/admin/courts/${court.id}/price-list`,
      undefined,
      200,
    );
    withRates.push({
      ...court,
      rates: { normal: priceList.normal, peak: priceList.peak, weekend: priceList.weekend },
    });
  }
  const { users } = await client.call<{ users: { email: string | null; role: string }[] }>(
    'GET',
    '/admin/users',
    undefined,
    200,
  );
  const { holidays } = await client.call<{ holidays: { date: string }[] }>(
    'GET',
    '/admin/public-holidays',
    undefined,
    200,
  );
  const { settings } = await client.call<{ settings: CurrentState['policy'] }>(
    'GET',
    '/admin/settings',
    undefined,
    200,
  );
  return {
    courts: withRates,
    accounts: users,
    holidays,
    policy: {
      advanceWindowDays: settings.advanceWindowDays,
      quotaMinutes: settings.quotaMinutes,
      cancellationDeadlineMinutes: settings.cancellationDeadlineMinutes,
    },
  };
}

async function runStep(client: AdminClient, step: Step, ids: Map<string, string>): Promise<void> {
  const idOf = (name: string): string => {
    const id = ids.get(name);
    if (id === undefined) throw new Error(`Court "${name}" was not created in this run`);
    return id;
  };
  switch (step.kind) {
    case 'create court': {
      const { court } = await client.call<{ court: { id: string } }>(
        'POST',
        '/admin/courts',
        {
          name: step.court.name,
          location: step.court.location,
          capacity: step.court.capacity,
          surfaceType: step.court.surfaceType,
        },
        201,
      );
      ids.set(step.court.name, court.id);
      return;
    }
    case 'set opening hours':
      await client.call(
        'PUT',
        `/admin/courts/${idOf(step.court.name)}/opening-hours`,
        { openTime: step.court.openTime, closeTime: step.court.closeTime },
        200,
      );
      return;
    case 'set prices':
      await client.call(
        'PUT',
        `/admin/courts/${idOf(step.court.name)}/price-list`,
        step.court.rates,
        200,
      );
      return;
    case 'deactivate':
      await client.call('POST', `/admin/courts/${idOf(step.court.name)}/deactivate`, {}, 200);
      return;
    case 'create account':
      await client.call(
        'POST',
        '/admin/users',
        { ...step.account, consent: step.account.role === 'PLAYER' },
        201,
      );
      return;
    case 'add holiday':
      await client.call('POST', '/admin/public-holidays', step.holiday, 201);
      return;
  }
}

export interface ApplyOptions {
  readonly adminEmail: string;
  readonly adminPassword: string;
  readonly dryRun: boolean;
  readonly defaults: CreationDefaults;
  readonly log: (line: string) => void;
}

export interface ApplyResult {
  readonly plan: Plan;
  readonly applied: number;
}

/** Signs in, plans, and (unless dryRun) runs the steps in order; stops at the first refusal. */
export async function applyTrialConfig(
  client: AdminClient,
  config: TrialConfig,
  options: ApplyOptions,
): Promise<ApplyResult> {
  await client.login(options.adminEmail, options.adminPassword);
  const plan = planTrialConfig(config, await readCurrentState(client), options.defaults);
  for (const difference of plan.differences) options.log(`! giữ nguyên: ${difference}`);
  if (options.dryRun) {
    for (const step of plan.steps) options.log(`~ sẽ làm: ${describeStep(step)}`);
    return { plan, applied: 0 };
  }
  const ids = new Map<string, string>();
  let applied = 0;
  for (const step of plan.steps) {
    try {
      await runStep(client, step, ids);
    } catch (error) {
      options.log(`x lỗi: ${describeStep(step)}`);
      throw error;
    }
    applied += 1;
    options.log(`+ ${describeStep(step)}`);
  }
  return { plan, applied };
}
