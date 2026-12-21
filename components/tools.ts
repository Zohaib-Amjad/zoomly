// The menu: Overview, then eight toolkits. Ids are the URL hash (#site-audit), kept from v0.1 so old links work.
export type Tool = { id: string; name: string; group?: string; order?: number };

export const TOOLS: Tool[] = [
  { id: 'overview', name: 'Overview' },
  { id: 'site-audit', name: 'Site Audit', group: 'SEO', order: 1 },
  { id: 'search-console', name: 'Search Console', group: 'SEO', order: 1 },
  { id: 'ai-visibility', name: 'AI Visibility', order: 2 },
  { id: 'traffic', name: 'Traffic & Market', order: 3 },
  { id: 'content', name: 'Content', order: 4 },
  { id: 'local', name: 'Local', order: 5 },
  { id: 'social', name: 'Social', order: 6 },
  { id: 'advertising', name: 'Advertising', order: 7 },
  { id: 'pr', name: 'PR', order: 8 },
];

export const toolById = (id: string): Tool => TOOLS.find((t) => t.id === id) || TOOLS[0];
