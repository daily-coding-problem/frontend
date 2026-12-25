// Intent: a visitor can subscribe from the site; it shows success only when the api-service accepted the
// sign-up, says clearly when it did not, and never shows whether an address was already known.
// Intent: one visitor cannot repeatedly call the email check or sign-up, spending ZeroBounce credits or
// signing up other people's addresses in bulk, and a checked address is never written to the server log.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';
import ts from 'typescript';

// Transpiled here because the check's Node 18 cannot load TypeScript
const require = createRequire(import.meta.url);
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(readFileSync(file, 'utf8'), {
	compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);

const subscribe = require('../pages/api/subscribe.ts').default;
const verifyEmail = require('../pages/api/verify-email.ts').default;

const FAILED = { message: 'We could not sign you up. Please try again later.' };
const LIMITED = { message: 'Too many sign-ups from your network. Please try again tomorrow.' };

// The api-service stand-in: a real server, so the address and body the route sends are what is read
let answer;
let received;
const service = http.createServer((req, res) => {
	let body = '';
	req.on('data', (chunk) => body += chunk);
	req.on('end', () => {
		received.push({ method: req.method, path: req.url, body: JSON.parse(body) });
		res.writeHead(answer.status, { 'Content-Type': 'text/plain' });
		res.end(answer.text);
	});
});

before(async () => {
	await new Promise((resolve) => service.listen(0, '127.0.0.1', resolve));
	process.env.API_SERVICE = `http://127.0.0.1:${service.address().port}`;
});
after(() => service.close());
beforeEach(() => {
	received = [];
	answer = { status: 202, text: 'Subscription request received.' };
});

// The routes remember their callers between tests, so each call is a new visitor unless a test names one
let visitors = 0;

async function call(handler, body, { method = 'POST', address = `192.0.2.${++visitors}`, forwarded } = {}) {
	const result = { headers: {} };
	const res = {
		setHeader: (name, value) => result.headers[name] = value,
		status: (status) => (result.status = status, res),
		json: (json) => (result.json = json, res),
	};
	const headers = forwarded ? { 'x-forwarded-for': forwarded } : {};
	await handler({ method, body, headers, socket: { remoteAddress: address } }, res);
	return result;
}

const visitor = { email: 'ada.madeup@example.test', timeZone: 'America/New_York' };

test('an accepted sign-up reaches the subscribe route and reports success', async () => {
	const result = await call(subscribe, visitor);

	assert.deepEqual(received, [{
		method: 'POST',
		path: '/api/v1/subscriptions/subscribe',
		body: { email: 'ada.madeup@example.test', timezone: 'America/New_York' },
	}]);
	assert.equal(result.status, 200);
	assert.deepEqual(result.json, { success: true });
});

for (const [name, status, text] of [
	['the users route refusal', 403, ''],
	['an unreadable request', 400, 'Invalid subscription request.'],
	['an error naming a known address', 500, 'An error occurred: Key (email)=(ada.madeup@example.test) already exists'],
	['a 200 from something that is not the service', 200, '<!doctype html>'],
]) {
	test(`${name} is a failure that repeats nothing the service said`, async () => {
		answer = { status, text };

		const result = await call(subscribe, visitor);

		assert.equal(result.status, 502);
		assert.deepEqual(result.json, FAILED);
	});
}

test('a service that cannot be reached is a failure', async () => {
	const address = process.env.API_SERVICE;
	process.env.API_SERVICE = 'http://127.0.0.1:1';

	const result = await call(subscribe, visitor);
	process.env.API_SERVICE = address;

	assert.equal(result.status, 502);
	assert.deepEqual(result.json, FAILED);
});

test('only POST signs anyone up', async () => {
	const result = await call(subscribe, visitor, { method: 'GET' });

	assert.equal(result.status, 405);
	assert.deepEqual(received, []);
});

// ZeroBounce is paid and outside this computer, so fetch is replaced with its two documented answer shapes
function zeroBounce(t, reading) {
	// Outside production the route admits only ZeroBounce's own sample addresses
	setting(t, 'NODE_ENV', 'production');
	return t.mock.method(globalThis, 'fetch', async () => Response.json(reading)).mock;
}

function setting(t, name, value) {
	const kept = process.env[name];
	process.env[name] = value;
	t.after(() => kept === undefined ? delete process.env[name] : process.env[name] = kept);
}

async function check(t, reading) {
	zeroBounce(t, reading);
	return call(verifyEmail, { email: visitor.email });
}

test('a good address passes the email check', async (t) => {
	const result = await check(t, { status: 'valid', sub_status: '' });

	assert.equal(result.status, 200);
	assert.deepEqual(result.json, { isValid: true });
});

test('a bad address fails the email check', async (t) => {
	const result = await check(t, { status: 'invalid', sub_status: 'mailbox_not_found' });

	assert.equal(result.status, 400);
	assert.deepEqual(result.json, { isValid: false });
});

test('a checker that cannot answer is not reported as a bad address', async (t) => {
	const result = await check(t, { error: 'Invalid API Key or your account ran out of credits' });

	assert.equal(result.status, 502);
	assert.deepEqual(result.json, { message: 'We could not check your email address. Please try again later.' });
});

// Thirty different addresses sent at the same moment, as a script would
const burst = (handler, from) => Promise.all(Array.from({ length: 30 }, (_, i) =>
	call(handler, { email: `stranger${i}@example.test`, timeZone: 'America/New_York' }, from(i))));

const statuses = (results) => results.map(({ status }) => status).sort();
const TEN_OF_THIRTY = [...Array(10).fill(200), ...Array(20).fill(429)];

test('one visitor spends at most ten email checks a day', async (t) => {
	const requests = zeroBounce(t, { status: 'valid', sub_status: '' });

	const results = await burst(verifyEmail, () => ({ address: '198.51.100.1' }));

	assert.equal(requests.callCount(), 10);
	assert.deepEqual(statuses(results), TEN_OF_THIRTY);
	assert.deepEqual(results.at(-1).json, LIMITED);
});

test('one visitor signs up at most ten addresses a day, and the next day may sign up again', async (t) => {
	const from = { address: '198.51.100.2' };
	const start = Date.now();
	const clock = t.mock.method(Date, 'now', () => start);

	const results = await burst(subscribe, () => from);

	assert.equal(received.length, 10);
	assert.deepEqual(statuses(results), TEN_OF_THIRTY);
	assert.deepEqual(results.at(-1).json, LIMITED);
	assert.equal(results.at(-1).headers['Retry-After'], 86400);

	clock.mock.mockImplementation(() => start + 86_399_000);
	assert.equal((await call(subscribe, visitor, from)).status, 429);
	clock.mock.mockImplementation(() => start + 86_400_000);
	assert.equal((await call(subscribe, visitor, from)).status, 200);
});

test('a visitor who makes up a forwarded address is still one visitor', async () => {
	const results = await burst(subscribe, (i) => ({ address: '198.51.100.3', forwarded: `203.0.113.${i}` }));

	assert.deepEqual(statuses(results), TEN_OF_THIRTY);
});

test('behind our own proxy visitors are told apart by the address the proxy saw', async (t) => {
	setting(t, 'TRUSTED_PROXIES', '1');
	const proxy = { address: '10.0.0.1' };

	const results = await burst(subscribe, (i) => ({ ...proxy, forwarded: `203.0.113.${i}, 198.51.100.4` }));
	const other = await call(subscribe, visitor, { ...proxy, forwarded: '198.51.100.5' });

	assert.deepEqual(statuses(results), TEN_OF_THIRTY);
	assert.equal(other.status, 200);
});

test('every IPv6 address of one home connection is one visitor', async () => {
	const results = await burst(subscribe, (i) => ({ address: `2001:db8:0:4${i + 10}::${i + 1}` }));
	const neighbor = await call(subscribe, visitor, { address: '2001:db8:0:500::1' });

	assert.deepEqual(statuses(results), TEN_OF_THIRTY);
	assert.equal(neighbor.status, 200);
});

test('IPv4 visitors reaching an IPv6 socket are told apart', async () => {
	await burst(subscribe, () => ({ address: '::ffff:198.51.100.6' }));

	const other = await call(subscribe, visitor, { address: '::ffff:198.51.100.7' });

	assert.equal(other.status, 200);
});

for (const [name, mode, reading] of [
	['a good address', 'production', { status: 'valid', sub_status: '' }],
	['a bad address', 'production', { status: 'invalid', sub_status: 'mailbox_not_found' }],
	['an address the checker could not answer for', 'production', { error: 'Invalid API Key or your account ran out of credits' }],
	['an address refused outside production', 'development', {}],
]) {
	test(`the server log does not hold ${name}`, async (t) => {
		zeroBounce(t, reading);
		setting(t, 'NODE_ENV', mode);
		const lines = [];
		for (const level of ['log', 'info', 'warn', 'error']) {
			t.mock.method(console, level, (...words) => lines.push(words.join(' ')));
		}

		await call(verifyEmail, { email: visitor.email });

		assert.notEqual(lines.length, 0);
		assert.doesNotMatch(lines.join('\n'), /ada\.madeup/);
	});
}
