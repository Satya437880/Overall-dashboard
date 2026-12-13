import { defineConfig } from 'vite';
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
      const REPORT = '<script>setInterval(function(){try{parent.postMessage({ccPath:location.pathname},"*")}catch(e){}},400)</script>';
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
      const srv = http.createServer((req, res) => proxy.web(req, res)).listen(LINKEDIN_PORT, '127.0.0.1');
      server.httpServer?.on('close', () => srv.close());
    },
  };
}

export default defineConfig({
  plugins: [react(), linkedinProxy()],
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
