// Google 連携：ログイン（ページ遷移方式）・カレンダー・ドライブのアプリ専用領域
import { GOOGLE_CLIENT_ID } from './config.js';
import * as S from './store.js';
const ls = { get: k => localStorage.getItem('micnote.' + k), set: (k, v) => localStorage.setItem('micnote.' + k, v), del: k => localStorage.removeItem('micnote.' + k) };
const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/drive.appdata'];
const API = 'https://www.googleapis.com';
export const configured = !!GOOGLE_CLIENT_ID;
// main = カレンダーとメモ / tasks = Googleタスク。別々のアカウントでつなげる
const TASKS = 'https://www.googleapis.com/auth/tasks', EMAIL = 'https://www.googleapis.com/auth/userinfo.email';
const key = (who, k) => (who === 'tasks' ? 't.' : '') + k;
export const linked = (who = 'main') => ls.get(key(who, 'linked')) === '1';
export const active = (who = 'main') => linked(who) && Number(ls.get(key(who, 'exp'))) > Date.now() + 30e3;
export const lapsed = () => ['main', 'tasks'].filter(w => linked(w) && !active(w));
export const account = who => ls.get(key(who, 'hint')) || '';
export const auto = { get: () => ls.get('auto') === '1', set: v => ls.set('auto', v ? '1' : '0') };
export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

