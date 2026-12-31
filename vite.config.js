import { defineConfig, loadEnv } from 'vite';
import { getEventTypes, getMeetings } from './api/_calendly.js';
import { getLinkedinLeads } from './api/_linkedin.js';
import { getOutlookEvents } from './api/_outlook.js';
import react from '@vitejs/plugin-react';
import http from 'node:http';
import httpProxy from 'http-proxy';

// The email tool is served through this app's own address so its login cookie is first-party
// (a cookie set by a different site is dropped inside a frame). Same map is in vercel.json.
const EMAIL = 'https://email-marketings.vercel.app';
const viaEmail = { target: EMAIL, changeOrigin: true, secure: true };

// LinkedIn dashboard: its pages use the same paths as the email tool (/login, /logo.png), so it gets its own
// local port. Same host, different port = same site, so its login cookie is kept inside the frame.
const LINKEDIN = 'https://linkedin-dashboard-git-supabase-vercel-emilyjohson502-7467.vercel.app';
const LINKEDIN_PORT = 5174;
function linkedinProxy() {
  return {
    name: 'linkedin-proxy',
    configureServer(server) {
      const local = `http://127.0.0.1:${LINKEDIN_PORT}`;
      const proxy = httpProxy.createProxyServer({ target: LINKEDIN, changeOrigin: true, secure: true, selfHandleResponse: true });
      // Tells the dashboard which page the framed app is on (so it can show login details only on the login page).
      const REPORT = '<script>setInterval(function(){try{parent.postMessage({ccPath:location.pathname},"*")}catch(e){}},400);addEventListener("message",function(e){var c=e.data&&e.data.ccLogin;if(!c)return;var f=document.querySelector("input[type=password]");if(!f||!f.form)return;var t=f.form.querySelector("input[type=email],input[name=email],input[name=username],input[type=text]");function s(el,v){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}))}if(t)s(t,c.user);s(f,c.pass);setTimeout(function(){f.form.requestSubmit?f.form.requestSubmit():f.form.submit()},150)})</script>';
      proxy.on('proxyReq', (req) => {
        req.setHeader('accept-encoding', 'identity');
        // The app checks Origin/Referer against its own host, so present the real ones.
        if (req.getHeader('origin')) req.setHeader('origin', LINKEDIN);
        const ref = req.getHeader('referer');
        if (ref) req.setHeader('referer', String(ref).replace(local, LINKEDIN));
      });
      proxy.on('proxyRes', (res, req, out) => {
        const headers = { ...res.headers };
        if (headers.location) headers.location = headers.location.replace(LINKEDIN, local);
        delete headers['x-frame-options'];
        const html = /text\/html/.test(headers['content-type'] || '');
        if (!html) { out.writeHead(res.statusCode, headers); res.pipe(out); return; }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.from(Buffer.concat(chunks).toString('utf8').replace(/<\/body>/i, REPORT + '</body>'));
          headers['content-length'] = body.length;
          out.writeHead(res.statusCode, headers);
          out.end(body);
        });
      });
      proxy.on('error', (_e, _req, res) => { res.writeHead(502); res.end('LinkedIn dashboard unreachable'); });
      // Vite restarts this hook when the config changes: close the previous listener first, and never crash on a busy port.
      globalThis.__linkedinProxy?.close();
      const srv = http.createServer((req, res) => proxy.web(req, res));
      srv.on('error', (e) => console.warn(`LinkedIn proxy not started: ${e.code} on port ${LINKEDIN_PORT}`));
      srv.listen(LINKEDIN_PORT, '127.0.0.1');
      globalThis.__linkedinProxy = srv;
      server.httpServer?.on('close', () => srv.close());
    },
  };
}

