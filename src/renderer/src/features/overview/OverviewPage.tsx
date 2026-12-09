import { toDateKey } from '../../../../shared/dates';
import { useNow } from '../../lib/useNow';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { isOpen } from '../tasks/filters';
import { TaskGate } from '../tasks/TaskGate';
import { HabitPanel } from './HabitPanel';
import { ProjectPanel } from './ProjectPanel';
import { DayHorizon } from './DayHorizon';
import { ActivityPanel, DeadlinePanel, PriorityPanel, TaskStats, WeeklyPanel } from './TaskPanels';

export function OverviewPage() {
  const now = useNow();
  const tasks = useTasks((state) => state.tasks);
  const openEditor = useTaskView((state) => state.openEditor);
  const timed = tasks.filter(
    (task) => isOpen(task) && task.dueDate === toDateKey(now) && task.dueTime,
  );

  return (
    <div className="flex flex-col gap-4">
      <DayHorizon
        now={now}
        deadlines={timed.map((task) => ({ id: task.id, title: task.title, time: task.dueTime! }))}
        onSelect={openEditor}
      />
      <TaskGate>
        <div className="flex flex-col gap-4">
          <TaskStats now={now} />
          <div className="grid gap-4 lg:grid-cols-3">
            <PriorityPanel now={now} className="lg:col-span-2" />
            <DeadlinePanel now={now} />
            <WeeklyPanel now={now} className="lg:col-span-2" />
            <ActivityPanel className="lg:row-span-2" />
            <HabitPanel now={now} />
            <ProjectPanel now={now} />
          </div>
        </div>
      </TaskGate>
    </div>
  );
}
