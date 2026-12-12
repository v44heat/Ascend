import { z } from 'zod';
import { dateSchema, idSchema } from './fields';
import { CATEGORY_COLORS, PRIORITIES, type CategoryColor, type Priority } from './tasks';

export const PROJECT_LIMITS = {
  title: 200,
  description: 5000,
  instructions: 5000,
  notes: 10000,
  milestones: 100,
  checklist: 100,
  links: 30,
  label: 120,
  target: 2000,
  weightMax: 10,
  templateName: 60,
} as const;

const titleSchema = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(PROJECT_LIMITS.title, `Keep the title under ${PROJECT_LIMITS.title} characters.`);

const colorSchema = z.enum(CATEGORY_COLORS);
const prioritySchema = z.enum(PRIORITIES);

// ---------------------------------------------------------------------------------------------
// Links: web addresses and references to files on this computer.
// ---------------------------------------------------------------------------------------------

export const LINK_KINDS = ['web', 'file'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** A full Windows path (`C:\...`, `\\server\share`) or an absolute POSIX path. */
const ABSOLUTE_PATH = /^([a-zA-Z]:[\\/]|\\\\|\/)/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

/** Returns what is wrong with a link target, or null if it is acceptable. */
export function linkTargetProblem(kind: LinkKind, target: string): string | null {
  if (CONTROL_CHARACTERS.test(target)) return 'Remove the control characters.';
  if (kind === 'web') {
    try {
      const url = new URL(target);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return 'Web links must start with http:// or https://.';
      }
    } catch {
      return 'Enter a full web address, such as https://example.com.';
    }
    return null;
  }
  return ABSOLUTE_PATH.test(target)
    ? null
    : 'Enter the full path, such as C:\\Documents\\plan.docx.';
}

export const linkInputSchema = z
  .strictObject({
    id: idSchema.optional(),
    kind: z.enum(LINK_KINDS),
    label: z.string().trim().max(PROJECT_LIMITS.label, 'Keep the label shorter.'),
    target: z
      .string()
      .trim()
      .min(1, 'Enter an address or path.')
      .max(PROJECT_LIMITS.target, 'That is too long.'),
  })
  .superRefine((link, context) => {
    const problem = linkTargetProblem(link.kind, link.target);
    if (problem) context.addIssue({ code: 'custom', path: ['target'], message: problem });
  });
export type LinkInput = z.infer<typeof linkInputSchema>;

export interface Link {
  id: string;
  kind: LinkKind;
  label: string;
  target: string;
}

const linksField = z.array(linkInputSchema).max(PROJECT_LIMITS.links);

// ---------------------------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------------------------

export const goalInputSchema = z.strictObject({
  title: titleSchema,
  description: z.string().max(PROJECT_LIMITS.description, 'The description is too long.'),
  color: colorSchema,
  targetDate: dateSchema.nullable(),
});
export type GoalInput = z.infer<typeof goalInputSchema>;
export const goalUpdateSchema = z.strictObject({ id: idSchema, input: goalInputSchema });
export const archiveSchema = z.strictObject({ id: idSchema, archived: z.boolean() });

