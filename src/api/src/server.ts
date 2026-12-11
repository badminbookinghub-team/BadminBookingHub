import { buildRuntime } from './composition-root.js';
import { loadConfig } from './config.js';

const config = loadConfig(process.env);
const runtime = buildRuntime(config);

// PA3 §3.5: the API listens on 127.0.0.1 only and is reached through NGINX.
const server = runtime.app.listen(config.port, config.host, () => {
  console.log(`BadminBookingHub API listening on http://${config.host}:${String(config.port)}`);
});
// G10: Checked-in bookings become Completed at their end time (BR-27).
runtime.scheduler.start();

function shutdown(): void {
  server.close(() => {
    void runtime.close();
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
