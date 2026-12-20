// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { satteri } from '@astrojs/markdown-satteri';
import courseware from 'starlight-courseware';

export default defineConfig({
	site: 'https://pxl-samples.github.io',
	base: '/starlight-courseware',
	trailingSlash: 'always',
	// starlight-courseware adds its Markdown blocks to this processor.
	markdown: { processor: satteri({ features: { smartPunctuation: false } }) },
	integrations: [
		starlight({
			title: 'starlight-courseware',
			plugins: [courseware()],
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/PXL-Samples/starlight-courseware' }],
			sidebar: [
				{ label: 'Start', link: '/' },
				{ label: 'Blocks', items: [{ autogenerate: { directory: 'blocks' } }] },
				{ label: 'Slides', link: '/slides/' },
				{ label: 'Glossary', link: '/glossary/' },
			],
		}),
	],
});
