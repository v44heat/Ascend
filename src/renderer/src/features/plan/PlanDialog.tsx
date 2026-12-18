import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import {
  BLOCK_LIMITS,
  blockEnd,
  blockProblem,
  describeMinutes,
  fromMinutes,
  overlaps,
  toMinutes,
  type TaskBlock,
} from '../../../../shared/blocks';
import { toDateKey, toTimeKey } from '../../../../shared/dates';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Field';
import { useBlocks } from '../../stores/blocks';
import { usePlanView, type PlanPreset } from '../../stores/planView';
import { useTasks } from '../../stores/tasks';

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 360];

/** The next half hour, or 09:00 on another day. */
export function suggestStart(date: string, now: Date): string {
  if (date !== toDateKey(now)) return '09:00';
  const next = Math.ceil((toMinutes(toTimeKey(now)) + 1) / 30) * 30;
  return next >= 24 * 60 ? '23:00' : fromMinutes(next);
}

/** Sets aside time for a task: a day, a start and a length. The deadline is not touched. */
export function PlanDialog() {
  const dialog = usePlanView((state) => state.dialog);
  if (!dialog) return null;
  return <PlanForm key={dialog.taskId} taskId={dialog.taskId} preset={dialog.preset} />;
}

function PlanForm({ taskId, preset }: { taskId: string; preset: PlanPreset }) {
  const close = usePlanView((state) => state.close);
  const task = useTasks((state) => state.tasks.find((item) => item.id === taskId));
  const blocks = useBlocks((state) => state.blocks);
  const plan = useBlocks((state) => state.plan);
  const unplan = useBlocks((state) => state.unplan);
  const existing = blocks.find((block) => block.taskId === taskId) ?? null;
  const now = new Date();
  const today = toDateKey(now);

  const initialDate = preset.date ?? existing?.date ?? task?.dueDate ?? today;
  const [date, setDate] = useState(initialDate < today ? today : initialDate);
  const [start, setStart] = useState(
    preset.start ?? existing?.start ?? suggestStart(initialDate < today ? today : initialDate, now),
  );
  const [minutes, setMinutes] = useState(existing?.minutes ?? BLOCK_LIMITS.defaultMinutes);
  const [saving, setSaving] = useState(false);

  if (!task) return null;
  const durations = DURATIONS.includes(minutes)
    ? DURATIONS
    : [...DURATIONS, minutes].sort((a, b) => a - b);

  const candidate: TaskBlock = { taskId, date, start, minutes, updatedAt: '' };
  const timeProblem = start ? blockProblem(start, minutes) : 'Choose a start time.';
  const dateProblem = !date
    ? 'Choose a day.'
    : date < today
      ? 'Choose today or a later day.'
      : null;
  const clashes =
    timeProblem || dateProblem
      ? []
      : blocks
          .filter((block) => block.taskId !== taskId && overlaps(candidate, block))
          .map((block) => ({
            block,
            title: useTasks.getState().tasks.find((item) => item.id === block.taskId)?.title,
          }));

  const save = async () => {
    setSaving(true);
    const ok = await plan({ taskId, date, start, minutes });
    setSaving(false);
    if (ok) close();
  };

  return (
    <Dialog label="Plan time" onClose={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!timeProblem && !dateProblem) void save();
        }}
      >
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-[15px] font-semibold">Plan time</h2>
          <p className="mt-0.5 truncate text-[13px] text-muted">{task.title}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 px-5 py-4">
          <Field label="Day" error={dateProblem ?? undefined} className="col-span-2">
            {(props) => (
              <Input
                {...props}
                type="date"
                min={today}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                data-autofocus
              />
            )}
          </Field>
          <Field label="Start">
            {(props) => (
              <Input
                {...props}
                type="time"
                step={BLOCK_LIMITS.step * 60}
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
            )}
          </Field>
          <Field label="Length" error={timeProblem && start ? timeProblem : undefined}>
            {(props) => (
              <Select
                {...props}
                value={minutes}
                onChange={(event) => setMinutes(Number(event.target.value))}
              >
                {durations.map((value) => (
                  <option key={value} value={value}>
                    {describeMinutes(value)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {!timeProblem && !dateProblem && (
            <p className="col-span-2 text-xs text-muted">
              Ends at {blockEnd({ start, minutes })}.
              {task.dueDate && task.dueDate !== date && ' The deadline stays where it is.'}
            </p>
          )}
          {clashes.length > 0 && (
            <p
              role="status"
              className="col-span-2 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning"
            >
              <TriangleAlert size={14} aria-hidden className="mt-px shrink-0" />
              <span>
                Overlaps {clashes.map((c) => c.title ?? 'another task').join(', ')} (
                {clashes.map((c) => `${c.block.start}–${blockEnd(c.block)}`).join(', ')}). You can
                still keep both.
              </span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-line px-5 py-3">
          {existing && (
            <Button
              variant="danger"
              onClick={() => {
                void unplan(taskId).then((ok) => ok && close());
              }}
            >
              Remove plan
            </Button>
          )}
          <span className="flex-1" />
          <Button onClick={close}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={saving || Boolean(timeProblem) || Boolean(dateProblem)}
          >
            {existing ? 'Save plan' : 'Plan time'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
