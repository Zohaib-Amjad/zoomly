'use client';
import { napCheck, type LocalBiz, type LocalScan } from '../../core/local';
import { when } from '../../core/format';
import { CheckList, scoreTone } from '../content/Checks';
import { Grid, Notice, Stat, TableWrap } from '../ui';

function YesNo({ v }: { v: boolean }) {
  return <td className="num">{v ? <span className="font-bold text-brand" aria-label="Yes">{'\u2713'}</span> : <span className="font-bold text-err" aria-label="No">{'\u2715'}</span>}</td>;
}

/** Does the website show the same name, phone and address as the listing? Empty until a scan exists. */
export function NapResult({ biz, scan }: { biz: LocalBiz; scan: LocalScan }) {
  const r = napCheck(scan.pages, biz);
  return (
    <>
      <Grid className="mt-4">
        <Stat value={r.score} tone={scoreTone(r.score, 80, 50)} label="Listing match score out of 100"
          sub={`${scan.pages.length} page${scan.pages.length === 1 ? '' : 's'} read on ${scan.site.replace(/^https?:\/\//, '')} · ${when(scan.at)}`} />
        <TableWrap>
          <table>
            <thead><tr><th scope="col">Page</th><th scope="col" className="num">Name</th><th scope="col" className="num">Phone</th><th scope="col" className="num">Address</th><th scope="col" className="num">Data</th></tr></thead>
            <tbody>
              {r.rows.map((x, i) => (
                <tr key={x.url + i}>
                  <th scope="row" className="font-normal text-ink [overflow-wrap:anywhere]">{x.url.replace(/^https?:\/\/[^/]+/, '') || '/'}</th>
                  <YesNo v={x.name} /><YesNo v={x.phone} /><YesNo v={x.address} /><YesNo v={x.schema} />
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Grid>
      <CheckList checks={r.checks} className="mt-4" />
      {r.mismatch.length > 0 && (
        <Notice tone="warn" className="mt-4">
          The structured data on the site says {r.mismatch.map((m) => `${m.field} "${m.site}"`).join(', ')}, which doesn{'\u2019'}t match what you entered.
        </Notice>
      )}
    </>
  );
}
