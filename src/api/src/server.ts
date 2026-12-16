import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
// PA3 §3.5: the API listens on 127.0.0.1 only and is reached through NGINX.
const host = process.env.HOST ?? '127.0.0.1';

createApp().listen(port, host, () => {
  console.log(`BadminBookingHub API listening on http://${host}:${port}`);
});
