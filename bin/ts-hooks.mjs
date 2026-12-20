// Module hooks for scripts/check-diagrams.mjs: load the widget TypeScript in Node as Vite does
// (imports without an extension, parameter properties that Node's type stripping refuses).
import { transformWithOxc } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function resolve(specifier, context, next) {
	if (/^\.\.?\//.test(specifier) && !/\.[a-z]+$/.test(specifier)) return next(specifier + '.ts', context);
	return next(specifier, context);
}

export async function load(url, context, next) {
	if (!url.endsWith('.ts')) return next(url, context);
	const path = fileURLToPath(url);
	const { code } = await transformWithOxc(readFileSync(path, 'utf8'), path, { lang: 'ts' });
	return { format: 'module', source: code, shortCircuit: true };
}
