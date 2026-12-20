// Lets the site import YAML files as data: import d from '../diagrams/kernel-stack.yaml'.
// The file is parsed at build time; the browser gets plain JSON, without a YAML parser.
import { parse } from 'yaml';

export function yamlData() {
	return {
		name: 'course-yaml-data',
		transform(code, id) {
			if (!/\.ya?ml$/.test(id.split('?')[0])) return;
			return { code: `export default ${JSON.stringify(parse(code))};`, map: null };
		},
	};
}
