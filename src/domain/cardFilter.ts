import type { CardAttributes, CardFilter, CompareOp } from './types';

export const COMPARE_OPS: CompareOp[] = ['eq', 'ne', 'lt', 'le', 'gt', 'ge'];
export const COMPARE_SYMBOLS: Record<CompareOp, string> = { eq: '=', ne: '≠', lt: '<', le: '≤', gt: '>', ge: '≥' };

const NUMBER = /^-?\d+(\.\d+)?$/;

/** Whether `a op b`. */
export function compareNumbers(a: number, op: CompareOp, b: number): boolean {
  switch (op) {
    case 'eq':
      return a === b;
    case 'ne':
      return a !== b;
    case 'lt':
      return a < b;
    case 'le':
      return a <= b;
    case 'gt':
      return a > b;
    case 'ge':
      return a >= b;
  }
}

/** The value of attribute `name` (names ignore case and surrounding spaces); empty when missing. */
export function attributeOf(attrs: CardAttributes | undefined, name: string): string {
  if (!attrs) return '';
  const key = name.trim().toLowerCase();
  const found = Object.keys(attrs).find((k) => k.trim().toLowerCase() === key);
  return found === undefined ? '' : attrs[found].trim();
}

/** Attribute `name` as a number (0 when missing or not a number). */
export function numericAttribute(attrs: CardAttributes | undefined, name: string): number {
  const v = attributeOf(attrs, name);
  return NUMBER.test(v) ? Number(v) : 0;
}

/** Whether a card with `attrs` passes `filter`: numbers compare as numbers, anything else as text ignoring case. */
export function matchesFilter(attrs: CardAttributes | undefined, filter: CardFilter): boolean {
  const a = attributeOf(attrs, filter.attribute);
  const b = filter.value.trim();
  if (NUMBER.test(a) && NUMBER.test(b)) return compareNumbers(Number(a), filter.op, Number(b));
  return compareNumbers(a.toLowerCase().localeCompare(b.toLowerCase()), filter.op, 0);
}

/** "type = enemy" for summaries. */
export function describeFilter(filter: CardFilter): string {
  return `${filter.attribute.trim() || '?'} ${COMPARE_SYMBOLS[filter.op]} ${filter.value.trim() || '(empty)'}`;
}

/** Attributes as text, e.g. "type=enemy, cost=3". */
export function formatAttributes(attrs: CardAttributes | undefined): string {
  return Object.entries(attrs ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

/** Reads "type=enemy, cost=3" (commas or new lines between pairs); undefined when there are none. */
export function parseAttributes(text: string): CardAttributes | undefined {
  const out: CardAttributes = {};
  for (const part of text.split(/[,\n;]/)) {
    const eq = part.indexOf('=');
    const name = (eq < 0 ? part : part.slice(0, eq)).trim();
    if (!name) continue;
    out[name.slice(0, 100)] = (eq < 0 ? '' : part.slice(eq + 1)).trim().slice(0, 200);
  }
  return Object.keys(out).length ? out : undefined;
}

/** Same attributes (for telling card copies apart). */
export function sameAttributes(a: CardAttributes | undefined, b: CardAttributes | undefined): boolean {
  const ka = Object.keys(a ?? {});
  const kb = Object.keys(b ?? {});
  return ka.length === kb.length && ka.every((k) => (a ?? {})[k] === (b ?? {})[k] && k in (b ?? {}));
}
