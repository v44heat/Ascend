import { describe, expect, it } from 'vitest';
import {
  checklistProgress,
  completedDependents,
  goalProgress,
  hasCycle,
  milestoneState,
  projectProgress,
  unmetPrerequisites,
  wouldCreateCycle,
} from '../../src/shared/progress';

const m = (id: string, done: boolean, weight = 1) => ({ id, done, weight });

describe('project progress', () => {
  it('is completed milestones over all milestones', () => {
    expect(projectProgress([m('a', true), m('b', false), m('c', false), m('d', true)], false)).toBe(
      50,
    );
    expect(projectProgress([m('a', true), m('b', false), m('c', false)], false)).toBe(33.3);
    expect(projectProgress([m('a', true), m('b', true)], false)).toBe(100);
    expect(projectProgress([m('a', false)], false)).toBe(0);
  });

  it('is 0, not 100, for a project with no milestones', () => {
    expect(projectProgress([], false)).toBe(0);
    expect(projectProgress([], true)).toBe(0);
  });

  it('ignores weights unless the project is weighted', () => {
    const milestones = [m('a', true, 1), m('b', false, 9)];
    expect(projectProgress(milestones, false)).toBe(50);
    expect(projectProgress(milestones, true)).toBe(10);
  });

  it('counts weights when weighted', () => {
    const milestones = [m('a', true, 5), m('b', true, 3), m('c', false, 2)];
    expect(projectProgress(milestones, true)).toBe(80);
    expect(projectProgress([m('a', false, 4), m('b', false, 6)], true)).toBe(0);
    expect(projectProgress([m('a', true, 4), m('b', true, 6)], true)).toBe(100);
  });

  it('rounds to one decimal place', () => {
    expect(projectProgress([m('a', true, 1), m('b', false, 2)], true)).toBe(33.3);
    expect(projectProgress([m('a', true, 2), m('b', false, 1)], true)).toBe(66.7);
  });
});

describe('goal and checklist progress', () => {
  it('averages the progress of its projects', () => {
    expect(goalProgress([100, 50, 0])).toBe(50);
    expect(goalProgress([33.3, 66.7])).toBe(50);
    expect(goalProgress([100])).toBe(100);
  });

  it('has no progress without projects', () => {
    expect(goalProgress([])).toBe(0);
  });

  it('counts checklist items', () => {
    expect(checklistProgress([{ done: true }, { done: false }, { done: false }])).toEqual({
      done: 1,
      total: 3,
      percent: 33.3,
    });
    expect(checklistProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
  });
});

describe('dependencies', () => {
  const edges = new Map([
    ['c', ['b']],
    ['b', ['a']],
  ]);

  it('finds the unfinished prerequisites', () => {
    expect(unmetPrerequisites('c', edges, new Set())).toEqual(['b']);
    expect(unmetPrerequisites('c', edges, new Set(['b']))).toEqual([]);
    expect(unmetPrerequisites('a', edges, new Set())).toEqual([]);
  });

  it('finds finished milestones that rely on one', () => {
    expect(completedDependents('a', edges, new Set(['b']))).toEqual(['b']);
    expect(completedDependents('a', edges, new Set())).toEqual([]);
  });

  it('detects loops before they are created', () => {
    expect(wouldCreateCycle(edges, 'a', 'c')).toBe(true); // a waits for c, c waits for b, b for a
    expect(wouldCreateCycle(edges, 'a', 'b')).toBe(true);
    expect(wouldCreateCycle(edges, 'a', 'a')).toBe(true);
    expect(wouldCreateCycle(edges, 'c', 'a')).toBe(false);
    expect(wouldCreateCycle(new Map(), 'a', 'b')).toBe(false);
  });

  it('detects loops in a complete set', () => {
    expect(hasCycle(edges)).toBe(false);
    expect(
      hasCycle(
        new Map([
          ['a', ['b']],
          ['b', ['a']],
        ]),
      ),
    ).toBe(true);
    expect(hasCycle(new Map([['a', ['a']]]))).toBe(true);
  });

  it('describes where a milestone stands', () => {
    const done = new Set(['a']);
    const today = '2026-03-10';
    expect(milestoneState({ id: 'a', done: true, dueDate: null }, edges, done, today)).toBe('done');
    expect(
      milestoneState({ id: 'c', done: false, dueDate: '2026-01-01' }, edges, done, today),
    ).toBe('blocked');
    expect(
      milestoneState({ id: 'b', done: false, dueDate: '2026-03-09' }, edges, done, today),
    ).toBe('overdue');
    expect(
      milestoneState({ id: 'b', done: false, dueDate: '2026-03-10' }, edges, done, today),
    ).toBe('ready');
    expect(milestoneState({ id: 'b', done: false, dueDate: null }, edges, done, today)).toBe(
      'ready',
    );
  });
});
