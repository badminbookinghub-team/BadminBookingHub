import type { Express } from 'express';
import pg from 'pg';
import { availabilityRouter } from './adapters/http/availability-controller.js';
import { authRouter } from './adapters/http/auth-controller.js';
import { bookingRouter } from './adapters/http/booking-controller.js';
import { deletionRequestRouter, userAdminRouter } from './adapters/http/user-admin-controller.js';
import { frontDeskRouter } from './adapters/http/front-desk-controller.js';
import { myBookingsRouter } from './adapters/http/my-bookings-controller.js';
import { adminCourtsRouter, catalogRouter } from './adapters/http/court-controller.js';
import { pricingRouter } from './adapters/http/pricing-controller.js';
import { settingsRouter } from './adapters/http/settings-controller.js';
import { PgBookingRepository } from './adapters/pg/pg-booking-repository.js';
import { PgCourtBookingsQuery } from './adapters/pg/pg-court-bookings-query.js';
import { PgCourtRepository } from './adapters/pg/pg-court-repository.js';
import { PgHolidayRepository } from './adapters/pg/pg-holiday-repository.js';
import { PgOccupancyQuery } from './adapters/pg/pg-occupancy-query.js';
import { PgPriceListRepository } from './adapters/pg/pg-price-list-repository.js';
import { PgSettingsRepository } from './adapters/pg/pg-settings-repository.js';
import { PgSessionRepository } from './adapters/pg/pg-session-repository.js';
import { PgUnitOfWork } from './adapters/pg/pg-unit-of-work.js';
import { PgUserRepository } from './adapters/pg/pg-user-repository.js';
import { BcryptPasswordHasher } from './adapters/system/bcrypt-password-hasher.js';
import { SystemClock } from './adapters/system/system-clock.js';
import { StatusScheduler } from './adapters/scheduler/status-scheduler.js';
import { UuidGenerator } from './adapters/system/uuid-generator.js';
import { createApp } from './app.js';
import { AvailabilityService } from './application/availability/availability-service.js';
import { AuthService } from './application/accounts/auth-service.js';
import { UserAdminService } from './application/accounts/user-admin-service.js';
import { BookingMaintenanceService } from './application/booking/booking-maintenance-service.js';
import { BookingQueryService } from './application/booking/booking-query-service.js';
import { BookingService } from './application/booking/booking-service.js';
import { CourtService } from './application/courts/court-service.js';
import { PricingService } from './application/pricing/pricing-service.js';
import { SettingsService } from './application/settings/settings-service.js';
import type { AppConfig } from './config.js';
import type { Clock } from './ports/clock.js';

/** Everything the running process owns; `close()` releases it. */
export interface Runtime {
  readonly app: Express;
  readonly auth: AuthService;
  readonly settings: SettingsService;
  readonly courts: CourtService;
  readonly pricing: PricingService;
  readonly availability: AvailabilityService;
  readonly bookings: BookingService;
  readonly bookingQueries: BookingQueryService;
  readonly maintenance: BookingMaintenanceService;
  /** Time-driven changes (G10); started by server.ts only. */
  readonly scheduler: StatusScheduler;
  readonly userAdmin: UserAdminService;
  close(): Promise<void>;
}

export interface RuntimeOverrides {
  /** Replaces the system clock (PA4 §2.5: the test clock is injectable). */
  readonly clock?: Clock;
  readonly logError?: (error: unknown) => void;
}

/**
 * Composition root (PA3 §4.1): the only place that instantiates concrete adapters and wires them
 * into services and controllers.
 */
export function buildRuntime(config: AppConfig, overrides: RuntimeOverrides = {}): Runtime {
  const pool = new pg.Pool({ connectionString: config.databaseUrl });
  const uow = new PgUnitOfWork(pool);
  const clock = overrides.clock ?? new SystemClock();
  const ids = new UuidGenerator();
  const hasher = new BcryptPasswordHasher(config.bcryptCost);

  const userRepo = new PgUserRepository(uow);
  const sessionRepo = new PgSessionRepository(uow);
  const auth = new AuthService(uow, userRepo, sessionRepo, hasher, clock, ids);

  const settings = new SettingsService(new PgSettingsRepository(uow), clock);

  const courtRepo = new PgCourtRepository(uow);
  const priceLists = new PgPriceListRepository(uow);
  const courts = new CourtService(
    uow,
    courtRepo,
    new PgCourtBookingsQuery(uow),
    priceLists,
    clock,
    ids,
  );
  const availability = new AvailabilityService(courtRepo, new PgOccupancyQuery(uow));
  const pricing = new PricingService(
    priceLists,
    new PgHolidayRepository(uow),
    courtRepo,
    settings,
    clock,
  );

  const bookingRepo = new PgBookingRepository(uow);
  const bookings = new BookingService(uow, bookingRepo, courtRepo, pricing, settings, clock, ids);
  const bookingQueries = new BookingQueryService(bookingRepo, courtRepo, settings, clock);
  const maintenance = new BookingMaintenanceService(uow, bookingRepo, clock);
  const userAdmin = new UserAdminService(
    uow,
    userRepo,
    sessionRepo,
    bookingRepo,
    hasher,
    clock,
    ids,
  );
  const logError = overrides.logError ?? ((error: unknown) => console.error(error));
  const scheduler = new StatusScheduler(
    [() => maintenance.completeDue()],
    config.schedulerIntervalMs,
    logError,
  );

  const app = createApp({
    appOrigin: config.appOrigin,
    routers: [
      authRouter(auth, { secureCookie: config.sessionCookieSecure }),
      settingsRouter(auth, settings),
      catalogRouter(courts),
      availabilityRouter(availability),
      adminCourtsRouter(auth, courts),
      pricingRouter(auth, pricing),
      bookingRouter(auth, bookings),
      myBookingsRouter(auth, bookingQueries, bookings),
      frontDeskRouter(auth, bookingQueries, bookings),
      userAdminRouter(auth, userAdmin),
      deletionRequestRouter(auth, userAdmin),
    ],
    logError,
  });
  return {
    app,
    auth,
    settings,
    courts,
    pricing,
    availability,
    bookings,
    bookingQueries,
    maintenance,
    scheduler,
    userAdmin,
    close: async () => {
      await scheduler.stop();
      await pool.end();
    },
  };
}
