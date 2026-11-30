import type { ButtonStep } from './types';

/** Most steps a button holds, counting the steps inside If / Repeat blocks. */
export const MAX_STEPS = 100;
/** Most If / Repeat blocks inside each other. */
export const MAX_DEPTH = 3;

/** Steps that hold other steps. */
export const isBlock = (step: ButtonStep) => step.type === 'if' || step.type === 'repeat';

/** The step lists inside a block (If: then, else; Repeat: its steps); none for other steps. */
export function childLists(step: ButtonStep): ButtonStep[][] {
  if (step.type === 'if') return [step.thenSteps, step.elseSteps];
  if (step.type === 'repeat') return [step.steps];
  return [];
}

/** `step` with its lists replaced (same order as `childLists`). */
export function withChildLists(step: ButtonStep, lists: ButtonStep[][]): ButtonStep {
  if (step.type === 'if') return { ...step, thenSteps: lists[0] ?? [], elseSteps: lists[1] ?? [] };
  if (step.type === 'repeat') return { ...step, steps: lists[0] ?? [] };
  return step;
}

/** Number of steps, counting the ones inside blocks. */
export function countSteps(steps: readonly ButtonStep[]): number {
  return steps.reduce((n, s) => n + 1 + childLists(s).reduce((m, list) => m + countSteps(list), 0), 0);
}

/** Every step, blocks before their contents. */
export function allSteps(steps: readonly ButtonStep[]): ButtonStep[] {
  return steps.flatMap((s) => [s, ...childLists(s).flatMap(allSteps)]);
}

export function findStep(steps: readonly ButtonStep[], id: string): ButtonStep | undefined {
  return allSteps(steps).find((s) => s.id === id);
}

/** Applies `fn` to every step (a block after its contents); the same array when nothing changed. */
export function mapSteps(steps: ButtonStep[], fn: (s: ButtonStep) => ButtonStep): ButtonStep[] {
  let changed = false;
  const out = steps.map((s) => {
    const lists = childLists(s);
    const mapped = lists.map((list) => mapSteps(list, fn));
    const inner = mapped.some((list, i) => list !== lists[i]) ? withChildLists(s, mapped) : s;
    const next = fn(inner);
    if (next !== s) changed = true;
    return next;
  });
  return changed ? out : steps;
}

/** `steps` with the step that has `next`'s id replaced by `next`, wherever it is. */
export function replaceStep(steps: ButtonStep[], next: ButtonStep): ButtonStep[] {
  return mapSteps(steps, (s) => (s.id === next.id ? next : s));
}

/**
 * A step's place for messages and labels: "2" at the top, "2 then 1" / "2 else 1" / "2 repeat 1" inside a block.
 * Null when it isn't there.
 */
export function stepPath(steps: readonly ButtonStep[], id: string, prefix = ''): string | null {
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const here = `${prefix}${i + 1}`;
    if (s.id === id) return here;
    const lists = childLists(s);
    for (let k = 0; k < lists.length; k++) {
      const found = stepPath(lists[k], id, `${here} ${branchWord(s, k)} `);
      if (found) return found;
    }
  }
  return null;
}

/** Name of a block's `k`-th list in paths and headings. */
export function branchWord(block: ButtonStep, k: number): string {
  if (block.type === 'if') return k === 0 ? 'then' : 'else';
  return 'repeat';
}
