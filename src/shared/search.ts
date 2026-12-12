import { z } from 'zod';

export const SEARCH_KINDS = ['task', 'project', 'goal', 'milestone', 'habit'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const MIN_QUERY = 2;
export const searchQuerySchema = z.string().trim().min(MIN_QUERY).max(100);

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  /** A short line that helps tell similar results apart, such as the project a milestone is in. */
  detail: string;
  /** A milestone belongs to a project, which is what opens when it is chosen. */
  projectId: string | null;
  /** Finished tasks and milestones. Shown, but ranked after open ones. */
  done: boolean;
  archived: boolean;
}
