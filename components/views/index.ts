// One screen per menu item. Each file default-exports a React component with no props.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export const VIEWS: Record<string, LazyExoticComponent<ComponentType>> = {
  overview: lazy(() => import('./Overview')),
  'site-audit': lazy(() => import('./SiteAudit')),
  'search-console': lazy(() => import('./SearchConsole')),
  'ai-visibility': lazy(() => import('./AiVisibility')),
  traffic: lazy(() => import('./Traffic')),
  content: lazy(() => import('./Content')),
  local: lazy(() => import('./Local')),
  social: lazy(() => import('./Social')),
  advertising: lazy(() => import('./Advertising')),
  pr: lazy(() => import('./Pr')),
};
