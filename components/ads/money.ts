// Amount with an optional currency code; 2 decimals below 10, none above.
export const money = (n: number | null | undefined, cur: string): string =>
  n == null ? '\u2013' : `${cur ? cur + ' ' : ''}${n.toLocaleString('en', { minimumFractionDigits: n < 10 ? 2 : 0, maximumFractionDigits: n < 10 ? 2 : 0 })}`;
