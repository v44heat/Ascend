import { ArrowRight, CalendarClock, ChartColumn, ListChecks, Repeat, Target } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useNow } from '../../lib/useNow';
import { getPage, type PageId } from '../../navigation';
import { useNavigation } from '../../stores/navigation';
import { DayHorizon } from './DayHorizon';

function OpenPage({ page }: { page: PageId }) {
  const navigate = useNavigation((state) => state.navigate);
  return (
    <Button onClick={() => navigate(page)}>
      Open {getPage(page).label}
      <ArrowRight size={14} aria-hidden />
    </Button>
  );
}

// Every panel is an honest empty state until its module stores real records.
export function OverviewPage() {
  const now = useNow();
  return (
    <div className="flex flex-col gap-4">
      <DayHorizon now={now} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Today’s priorities" className="lg:col-span-2">
          <EmptyState icon={ListChecks} title="No tasks yet" action={<OpenPage page="tasks" />}>
            Task management arrives in Phase 2. Today’s tasks will be ordered here by priority.
          </EmptyState>
        </Card>
        <Card title="Upcoming deadlines">
          <EmptyState
            icon={CalendarClock}
            title="No deadlines"
            action={<OpenPage page="calendar" />}
          >
            Due dates appear here once tasks and the calendar are in place.
          </EmptyState>
        </Card>
        <Card title="Weekly completion" className="lg:col-span-2">
          <EmptyState
            icon={ChartColumn}
            title="No history to chart"
            action={<OpenPage page="analytics" />}
          >
            This chart is drawn only from tasks you actually complete.
          </EmptyState>
        </Card>
        <Card title="Habits">
          <EmptyState icon={Repeat} title="No habits yet" action={<OpenPage page="habits" />}>
            Check-ins and streaks arrive in Phase 5.
          </EmptyState>
        </Card>
        <Card title="Active goals and projects" className="lg:col-span-3">
          <EmptyState icon={Target} title="No projects yet" action={<OpenPage page="projects" />}>
            Progress for each project will be calculated from its milestones, starting in Phase 4.
          </EmptyState>
        </Card>
      </div>
    </div>
  );
}
