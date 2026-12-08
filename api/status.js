import { send } from '../server/cache.js';
export default function handler(req, res) { send(res, 200, { status: { running: false, message: 'shared scan', error: null }, shared: true }); }
