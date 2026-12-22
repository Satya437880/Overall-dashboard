// POST /api/tool-logout: forgets the Email and LinkedIn tool sessions in this browser (their login cookies).
const COOKIES = ['mpss_session', 'sid'];
export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', COOKIES.map((n) => `${n}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`));
  res.status(204).end();
}
