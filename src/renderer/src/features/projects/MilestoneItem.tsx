import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Lock,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { checklistProgress, type MilestoneState } from '../../../../shared/progress';
import type { Milestone, Project } from '../../../../shared/projects';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { cn } from '../../lib/cn';
import { useProjects } from '../../stores/projects';
import { PRIORITY_LABELS, PRIORITY_TONES, formatTimestamp } from '../tasks/labels';
import { LinkList } from './Links';
import { STATE_LABELS, dueText } from './model';

const NODE: Record<MilestoneState, string> = {
  done: 'border-success bg-success text-white',
  blocked: 'border-line-strong bg-raised text-muted',
  overdue: 'border-danger bg-danger-soft text-danger',
  ready: 'border-accent bg-accent-soft text-accent-ink',
};

const STATE_TONES = {
  done: 'success',
  blocked: 'neutral',
  overdue: 'danger',
  ready: 'accent',
} as const;

const DUE_TONES = { neutral: 'text-muted', warning: 'text-warning', danger: 'text-danger' };

function StateIcon({ state }: { state: MilestoneState }) {
  const props = { size: 14, strokeWidth: 2.25, 'aria-hidden': true } as const;
  if (state === 'done') return <Check {...props} />;
  if (state === 'blocked') return <Lock {...props} />;
  if (state === 'overdue') return <AlertTriangle {...props} />;
  return <span aria-hidden className="size-2 rounded-full bg-current" />;
}

/** One milestone on the project's timeline, with its checklist and actions. */
export function MilestoneItem({
  project,
  milestone,
  state,
  index,
  last,
  today,
  highlighted,
  onEdit,
  onSetDone,
  onDelete,
}: {
  project: Project;
  milestone: Milestone;
  state: MilestoneState;
  index: number;
  last: boolean;
  today: string;
  highlighted: boolean;
  onEdit: () => void;
  onSetDone: (done: boolean) => void;
  onDelete: () => void;
}) {
  const toggleChecklistItem = useProjects((store) => store.toggleChecklistItem);
  const move = useProjects((store) => store.moveMilestone);
  const [open, setOpen] = useState(highlighted || state === 'ready' || state === 'overdue');
  const element = useRef<HTMLLIElement>(null);
  const done = milestone.completedAt !== null;
  const due = dueText(milestone.dueDate, today, done);
  const checklist = checklistProgress(milestone.checklist);
  const waitingFor = milestone.dependsOn.flatMap((id) => {
    const found = project.milestones.find((item) => item.id === id);
    return found ? [found] : [];
  });
  const allChecked = !done && checklist.total > 0 && checklist.done === checklist.total;
  const panelId = `milestone-${milestone.id}`;

  // Opening a milestone from elsewhere expands it; adjusting state while rendering avoids an effect.
  const [wasHighlighted, setWasHighlighted] = useState(highlighted);
  if (highlighted !== wasHighlighted) {
    setWasHighlighted(highlighted);
    if (highlighted) setOpen(true);
  }

  useEffect(() => {
    if (highlighted) element.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [highlighted]);

  return (
    <li ref={element} className="relative flex gap-3 pb-4 last:pb-0">
      {!last && (
        <span aria-hidden className="absolute top-8 bottom-0 left-[13px] w-px bg-line-strong" />
      )}
      <span
        className={cn(
          'z-10 mt-1.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2',
          NODE[state],
        )}
      >
        <StateIcon state={state} />
      </span>

      <div
        className={cn(
          'min-w-0 flex-1 rounded-xl border bg-surface shadow-card transition-shadow',
          highlighted ? 'border-accent ring-2 ring-accent/30' : 'border-line',
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full min-w-0 items-start gap-3 px-4 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={cn('font-medium', done && 'text-muted line-through')}>
                {milestone.title}
              </span>
              <Badge tone={STATE_TONES[state]}>{STATE_LABELS[state]}</Badge>
              <Badge tone={PRIORITY_TONES[milestone.priority]}>
                {PRIORITY_LABELS[milestone.priority]}
              </Badge>
              {project.weighted && <Badge>Weight {milestone.weight}</Badge>}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
              {due && <span className={cn('tabular-nums', DUE_TONES[due.tone])}>{due.text}</span>}
              {checklist.total > 0 && (
                <span className="tabular-nums">
                  {checklist.done} of {checklist.total} actions
                </span>
              )}
              {waitingFor.length > 0 && !done && (
                <span>After {waitingFor.map((item) => item.title).join(', ')}</span>
              )}
              {done && milestone.completedAt && (
                <span>Completed {formatTimestamp(milestone.completedAt)}</span>
              )}
            </span>
          </span>
          <ChevronDown
            size={16}
            aria-hidden
            className={cn('mt-1 shrink-0 text-muted transition-transform', open && 'rotate-180')}
          />
        </button>

        {open && (
          <div id={panelId} className="flex flex-col gap-3 border-t border-line px-4 py-3">
            {milestone.description && <p className="text-[13px]">{milestone.description}</p>}
            {milestone.instructions && (
              <div>
                <p className="text-xs font-medium text-muted">Instructions</p>
                <p className="mt-1 text-[13px] whitespace-pre-wrap">{milestone.instructions}</p>
              </div>
            )}

            {milestone.checklist.length > 0 && (
              <ul aria-label={`Checklist for ${milestone.title}`} className="flex flex-col gap-0.5">
                {milestone.checklist.map((item) => (
                  <li key={item.id}>
                    <label className="flex items-start gap-2.5 rounded-lg px-1 py-1 text-[13px] hover:bg-raised">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(event) =>
                          void toggleChecklistItem(item.id, event.target.checked)
                        }
                        className="mt-0.5 size-4 accent-accent"
                      />
                      <span className={cn(item.done && 'text-muted line-through')}>
                        {item.title}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}

            {milestone.notes && (
              <div>
                <p className="text-xs font-medium text-muted">Notes</p>
                <p className="mt-1 text-[13px] whitespace-pre-wrap">{milestone.notes}</p>
              </div>
            )}
            <LinkList links={milestone.links} />

            {allChecked && (
              <p className="flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2 text-[13px] text-success">
                Every action is checked off.
                <Button className="ml-auto" onClick={() => onSetDone(true)}>
                  Mark milestone complete
                </Button>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {done ? (
                <Button onClick={() => onSetDone(false)}>
                  <RotateCcw size={14} aria-hidden />
                  Reopen
                </Button>
              ) : (
                <Button variant="primary" onClick={() => onSetDone(true)}>
                  <Check size={14} aria-hidden />
                  Mark complete
                </Button>
              )}
              <Button onClick={onEdit}>
                <Pencil size={14} aria-hidden />
                Edit
              </Button>
              <span className="flex-1" />
              <IconButton
                label={`Move ${milestone.title} up`}
                icon={ArrowUp}
                disabled={index === 0}
                onClick={() => void move(project, milestone.id, -1)}
              />
              <IconButton
                label={`Move ${milestone.title} down`}
                icon={ArrowDown}
                disabled={last}
                onClick={() => void move(project, milestone.id, 1)}
              />
              <IconButton label={`Delete ${milestone.title}`} icon={Trash2} onClick={onDelete} />
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
