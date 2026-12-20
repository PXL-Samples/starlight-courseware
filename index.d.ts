import type { StarlightPlugin } from '@astrojs/starlight/types';

export interface CoursewareOptions {
	/** The default colors (styles/theme.css). Default true; false keeps Starlight's own. */
	theme?: boolean;
	/** The sidebar, top bar, trail and fold buttons. Default true; false keeps Starlight's own. */
	layout?: boolean;
	/** The slug of the glossary page in src/content/docs/. Default 'glossary'; false: no glossary links. */
	glossary?: string | false;
}

/** The starlight-courseware plugin: starlight({ plugins: [courseware()] }). */
export default function courseware(options?: CoursewareOptions): StarlightPlugin;
