import { MIN_QUERY, type SearchKind, type SearchResult } from '../../shared/search';
import type { Db } from '../db/database';

const PER_KIND = 6;

interface Row {
  id: string;
  title: string;
  detail: string | null;
  project_id: string | null;
  done: number;
  archived: number;
  rank: number;
}

/** Escapes the characters LIKE treats as patterns, so what was typed is matched literally. */
const literal = (word: string) => word.replace(/[\\%_]/g, (char) => `\\${char}`);

/**
 * Finds tasks, projects, goals, milestones and habits by what was typed. Every word must appear
 * somewhere in the item; titles that start with the text come first. Nothing is changed.
 */
export class SearchService {
  constructor(private readonly db: Db) {}

  search(query: string): SearchResult[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (query.trim().length < MIN_QUERY || words.length === 0) return [];
    const whole = `${literal(query.trim().toLowerCase())}%`;
    const patterns = words.map((word) => `%${literal(word)}%`);

    /** One clause per word, each requiring a match in at least one of the columns. */
    const matching = (columns: string[]) =>
      patterns
        .map(
          () => `(${columns.map((column) => `lower(${column}) LIKE ? ESCAPE '\\'`).join(' OR ')})`,
        )
        .join(' AND ');
    const bind = (columnCount: number) =>
      patterns.flatMap((p) => Array<string>(columnCount).fill(p));

    const run = (
      kind: SearchKind,
      sql: string,
      columns: string[],
      extra: unknown[] = [],
    ): SearchResult[] =>
      (
        this.db
          .prepare(
            `${sql} AND ${matching(columns)} ORDER BY rank, done, archived, title COLLATE NOCASE LIMIT ${PER_KIND}`,
          )
          .all(...extra, whole, ...bind(columns.length)) as Row[]
      ).map((row) => ({
        kind,
        id: row.id,
        title: row.title,
        detail: row.detail ?? '',
        projectId: row.project_id,
        done: row.done === 1,
        archived: row.archived === 1,
      }));

    const startsWith = (column: string) =>
      `CASE WHEN lower(${column}) LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END`;

    const tasks = run(
      'task',
      `SELECT t.id, t.title AS title, NULL AS project_id,
              CASE WHEN t.due_date IS NULL THEN 'No due date' ELSE 'Due ' || t.due_date END AS detail,
              t.status IN ('completed','cancelled') AS done, 0 AS archived,
              ${startsWith('t.title')} AS rank
         FROM tasks t WHERE t.deleted_at IS NULL`,
      [
        't.title',
        't.description',
        "(SELECT group_concat(title, ' ') FROM subtasks WHERE task_id = t.id)",
      ],
    );
    const projects = run(
      'project',
      `SELECT p.id, p.title AS title, NULL AS project_id,
              COALESCE((SELECT title FROM goals WHERE id = p.goal_id), 'No goal') AS detail,
              0 AS done, p.archived_at IS NOT NULL AS archived,
              ${startsWith('p.title')} AS rank
         FROM projects p WHERE 1 = 1`,
      ['p.title', 'p.description', 'p.notes'],
    );
    const goals = run(
      'goal',
      `SELECT g.id, g.title AS title, NULL AS project_id,
              CASE WHEN g.target_date IS NULL THEN 'Goal' ELSE 'Goal, target ' || g.target_date END AS detail,
              0 AS done, g.archived_at IS NOT NULL AS archived,
              ${startsWith('g.title')} AS rank
         FROM goals g WHERE 1 = 1`,
      ['g.title', 'g.description'],
    );
    const milestones = run(
      'milestone',
      `SELECT m.id, m.title AS title, m.project_id, p.title AS detail,
              m.completed_at IS NOT NULL AS done, p.archived_at IS NOT NULL AS archived,
              ${startsWith('m.title')} AS rank
         FROM milestones m JOIN projects p ON p.id = m.project_id WHERE 1 = 1`,
      ['m.title', 'm.description', 'm.instructions', 'm.notes'],
    );
    const habits = run(
      'habit',
      `SELECT h.id, h.name AS title, NULL AS project_id, 'Habit' AS detail,
              0 AS done, h.archived_at IS NOT NULL AS archived,
              ${startsWith('h.name')} AS rank
         FROM habits h WHERE 1 = 1`,
      ['h.name', 'h.description'],
    );
    return [...tasks, ...projects, ...goals, ...milestones, ...habits];
  }
}
