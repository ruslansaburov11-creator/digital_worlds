// HTTP 429 from Supabase Auth: which message, how long the lock lasts, and that the lock survives a reload. Run: node --experimental-strip-types tests/rateLimit.test.mjs
const store = new Map();
globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { describeRateLimit, describeMailFailure, cooldownLeft, startCooldown } = await import('../src/lib/rateLimit.ts');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };

const cap = describeRateLimit({ status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' }, 'help@example.com');
ok(cap && cap.kind === 'email_cap' && cap.cooldownSec >= 60, 'the project e-mail cap (the 7th-tester error) is recognised');
ok(/10–15 минут/.test(cap.message) && /час/.test(cap.message) && /@/.test(cap.message), 'the message says what happened, how long to wait and how to reach us');
ok(!/error|rate|limit|429/i.test(cap.message), 'no technical text reaches the person');
const same = describeRateLimit({ status: 429, code: 'over_email_send_rate_limit', message: 'For security purposes, you can only request this after 42 seconds.' });
ok(same.kind === 'same_address' && same.cooldownSec === 43 && /43 с/.test(same.message), 'a per-address wait is parsed from the server message (42 s -> 43 s lock)');
ok(describeRateLimit({ status: 429, code: 'over_request_rate_limit', message: 'Request rate limit reached' }).kind === 'request_rate', 'the per-network request limit is recognised');
ok(describeRateLimit({ status: 429, message: '' }).cooldownSec === 60, 'any other 429 locks for a minute');
ok(describeRateLimit({ message: 'Too many requests' }) !== null, 'the English "too many" text is recognised without a status');
ok(describeRateLimit({ code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 }) === null, 'a wrong password is not a rate limit');
ok(describeRateLimit({ code: 'user_already_exists', status: 422, message: 'User already registered' }) === null, 'an existing account is not a rate limit');
ok(describeRateLimit(null) === null && describeRateLimit(undefined) === null, 'no error -> nothing');
ok(describeRateLimit({ message: 'For security purposes, you can only request this after 99999 seconds' }).cooldownSec === 3600, 'a absurd wait is capped at one hour');

const t0 = 1_000_000;
ok(cooldownLeft('x', t0) === 0, 'no lock at the start');
startCooldown('x', 120, t0);
ok(cooldownLeft('x', t0 + 1000) === 119 && cooldownLeft('x', t0 + 119_500) === 1, 'the countdown is kept (it is stored, so a page reload does not unlock the form)');
ok(cooldownLeft('x', t0 + 121_000) === 0, 'the lock ends by itself');
ok(cooldownLeft('other', t0 + 1000) === 0, 'a lock of one form does not block another');
const mf = describeMailFailure({ status: 500, code: 'unexpected_failure', message: 'Error sending confirmation email' }, 'help@example.com');
ok(mf && /временный сбой/.test(mf.message) && mf.cooldownSec === 60, 'an SMTP failure ("Error sending confirmation email") gets a calm message and a short lock');
ok(describeMailFailure({ status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' }) === null, 'a wrong password is not a mail failure');
console.log(`RATE LIMIT: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
