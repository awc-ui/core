import { randomBytes } from 'node:crypto';
import { normalizeEmail, privateKey, readBody } from '../../waitlist/handler.mjs';

// Vite dev only. Keep the form's POST contract, but never handle production
// tokens, contact a mail service or store an address on disk.
export default function developmentWaitlist() {
  return {
    name: 'awc:development-waitlist',
    apply: 'serve',
    configureServer(server) {
      const entries = new Set();
      const secret = randomBytes(32);
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== '/api/waitlist') return next();
        function reply(status) {
          res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: status === 200, development: true }));
        }
        const { host, origin } = req.headers;
        if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
          || origin !== (req.socket.encrypted ? 'https://' : 'http://') + host) return reply(403);
        if (req.method !== 'POST') return reply(405);
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415);
        try {
          const request = new Request(origin + req.url, {
            method: 'POST', headers: req.headers, body: req, duplex: 'half',
          });
          const body = JSON.parse(await readBody(request));
          const email = normalizeEmail(body?.email);
          if (!email || typeof body.website !== 'string' || 'token' in body) return reply(400);
          if (!body.website) entries.add(privateKey(secret, 'email', email));
          reply(200);
        } catch {
          reply(400);
        }
      });
    },
  };
}
