import { ArrowRight, Repeat, Target } from 'lucide-react';
import { toDateKey } from '../../../../shared/dates';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useNow } from '../../lib/useNow';
import { getPage, type PageId } from '../../navigation';
import { useNavigation } from '../../stores/navigation';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { isOpen } from '../tasks/filters';
import { TaskGate } from '../tasks/TaskGate';
import { DayHorizon } from './DayHorizon';
import { ActivityPanel, DeadlinePanel, PriorityPanel, TaskStats, WeeklyPanel } from './TaskPanels';

function OpenPage({ page }: { page: PageId }) {
  const navigate = useNavigation((state) => state.navigate);
  return (
    <Button onClick={() => navigate(page)}>
      Open {getPage(page).label}
      <ArrowRight size={14} aria-hidden />
    </Button>
  );
}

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
            <Card title="Habits">
              <EmptyState icon={Repeat} title="No habits yet" action={<OpenPage page="habits" />}>
                Check-ins and streaks arrive in Phase 5.
              </EmptyState>
            </Card>
            <Card title="Active goals and projects">
              <EmptyState
                icon={Target}
                title="No projects yet"
                action={<OpenPage page="projects" />}
              >
                Goals and project progress arrive in Phase 4.
              </EmptyState>
            </Card>
          </div>
        </div>
      </TaskGate>
    </div>
  );
}
