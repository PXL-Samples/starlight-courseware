// starlight-courseware: a Starlight plugin for courses written in Markdown.
//
//   import courseware from 'starlight-courseware';
//   starlight({ title: 'My course', plugins: [courseware()] })
//
// It adds, to every page of the docs collection:
// - Markdown blocks: :::name widgets (a file in this package or in the site's src/widgets/),
//   :::diagram (YAML in src/diagrams/), :::cast (public/casts/), :::deck and ::::slide, ::::steps,
//   ::::tabs, :::filetree, :::figure, :::video, and the glossary links (src/content/docs/glossary.md);
// - the styles of all of these, and a theme (theme: false leaves it out);
// - the layout: no top bar on wide screens, the logo and search at the top of the sidebar, a trail
//   above the content, and side panels that fold away (layout: false leaves it out);
// - Expressive Code's collapsible sections and line numbers.
// A setting of the site's own Starlight config (customCss, components, expressiveCode) is kept and
// wins over the plugin's. README.md describes every block.
import { existsSync } from 'node:fs';
import { isSatteriProcessor } from '@astrojs/markdown-satteri';
import { pluginCollapsibleSections } from '@expressive-code/plugin-collapsible-sections';
import { pluginLineNumbers } from '@expressive-code/plugin-line-numbers';
import { widgetDirectives } from './markdown/widget-directives.mjs';
import { layoutDirectives } from './markdown/layout-directives.mjs';
import { glossary } from './markdown/glossary.mjs';
import { yamlData } from './markdown/yaml.mjs';

const NAME = 'starlight-courseware';

// Marks the page before it paints, so the static image of a figure can stay hidden until its canvas
// runs (styles/widgets.css); without JavaScript the class is missing and the image shows. The folded
// side panels (components/PanelFold.astro) are set here too, so a page opens with them folded
// instead of folding after it is shown.
const HEAD_SCRIPT =
	"(() => { const d = document.documentElement; d.classList.add('js'); try { if (localStorage.getItem('fold-nav') === '1') d.dataset.foldNav = ''; if (localStorage.getItem('fold-toc') === '1') d.dataset.foldToc = ''; } catch {} })();";

/**
 * @param {{ theme?: boolean, layout?: boolean, glossary?: string | false }} [options]
 *   theme: the default colors (styles/theme.css), default true.
 *   layout: the sidebar, top bar, trail and fold buttons, default true.
 *   glossary: the slug of the glossary page in src/content/docs/, default 'glossary'; false: none.
 * @returns {import('@astrojs/starlight/types').StarlightPlugin}
 */
export default function courseware(options = {}) {
	const { theme = true, layout = true, glossary: glossaryPage = 'glossary' } = options;
	const own = (p) => `${NAME}/${p}`;
	return {
		name: NAME,
		hooks: {
			'config:setup'({ config, updateConfig, addIntegration }) {
				const components = {
					MarkdownContent: own('components/MarkdownContent.astro'),
					...(layout
						? {
								Sidebar: own('components/Sidebar.astro'),
								Header: own('components/Header.astro'),
								Banner: own('components/Banner.astro'),
								PageSidebar: own('components/PageSidebar.astro'),
							}
						: {}),
				};
				const css = [...(theme ? ['styles/theme.css'] : []), ...(layout ? ['styles/base.css'] : []), 'styles/widgets.css', 'styles/layout.css', 'styles/slides.css'].map(own);
				const update = {
					customCss: [...css, ...(config.customCss ?? [])],
					components: { ...components, ...config.components },
					head: [...(config.head ?? []), { tag: 'script', content: HEAD_SCRIPT }],
				};
				if (config.expressiveCode !== false) {
					const ec = typeof config.expressiveCode === 'object' ? config.expressiveCode : {};
					update.expressiveCode = {
						// The theme's code colors: One Dark and One Light on the page's code background.
						...(theme
							? {
									themes: ['one-dark-pro', 'one-light'],
									styleOverrides: { codeBackground: 'var(--sl-color-gray-6)', borderColor: 'var(--sl-color-gray-5)' },
								}
							: {}),
						...ec,
						// Labs: collapse={1-12} folds boilerplate, showLineNumbers turns numbers on for one block.
						plugins: [...(ec.plugins ?? []), pluginCollapsibleSections(), pluginLineNumbers()],
						defaultProps: { showLineNumbers: false, collapseStyle: 'collapsible-auto', ...ec.defaultProps },
					};
				}
				updateConfig(update);

				addIntegration({
					name: NAME,
					hooks: {
						'astro:config:setup'({ config: astro, updateConfig: updateAstro, logger }) {
							const processor = astro.markdown?.processor;
							if (!isSatteriProcessor(processor)) {
								logger.warn(`${NAME} needs the Sätteri Markdown processor (markdown: { processor: satteri() }); its Markdown blocks will not work.`);
							} else {
								processor.options.features.directive = true;
								const root = astro.root;
								const base = astro.base.replace(/\/?$/, '/');
								const plugins = [];
								// The glossary runs first: it links the first use of each term on a page.
								const file = glossaryPage && new URL(`src/content/docs/${glossaryPage}.md`, root);
								if (file && existsSync(file)) plugins.push(glossary({ file, base, page: glossaryPage }));
								plugins.push(widgetDirectives({ root }), layoutDirectives());
								// Before Starlight's own (asides): ours leave unknown names alone for them.
								processor.options.mdastPlugins.unshift(...plugins);
							}
							updateAstro({
								vite: {
									// src/diagrams/*.yaml as data.
									plugins: [yamlData()],
									// The widget loader finds the site's widgets with import.meta.glob, which works only
									// on the source files, not on a pre-bundled copy.
									optimizeDeps: { exclude: [NAME] },
									ssr: { noExternal: [NAME] },
								},
							});
						},
					},
				});
			},
		},
	};
}
