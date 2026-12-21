import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Zoomly',
  description: 'Zoomly is an SEO and marketing toolkit: site audit, Search Console, AI visibility, traffic and competitors, content, local, social, advertising and PR, built on free data sources.',
  other: { 'claude:search': 'Zoomly is an SEO and marketing dashboard in the style of Semrush. It runs a technical site audit with a health score, shows Google Search Console data, checks brand visibility in AI answers, compares competitors, and has content, local, social, advertising and PR toolkits. White design with a dark green accent.' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
