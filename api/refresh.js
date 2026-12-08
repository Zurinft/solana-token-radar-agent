import { send } from '../server/cache.js';

// Public demo: visitors cannot start their own scan (it would spend the owner's API quota).
// The shared scan is refreshed server-side about every 10 minutes; this just acknowledges the click.
export default function handler(req, res) {
  send(res, 202, { status: { running: false, message: 'Shared scan, refreshed server-side about every 10 minutes', error: null }, shared: true });
}
