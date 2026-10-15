// Linking Telegram failed: the person gets a clear, safe sentence and a short code; never a raw server message.
import { linkFailureMessage } from '../src/lib/telegramMessages.ts';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };
const m = (f) => linkFailureMessage(f);
ok(m({ code: 'telegram_invalid' }).text === 'Не удалось подтвердить данные Telegram. Закройте и снова откройте приложение из бота.', 'invalid data: the agreed sentence');
ok(m({ code: 'telegram_expired' }).text === 'Сессия Telegram устарела. Откройте кабинет заново через бота.', 'expired: the agreed sentence');
ok(m({ code: 'telegram_taken' }).text === 'Этот Telegram уже привязан к другому аккаунту.', 'taken: the agreed sentence');
ok(/другой Telegram/.test(m({ code: 'account_has_other_telegram' }).text) && /@Yungtus/.test(m({ code: 'account_inactive' }).text), 'other telegram / inactive account');
ok(/Войдите в аккаунт заново/.test(m({ code: 'unauthenticated', status: 401 }).text) && /Нет связи/.test(m({ code: 'network' }).text), 'signed out / offline');
for (const c of ['error', 'internal_error', 'weird_code', undefined]) { const t = m({ code: c, status: 500 }).text; ok(/Не получилось привязать Telegram/.test(t) && !/error|Something|wrong|internal/i.test(t), `unknown code ${c}: a safe generic sentence, no raw text`); }
const d = m({ status: 400, code: 'telegram_invalid', details: { reason: 'bad_signature', facts: { present: true, length: 612, has_hash: true, has_user: true, has_signature: true, auth_age_seconds: 14 } } });
ok(/telegram_invalid\/bad_signature/.test(d.code) && /HTTP 400/.test(d.code) && /длина 612/.test(d.code) && /возраст 14 с/.test(d.code), 'the code line carries only safe facts: reason, size, flags, age');
ok(!/[0-9a-f]{40,}|AA[A-Za-z0-9_-]{20,}/.test(d.code), 'no long opaque values in the code line');
console.log(`TELEGRAM MESSAGES: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
