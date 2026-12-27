// https://aispacepluss.com/admin  (vercel.json 이 /admin 을 이 함수로 잇는다)
import { readPassword, samePassword, sessionCookie, clearCookie, isSignedIn, isBlocked, addFail, clearFails } from '../admin/auth.mjs';
import { client, loadDashboard, RANGES } from '../admin/data.mjs';
import { loginPage, dashboardPage, errorPage } from '../admin/view.mjs';

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...HEADERS, ...extra } });
const go = (cookie) => new Response(null, { status: 303, headers: { Location: '/admin', 'Set-Cookie': cookie, 'Cache-Control': 'private, no-store' } });
const NOT_READY = '아직 준비 중이에요.';

export async function GET(request) {
  const password = readPassword();
  if (!password) return html(loginPage(NOT_READY), 503);
  if (!isSignedIn(request.headers.get('cookie'), password)) return html(loginPage());

  const asked = Number(new URL(request.url, 'https://aispacepluss.com').searchParams.get('d'));
  const days = RANGES.includes(asked) ? asked : 7;
  const token = process.env.ADMIN_VERCEL_TOKEN;
  if (!token) return html(errorPage('no-token', days));
  try {
    const query = client({ token, project: process.env.VERCEL_PROJECT_ID || 'aispacepluss' });
    return html(dashboardPage(await loadDashboard(query, days)));
  } catch (error) {
    console.error('admin data', error?.kind ?? error);
    return html(errorPage(error?.kind ?? 'unknown', days), 502);
  }
}

export async function POST(request) {
  const password = readPassword();
  if (!password) return html(loginPage(NOT_READY), 503);

  // 다른 사이트에서 대신 보낸 로그인·나가기는 받지 않는다.
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  let sameSite = false;
  try { sameSite = new URL(origin).host === host; } catch { /* origin 이 없거나 이상함 */ }
  if (!sameSite) return html(loginPage('이 화면에서 다시 넣어 주세요.'), 403);

  let form;
  try { form = await request.formData(); } catch { return html(loginPage('다시 넣어 주세요.'), 400); }
  if (form.get('logout')) return go(clearCookie());

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (isBlocked(ip)) return html(loginPage('여러 번 틀렸어요. 15분 뒤 다시 해 주세요.'), 429);
  if (!samePassword(form.get('password'), password)) {
    addFail(ip);
    await new Promise((done) => setTimeout(done, 700));
    return html(loginPage('비밀번호가 달라요.'), 401);
  }
  clearFails(ip);
  return go(sessionCookie(password));
}
