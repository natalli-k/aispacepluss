// 관리자 화면 로그인. 비밀번호는 저장소에 두지 않고 Vercel 환경 변수 ADMIN_PASSWORD 에만 둔다.
// 비밀번호가 없거나 짧으면 아무도 못 들어간다(열어 두지 않는다).
import crypto from 'node:crypto';

export const COOKIE = '__Host-admin';
export const MIN_PASSWORD = 12;
const DAYS = 30;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

let cached = { password: null, key: null };
function sessionKey(password) {
  if (cached.password !== password) cached = { password, key: crypto.scryptSync(password, 'aispacepluss-admin-session-v1', 32) };
  return cached.key;
}

export function readPassword(env = process.env) {
  const value = env.ADMIN_PASSWORD ?? '';
  return value.length >= MIN_PASSWORD ? value : null;
}

const digest = (text) => crypto.createHash('sha256').update(text).digest();
export const samePassword = (input, password) => crypto.timingSafeEqual(digest(String(input ?? '')), digest(password));

const sign = (expires, password) => crypto.createHmac('sha256', sessionKey(password)).update(`admin:${expires}`).digest('base64url');

export function sessionCookie(password, now = Date.now()) {
  const expires = now + DAYS * 86_400_000;
  return `${COOKIE}=${expires}.${sign(expires, password)}; Path=/; Max-Age=${DAYS * 86_400}; HttpOnly; Secure; SameSite=Strict`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export function isSignedIn(cookieHeader, password, now = Date.now()) {
  const raw = String(cookieHeader ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  const match = /^(\d{13})\.([\w-]{43})$/.exec(raw?.slice(COOKIE.length + 1) ?? '');
  if (!match || Number(match[1]) <= now) return false;
  return crypto.timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(match[1], password)));
}

// 틀린 비밀번호를 여러 번 넣으면 잠깐 막는다. 서버 한 대 안에서만 세므로 보조 장치다.
// 주된 방어는 긴 비밀번호다.
const fails = new Map();
export function isBlocked(ip, now = Date.now()) {
  const entry = fails.get(ip);
  if (entry && now - entry.since > WINDOW_MS) fails.delete(ip);
  return (fails.get(ip)?.count ?? 0) >= MAX_FAILS;
}
export function addFail(ip, now = Date.now()) {
  if (fails.size > 5000) fails.clear();
  const entry = fails.get(ip) ?? { count: 0, since: now };
  entry.count += 1;
  fails.set(ip, entry);
}
export const clearFails = (ip) => fails.delete(ip);