export function login(who = 'main', silent = false) {
  const state = crypto.randomUUID(); ls.set('state', state); ls.set('who', who); ls.set('silent', silent ? '1' : '0');
  const q = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: redirectUri(), response_type: 'token', scope: who === 'tasks' ? TASKS + ' ' + EMAIL : SCOPES.join(' '), state });
  if (account(who)) q.set('login_hint', account(who));
  if (silent) q.set('prompt', 'none'); else if (!linked(who)) q.set('prompt', 'select_account');
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
// Google から戻ったとき。null = 戻りではない / err が空 = 成功
export function finishLogin() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has('state')) return null;
  history.replaceState(null, '', location.pathname);
  const good = p.get('state') === ls.get('state'), who = ls.get('who') === 'tasks' ? 'tasks' : 'main', silent = ls.get('silent') === '1'; ls.del('state');
  const r = err => ({ who, silent, err });
  if (!good) return r('ログインを確認できませんでした。もう一度お試しください');
  if (p.has('error')) return r(['interaction_required', 'login_required', 'consent_required', 'account_selection_required'].includes(p.get('error')) ? '自動で再接続できませんでした。「再接続」を押してください' : 'Googleへの接続がキャンセルされました');
  const got = (p.get('scope') || '').split(' ');
  if (!p.get('access_token') || !(who === 'tasks' ? [TASKS] : SCOPES).every(s => got.includes(s))) return r('許可が足りません。Googleの画面ですべての項目にチェックを入れてください');
  ls.set(key(who, 'token'), p.get('access_token')); ls.set(key(who, 'exp'), Date.now() + Number(p.get('expires_in')) * 1000); ls.set(key(who, 'linked'), '1');
  if (who === 'tasks') ls.del('t.ok');
  return r('');
}
export async function logout(who = 'main') {
  for (const k of ['token', 'exp', 'linked', 'hint', 'ok']) ls.del(key(who, k));
  if (who === 'main') { await S.kvClear('ev:'); await S.kvClear('cals'); }
}
// ログインし直したとき、前と別のアカウントなら true（控えを混ぜないため）
export async function verifyTasks() {
  if (ls.get('t.ok') === '1') return false;
  const { email = '' } = await call('/oauth2/v3/userinfo', { who: 'tasks' }), old = account('tasks');
  if (email) ls.set('t.hint', email); ls.set('t.ok', '1');
  return !!(old && email && old !== email);
}
class GErr extends Error { constructor(code, m) { super(m); this.code = code; } }
export async function call(path, { method = 'GET', q, body, type, who = 'main' } = {}) {
  const base = path.startsWith('/tasks/') ? 'https://tasks.googleapis.com' : API;
  if (!active(who)) throw new GErr('auth', 'Googleに再接続してください');
  let r;
  try {
    r = await fetch(base + path + (q ? '?' + new URLSearchParams(q) : ''), { method, headers: { Authorization: 'Bearer ' + ls.get(key(who, 'token')), ...(body ? { 'Content-Type': type || 'application/json' } : {}) }, body: body && typeof body !== 'string' ? JSON.stringify(body) : body });
  } catch { throw new GErr('net', '通信できませんでした。電波の状態を確認してください'); }
  if (r.status === 401) { ls.set(key(who, 'exp'), 0); throw new GErr('auth', 'Googleに再接続してください'); }
  if (!r.ok) {
    const er = (await r.json().catch(() => null))?.error, reason = er?.errors?.[0]?.reason || '';
    if (reason === 'accessNotConfigured' || er?.details?.some?.(d => d?.reason === 'SERVICE_DISABLED')) throw new GErr('setup', who === 'tasks' ? 'Google CloudでGoogle Tasks APIを有効にしてください' : 'Google CloudでCalendar APIとDrive APIを有効にしてください');
    if (r.status === 429 || /limit|quota/i.test(reason)) throw new GErr('busy', 'Googleが混み合っています。少し待ってからお試しください');
    throw new GErr(r.status, r.status === 403 ? 'この操作は許可されていません' : r.status === 404 || r.status === 410 ? '見つかりません。Google側で削除された可能性があります' : `Googleでエラーが発生しました (${r.status})`);
  }
  return r.status === 204 ? null : r.json();
}
export async function pages(path, q, who) {
  const out = []; let pageToken;
  do { const r = await call(path, { who, q: { ...q, ...(pageToken ? { pageToken } : {}) } }); out.push(...(r.items || [])); pageToken = r.nextPageToken; } while (pageToken);
  return out;
}
export async function calendars() {
  const l = (await pages('/calendar/v3/users/me/calendarList', { maxResults: 250 })).map(c => ({ id: c.id, name: c.summaryOverride || c.summary || c.id, color: /^#[0-9a-f]{6}$/i.test(c.backgroundColor) ? c.backgroundColor : '#787774', write: ['owner', 'writer'].includes(c.accessRole), primary: !!c.primary }));
  l.sort((a, b) => b.primary - a.primary || b.write - a.write);
  const p = l.find(c => c.primary); if (p) ls.set('hint', p.id);
  await S.kvSet('cals', l); return l;
}
const evPath = (cal, id) => `/calendar/v3/calendars/${encodeURIComponent(cal)}/events` + (id ? '/' + encodeURIComponent(id) : '');
function slim(e, cal) {
  return { id: e.id, cal, title: e.summary || '（タイトルなし）', start: e.start, end: e.end, place: e.location || '', desc: e.description || '', link: e.htmlLink || '', rec: !!e.recurringEventId, guests: (e.attendees || []).filter(a => !a.self && !a.resource).length, edit: (!e.eventType || e.eventType === 'default') && (!e.organizer || !!e.organizer.self || !!e.guestsCanModify) };
}
export async function events(cal, from, to) {
  return (await pages(evPath(cal), { timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: 250 })).filter(e => e.status !== 'cancelled' && e.start && e.end).map(e => slim(e, cal));
}
const notify = g => g ? { sendUpdates: 'all' } : undefined;
export const addEvent = (cal, body) => call(evPath(cal), { method: 'POST', body });
export const editEvent = (e, body) => call(evPath(e.cal, e.id), { method: 'PATCH', body, q: notify(e.guests) });
export const delEvent = e => call(evPath(e.cal, e.id), { method: 'DELETE', q: notify(e.guests) });

// ドライブ同期：全ファイルを取り込み → 端末側に新しいものがあれば書き戻す
let busy = null;
export function sync() { return busy ||= run().finally(() => busy = null); }
async function run() {
  const changed = new Set();
  const { files = [] } = await call('/drive/v3/files', { q: { spaces: 'appDataFolder', q: "name='micnote.json' and trashed=false", orderBy: 'createdTime', fields: 'files(id)' } });
  const remote = new Map();
  for (const f of files) {
    const d = await call('/drive/v3/files/' + encodeURIComponent(f.id), { q: { alt: 'media' } });
    if (!Array.isArray(d?.items)) throw new GErr('data', '同期データを読み取れませんでした');
    for (const i of d.items) if (i && !(remote.get(i.id)?.updated >= i.updated)) remote.set(i.id, i);
    for (const id of await S.mergeIn(d.items)) changed.add(id);
  }
  const rev = S.getRev(), mine = S.dump();
  if (mine.some(i => remote.get(i.id)?.updated !== i.updated)) {
    const data = JSON.stringify({ v: 1, items: mine });
    if (files.length) await call('/upload/drive/v3/files/' + encodeURIComponent(files[0].id), { method: 'PATCH', q: { uploadType: 'media' }, body: data });
    else {
      const b = 'micnote' + crypto.randomUUID();
      await call('/upload/drive/v3/files', { method: 'POST', q: { uploadType: 'multipart' }, type: 'multipart/related; boundary=' + b, body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"micnote.json","parents":["appDataFolder"]}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${data}\r\n--${b}--` });
    }
  }
  return { changed, more: S.getRev() !== rev };
}
