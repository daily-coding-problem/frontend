import { readFileSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);

// Transpiled here because the check's Node 18 cannot load TypeScript
require.extensions['.ts'] = require.extensions['.tsx'] = (module, file) => module._compile(ts.transpileModule(readFileSync(file, 'utf8'), {
	compilerOptions: {
		module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
	},
}).outputText, file);

// tsconfig.json's folder aliases, which Node does not know
const resolve = Module._resolveFilename;
Module._resolveFilename = (request, ...rest) =>
	resolve(request.replace(/^@(components|hooks|lib|sections)\//, `${root}$1/`), ...rest);

export const load = (path) => require(root + path).default;

export async function call(handler, req) {
	const result = { headers: {} };
	const res = {
		setHeader: (name, value) => result.headers[name] = value,
		status: (status) => (result.status = status, res),
		json: (json) => (result.json = json, res),
		send: (body) => (result.body = body, res),
	};
	await handler(req, res);
	return result;
}
