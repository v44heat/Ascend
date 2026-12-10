import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Bucket, ProjectComparison, StatusCounts } from '../../../../shared/analytics';
import type { DailyPoint } from '../../../../shared/analytics';
import { monthLabel, shortDate } from './format';

// Colours come from the theme, so charts follow the light and dark themes.
const AXIS = { fontSize: 12, fill: 'var(--muted)' } as const;
const GRID = 'var(--line)';
const TOOLTIP = {
  contentStyle: {
    background: 'var(--surface)',
    border: '1px solid var(--line-strong)',
    borderRadius: 8,
    fontSize: 12,
    color: 'var(--ink)',
  },
  labelStyle: { color: 'var(--ink)', fontWeight: 600 },
  itemStyle: { color: 'var(--ink)' },
  cursor: { fill: 'var(--raised)' },
} as const;

/** Frame for one chart: a fixed height so the chart has room, and a text alternative. */
function Frame({
  label,
  height = 240,
  children,
}: {
  label: string;
  height?: number;
  children: ReactNode;
}) {
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        {children as never}
      </ResponsiveContainer>
    </div>
  );
}

export function DailyChart({ daily }: { daily: readonly DailyPoint[] }) {
  const data = daily.map((point) => ({
    label: shortDate(point.date),
    'Completed on time': point.onTime,
    'Completed late or undated': point.completed - point.onTime,
  }));
  return (
    <Frame label="Bar chart of tasks completed each day">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis
          dataKey="label"
          tick={AXIS}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          minTickGap={24}
        />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...TOOLTIP} />
        <Bar dataKey="Completed on time" stackId="a" fill="var(--success)" />
        <Bar
          dataKey="Completed late or undated"
          stackId="a"
          fill="var(--accent)"
          radius={[3, 3, 0, 0]}
        />
      </BarChart>
    </Frame>
  );
}

export function WeeklyChart({ weeks }: { weeks: readonly Bucket[] }) {
  const data = weeks.map((week) => ({
    label: shortDate(week.key),
    'Completed on time': week.onTime,
    'Completed late or undated': week.completed - week.onTime,
  }));
  return (
    <Frame label="Bar chart of tasks completed each week, weeks starting on Monday">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis
          dataKey="label"
          tick={AXIS}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          minTickGap={16}
        />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...TOOLTIP} />
        <Legend wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
        <Bar dataKey="Completed on time" stackId="a" fill="var(--success)" />
        <Bar
          dataKey="Completed late or undated"
          stackId="a"
          fill="var(--accent)"
          radius={[3, 3, 0, 0]}
        />
      </BarChart>
    </Frame>
  );
}

export function MonthlyChart({ months }: { months: readonly Bucket[] }) {
  const data = months.map((month) => ({
    label: monthLabel(month.key),
    Completed: month.completed,
    Created: month.created,
  }));
  return (
    <Frame label="Line chart of tasks created and completed each month">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis
          dataKey="label"
          tick={AXIS}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          minTickGap={16}
        />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...TOOLTIP} />
        <Legend wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
        <Line
          type="linear"
          dataKey="Completed"
          stroke="var(--success)"
          strokeWidth={2.5}
          dot={{ r: 3 }}
        />
        <Line
          type="linear"
          dataKey="Created"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeDasharray="5 4"
          dot={{ r: 3 }}
        />
      </LineChart>
    </Frame>
  );
}

export const STATUS_META = [
  { key: 'pending', label: 'Pending', color: 'var(--accent)' },
  { key: 'in_progress', label: 'In progress', color: 'var(--warning)' },
  { key: 'completed', label: 'Completed', color: 'var(--success)' },
  { key: 'cancelled', label: 'Cancelled', color: 'var(--faint)' },
] as const;

export function StatusChart({ statuses }: { statuses: StatusCounts }) {
  const data = STATUS_META.map((meta) => ({
    name: meta.label,
    value: statuses[meta.key],
    color: meta.color,
  })).filter((item) => item.value > 0);
  return (
    <Frame label="Donut chart of tasks by status" height={200}>
      <PieChart>
        <Tooltip {...TOOLTIP} />
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius="58%"
          outerRadius="90%"
          paddingAngle={2}
          stroke="var(--surface)"
        >
          {data.map((item) => (
            <Cell key={item.name} fill={item.color} />
          ))}
        </Pie>
      </PieChart>
    </Frame>
  );
}

export function ProjectChart({ projects }: { projects: readonly ProjectComparison[] }) {
  const data = projects.map((project) => ({
    name: project.title.length > 22 ? `${project.title.slice(0, 21)}…` : project.title,
    Progress: project.progress,
  }));
  return (
    <Frame
      label="Bar chart comparing the progress of each project"
      height={Math.max(160, data.length * 44 + 40)}
    >
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 8 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis
          type="number"
          domain={[0, 100]}
          tick={AXIS}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          tickFormatter={(value: number) => `${value}%`}
        />
        <YAxis
          type="category"
          dataKey="name"
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={120}
        />
        <Tooltip {...TOOLTIP} formatter={(value) => `${value}%`} />
        <Bar
          dataKey="Progress"
          fill="var(--accent)"
          radius={[0, 4, 4, 0]}
          background={{ fill: 'var(--raised)' }}
        />
      </BarChart>
    </Frame>
  );
}

export function HabitChart({
  habits,
}: {
  habits: readonly { name: string; percent: number | null }[];
}) {
  const data = habits.map((habit) => ({
    name: habit.name.length > 22 ? `${habit.name.slice(0, 21)}…` : habit.name,
    Consistency: habit.percent ?? 0,
  }));
  return (
    <Frame
      label="Bar chart of how closely each habit was kept"
      height={Math.max(160, data.length * 44 + 40)}
    >
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 8 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis
          type="number"
          domain={[0, 100]}
          tick={AXIS}
          tickLine={false}
          axisLine={{ stroke: GRID }}
          tickFormatter={(value: number) => `${value}%`}
        />
        <YAxis
          type="category"
          dataKey="name"
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={120}
        />
        <Tooltip {...TOOLTIP} formatter={(value) => `${value}%`} />
        <Bar
          dataKey="Consistency"
          fill="var(--success)"
          radius={[0, 4, 4, 0]}
          background={{ fill: 'var(--raised)' }}
        />
      </BarChart>
    </Frame>
  );
}
