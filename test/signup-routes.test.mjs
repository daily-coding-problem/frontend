// Intent: a visitor can subscribe from the site; it shows success only when the api-service accepted the
// sign-up, says clearly when it did not, and never shows whether an address was already known.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import ts from 'typescript';

// Transpiled here because the check's Node 18 cannot load TypeScript; the routes import types only
async function route(name) {
	const source = await readFile(new URL(`../pages/api/${name}.ts`, import.meta.url), 'utf8');
	const { outputText } = ts.transpileModule(source, {
		compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
	});
	return (await import(`data:text/javascript,${encodeURIComponent(outputText)}`)).default;
}

const subscribe = await route('subscribe');
const verifyEmail = await route('verify-email');

const FAILED = { message: 'We could not sign you up. Please try again later.' };

// The api-service stand-in: a real server, so the address and body the route sends are what is read
let answer;
let received;
const service = http.createServer((req, res) => {
	let body = '';
	req.on('data', (chunk) => body += chunk);
	req.on('end', () => {
		received = { method: req.method, path: req.url, body: JSON.parse(body) };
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
	received = undefined;
	answer = { status: 202, text: 'Subscription request received.' };
});

async function call(handler, body, method = 'POST') {
	const result = { headers: {} };
	const res = {
		setHeader: (name, value) => result.headers[name] = value,
		status: (status) => (result.status = status, res),
		json: (json) => (result.json = json, res),
	};
	await handler({ method, body }, res);
	return result;
}

const visitor = { email: 'ada.madeup@example.test', timeZone: 'America/New_York' };

test('an accepted sign-up reaches the subscribe route and reports success', async () => {
	const result = await call(subscribe, visitor);

	assert.deepEqual(received, {
		method: 'POST',
		path: '/api/v1/subscriptions/subscribe',
		body: { email: 'ada.madeup@example.test', timezone: 'America/New_York' },
	});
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
	const result = await call(subscribe, visitor, 'GET');

	assert.equal(result.status, 405);
	assert.equal(received, undefined);
});

// ZeroBounce is paid and outside this computer, so fetch is replaced with its two documented answer shapes
async function check(t, reading) {
	t.mock.method(globalThis, 'fetch', async () => Response.json(reading));
	// Outside production the route admits only ZeroBounce's own sample addresses
	const mode = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	t.after(() => mode === undefined ? delete process.env.NODE_ENV : process.env.NODE_ENV = mode);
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