export interface Goal {
  id: string;
  title: string;
  description: string;
  color: CategoryColor;
  targetDate: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------------------------

export function projectDateProblems(project: { startDate: string | null; dueDate: string | null }) {
  return project.startDate && project.dueDate && project.startDate > project.dueDate
    ? [{ field: 'startDate' as const, message: 'The start date is after the due date.' }]
    : [];
}

export const projectInputSchema = z
  .strictObject({
    title: titleSchema,
    description: z.string().max(PROJECT_LIMITS.description, 'The description is too long.'),
    goalId: idSchema.nullable(),
    priority: prioritySchema,
    startDate: dateSchema.nullable(),
    dueDate: dateSchema.nullable(),
    /** Count milestones by their weight instead of equally. */
    weighted: z.boolean(),
    notes: z.string().max(PROJECT_LIMITS.notes, 'The notes are too long.'),
    links: linksField,
  })
  .superRefine((project, context) => {
    for (const problem of projectDateProblems(project)) {
      context.addIssue({ code: 'custom', path: [problem.field], message: problem.message });
    }
  });
export type ProjectInput = z.infer<typeof projectInputSchema>;
export const projectUpdateSchema = z.strictObject({ id: idSchema, input: projectInputSchema });

// ---------------------------------------------------------------------------------------------
// Milestones and their checklists
// ---------------------------------------------------------------------------------------------

export const checklistItemInputSchema = z.strictObject({
  id: idSchema.optional(),
  title: z
    .string()
    .trim()
    .min(1, 'Enter the action.')
    .max(PROJECT_LIMITS.title, `Keep it under ${PROJECT_LIMITS.title} characters.`),
  done: z.boolean(),
});

export const milestoneInputSchema = z.strictObject({
  title: titleSchema,
  description: z.string().max(PROJECT_LIMITS.description, 'The description is too long.'),
  instructions: z.string().max(PROJECT_LIMITS.instructions, 'The instructions are too long.'),
  priority: prioritySchema,
  dueDate: dateSchema.nullable(),
  weight: z
    .int()
    .min(1, 'Use 1 to 10.')
    .max(PROJECT_LIMITS.weightMax, `Use 1 to ${PROJECT_LIMITS.weightMax}.`),
  notes: z.string().max(PROJECT_LIMITS.notes, 'The notes are too long.'),
  checklist: z.array(checklistItemInputSchema).max(PROJECT_LIMITS.checklist),
  /** The milestones, in the same project, that must be finished first. */
  dependsOn: z.array(idSchema).max(PROJECT_LIMITS.milestones),
  links: linksField,
});
export type MilestoneInput = z.infer<typeof milestoneInputSchema>;

export const milestoneCreateSchema = z.strictObject({
  projectId: idSchema,
  input: milestoneInputSchema,
  override: z.boolean().optional(),
});
export const milestoneUpdateSchema = z.strictObject({
  id: idSchema,
  input: milestoneInputSchema,
  /** Allow the change even though it breaks a dependency. */
  override: z.boolean().optional(),
});
export const milestoneDoneSchema = z.strictObject({
  id: idSchema,
  done: z.boolean(),
  override: z.boolean().optional(),
});
export const milestoneReorderSchema = z.strictObject({
  projectId: idSchema,
  ids: z.array(idSchema).max(PROJECT_LIMITS.milestones),
});
export const checklistToggleSchema = z.strictObject({ itemId: idSchema, done: z.boolean() });

export interface ChecklistItem {
  id: string;
  title: string;
  done: boolean;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description: string;
  instructions: string;
  priority: Priority;
  dueDate: string | null;
  weight: number;
  position: number;
  notes: string;
  /** When it was completed. `null` while it is open. */
  completedAt: string | null;
  checklist: ChecklistItem[];
  dependsOn: string[];
  links: Link[];
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  goalId: string | null;
  title: string;
  description: string;
  priority: Priority;
  startDate: string | null;
  dueDate: string | null;
  weighted: boolean;
  notes: string;
  archived: boolean;
  links: Link[];
  milestones: Milestone[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectsSnapshot {
  goals: Goal[];
  projects: Project[];
  templates: ProjectTemplate[];
}

// ---------------------------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------------------------

export type ProjectAction =
  | 'created'
  | 'updated'
  | 'archived'
  | 'restored'
  | 'milestone_added'
  | 'milestone_updated'
  | 'milestone_completed'
  | 'milestone_reopened'
  | 'milestone_removed'
  | 'dependency_overridden';

export interface ProjectHistoryEntry {
  id: number;
  action: ProjectAction;
  /** The project, or the milestone the action was about. */
  title: string;
  occurredAt: string;
}

// ---------------------------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------------------------

export const templateMilestoneSchema = z.strictObject({
  title: titleSchema,
  description: z.string().max(PROJECT_LIMITS.description),
  instructions: z.string().max(PROJECT_LIMITS.instructions),
  priority: prioritySchema,
  weight: z.int().min(1).max(PROJECT_LIMITS.weightMax),
  /** Days after the project's start date. `null` leaves the milestone without a deadline. */
  offsetDays: z.int().min(0).max(3650).nullable(),
  checklist: z
    .array(z.string().trim().min(1).max(PROJECT_LIMITS.title))
    .max(PROJECT_LIMITS.checklist),
  /** Positions, in this list, of the milestones that come first. */
  dependsOn: z.array(z.int().min(0)).max(PROJECT_LIMITS.milestones),
});
export type TemplateMilestone = z.infer<typeof templateMilestoneSchema>;

export const templateStructureSchema = z
  .strictObject({
    description: z.string().max(PROJECT_LIMITS.description),
    weighted: z.boolean(),
    milestones: z.array(templateMilestoneSchema).max(PROJECT_LIMITS.milestones),
  })
  .superRefine((template, context) => {
    template.milestones.forEach((milestone, index) => {
      for (const position of milestone.dependsOn) {
        if (position === index || position >= template.milestones.length) {
          context.addIssue({
            code: 'custom',
            path: ['milestones', index, 'dependsOn'],
            message: 'A dependency points at a milestone that is not in the template.',
          });
        }
      }
    });
  });
export type TemplateStructure = z.infer<typeof templateStructureSchema>;

export interface ProjectTemplate extends TemplateStructure {
  id: string;
  name: string;
  /** Built-in templates are part of ASCEND and cannot be changed or removed. */
  builtin: boolean;
}

export const templateNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(
    PROJECT_LIMITS.templateName,
    `Keep the name under ${PROJECT_LIMITS.templateName} characters.`,
  );

export const saveTemplateSchema = z.strictObject({
  projectId: idSchema,
  name: templateNameSchema,
  description: z.string().max(PROJECT_LIMITS.description),
});

export const useTemplateSchema = z.strictObject({
  templateId: z.string().min(1).max(100),
  title: titleSchema,
  goalId: idSchema.nullable(),
  /** Milestone deadlines are counted from this date. Leave it out for no deadlines. */
  startDate: dateSchema.nullable(),
});

export const templateIdSchema = z.string().min(1).max(100);

export const updateTemplateSchema = z.strictObject({
  id: templateIdSchema,
  name: templateNameSchema,
  description: z.string().max(PROJECT_LIMITS.description),
});

export interface OpenLinkResult {
  opened: boolean;
}