// Local version of /api/calendly (on Vercel it is api/calendly.js). The token comes from .env.local.
function linkedinLeadsApi() {
  return {
    name: 'linkedin-leads-api',
    configureServer(server) {
      // The browser sends the LinkedIn login cookie to every port on 127.0.0.1, so it reaches this endpoint too.
      server.middlewares.use('/api/linkedin-leads', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try { res.end(JSON.stringify(await getLinkedinLeads(req.headers.cookie || ''))); }
        catch (e) { console.warn('linkedin-leads:', e.message); res.statusCode = 502; res.end('{"error":"LinkedIn data could not be read"}'); }
      });
    },
  };
}

function membersApi() {
  return {
    name: 'members-api',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      for (const k of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'ADMIN_EMAILS', 'DATABASE_URL', 'SESSION_SECRET']) if (env[k]) process.env[k] = env[k];
      for (const name of ['auth', 'members', 'email-settings', 'calendar-settings']) server.middlewares.use('/api/' + name, async (req, res) => {
        let raw = '';
        for await (const c of req) raw += c;
        const { default: handler } = await server.ssrLoadModule(`/api/${name}.js`);
        const out = {
          setHeader: (k, val) => res.setHeader(k, val),
          status(c) { res.statusCode = c; return out; },
          json(j) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(j)); },
          end(b) { res.end(b); },
        };
        await handler({ method: req.method, headers: req.headers, body: raw }, out);
      });
    },
  };
}

function toolLogoutApi() {
  return {
    name: 'tool-logout-api',
    configureServer(server) {
      server.middlewares.use('/api/tool-logout', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
        res.setHeader('Set-Cookie', ['mpss_session', 'sid'].map((n) => `${n}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`));
        res.statusCode = 204; res.end();
      });
    },
  };
}

function outlookApi() {
  return {
    name: 'outlook-api',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      server.middlewares.use('/api/outlook', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        const { whoIsAsking } = await server.ssrLoadModule('/api/_auth.js');
        const { teamCalendars } = await server.ssrLoadModule('/api/_team.js');
        const shared = req.headers.authorization && (await whoIsAsking(req)) ? await teamCalendars() : {};
        const feeds = [
          ['Outlook', req.headers['x-ics-url'] || env.OUTLOOK_ICS_URL || shared.outlook],
          ['Google', req.headers['x-google-ics-url'] || env.GOOGLE_ICS_URL || shared.google],
        ].filter(([, u]) => u);
        if (!feeds.length) { return res.end('{"meetings":[],"notConfigured":true}'); }
        const when = new URL(req.url, 'http://x').searchParams.get('when') === 'past' ? 'past' : 'upcoming';
        try {
          const lists = await Promise.all(feeds.map(([label, u]) => getOutlookEvents(u, when, label)));
          res.end(JSON.stringify({ meetings: lists.flat() }));
        } catch (e) { console.warn('calendar:', e.message); res.statusCode = 502; res.end('{"error":"A calendar could not be read"}'); }
      });
    },
  };
}

function calendlyApi() {
  return {
    name: 'calendly-api',
    configureServer(server) {
      const token = loadEnv('development', process.cwd(), '').CALENDLY_TOKEN;
      server.middlewares.use('/api/calendly', async (req, res) => {
        const w = new URL(req.url, 'http://x').searchParams.get('when');
        const when = w === 'past' ? 'past' : 'upcoming';
        res.setHeader('Content-Type', 'application/json');
        if (!token) { return res.end('{"meetings":[],"notConfigured":true}'); }
        try {
          if (w === 'types') return res.end(JSON.stringify({ types: await getEventTypes(token) }));
          res.end(JSON.stringify({ meetings: await getMeetings(token, when) }));
        }
        catch (e) { res.statusCode = 502; res.end(JSON.stringify({ error: String(e.message || e) })); }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), linkedinProxy(), calendlyApi(), linkedinLeadsApi(), outlookApi(), toolLogoutApi(), membersApi()],
  build: { assetsDir: 'dash-assets' },
  server: {
    proxy: {
      '/maplempss-e81359': viaEmail,
      '/v1': viaEmail,
      '/assets': viaEmail,
      '/login': viaEmail,
      '/favicon.png': viaEmail,
      '/logo.png': viaEmail,
      '/logo-mark.png': viaEmail,
    },
  },
});
