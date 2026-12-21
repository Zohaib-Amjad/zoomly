'use client';
// Which competitors advertise (ad tags seen by the Traffic & Market scan) and links to the public ad libraries.
import { when } from '../../core/format';
import { adLibraryLinks } from '../../core/ads';
import { Muted, TableWrap } from '../ui';

// The parts of a saved Traffic & Market run (zoomly:marketRuns) this screen reads.
export type MarketRun = { at: string; sites?: Array<{ host: string; scan?: { error?: string; tech?: Array<{ name: string; category: string }> } | null }> };

export default function Rivals({ run, extra }: { run: MarketRun | undefined; extra: string[] }) {
  const scanned = run?.sites || [];
  const sites = [
    ...scanned.map((s) => ({ host: s.host, ads: (s.scan?.tech || []).filter((t) => t.category === 'Advertising').map((t) => t.name) as string[] | null })),
    ...extra.filter((h) => !scanned.some((s) => s.host === h)).map((h) => ({ host: h, ads: null as string[] | null })),
  ];
  if (!sites.length) return <Muted small>Compare competitors on Traffic &amp; Market, or add a website below, to see who advertises.</Muted>;
  const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;
  return (
    <>
      <TableWrap>
        <table>
          <thead><tr><th scope="col">Website</th><th scope="col">Ad tracking on the home page</th><th scope="col">See their ads</th></tr></thead>
          <tbody>
            {sites.map((s) => {
              const l = adLibraryLinks(s.host);
              return (
                <tr key={s.host}>
                  <td>{s.host}</td>
                  <td>{s.ads == null ? <span className="text-muted">Not scanned</span> : s.ads.length ? s.ads.join(', ') : <span className="text-muted">None found</span>}</td>
                  <td className="whitespace-nowrap"><a href={l.google} {...ext}>Google</a> · <a href={l.meta} {...ext}>Meta</a> · <a href={l.linkedin} {...ext}>LinkedIn</a></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableWrap>
      <Muted small>{run ? `Scan from ${when(run.at)}. ` : ''}The links open Google{'\u2019'}s Ads Transparency Center and the Meta and LinkedIn ad libraries, which show every ad a business runs, for free.</Muted>
    </>
  );
}
