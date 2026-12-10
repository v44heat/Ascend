import {
  DatabaseBackup,
  FileSearch,
  FolderOpen,
  HardDriveDownload,
  History,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  BackupCheck,
  BackupInfo,
  DatabaseInfo,
  IntegrityReport,
} from '../../../../shared/backup';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { errorMessage, unwrap } from '../../lib/api';
import { formatDateTime } from '../../lib/datetime';
import { useToasts } from '../../stores/toasts';

const TABLE_LABELS: Record<string, string> = {
  tasks: 'Tasks',
  subtasks: 'Subtasks',
  categories: 'Categories',
  goals: 'Goals',
  projects: 'Projects',
  milestones: 'Milestones',
  habits: 'Habits',
  habit_logs: 'Habit check-ins',
  reminders: 'Reminders',
};

/** Only the tables a person would recognise are listed; the rest are bookkeeping. */
const SHOWN = Object.keys(TABLE_LABELS);

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function Counts({ counts }: { counts: Record<string, number> }) {
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-[13px] sm:grid-cols-3">
      {SHOWN.filter((table) => table in counts).map((table) => (
        <div key={table} className="flex justify-between gap-3">
          <dt className="text-muted">{TABLE_LABELS[table]}</dt>
          <dd className="tabular-nums">{counts[table]}</dd>
        </div>
      ))}
    </dl>
  );
}

type Pending = { backup: BackupCheck };

export function BackupPage() {
  const push = useToasts((state) => state.push);
  const [backups, setBackups] = useState<BackupInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [chosen, setChosen] = useState<BackupCheck | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [deleting, setDeleting] = useState<BackupInfo | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [health, setHealth] = useState<IntegrityReport | null>(null);
  const [info, setInfo] = useState<DatabaseInfo | null>(null);

  const refresh = useCallback(async () => {
    try {
      setBackups(await unwrap(window.ascend.backup.list()));
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  // The first load is written inline so state is only set from the promise callbacks.
  useEffect(() => {
    let active = true;
    unwrap(window.ascend.backup.list())
      .then((list) => active && setBackups(list))
      .catch((error: unknown) => active && setLoadError(errorMessage(error)));
    unwrap(window.ascend.backup.info())
      .then((next) => active && setInfo(next))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  /** Runs one action at a time and reports a failure instead of leaving the page unchanged. */
  const run = async (name: string, action: () => Promise<void>) => {
    setBusy(name);
    try {
      await action();
    } catch (error) {
      push({ tone: 'error', title: 'That did not work', detail: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const createBackup = () =>
    run('create', async () => {
      const backup = await unwrap(window.ascend.backup.create());
      push({ tone: 'success', title: 'Backup created', detail: backup.name });
      await refresh();
    });

  const saveCopy = () =>
    run('copy', async () => {
      const saved = await unwrap(window.ascend.backup.saveCopy());
      if (saved) push({ tone: 'success', title: 'Copy saved', detail: saved.path });
    });

  const chooseFile = () =>
    run('choose', async () => {
      const check = await unwrap(window.ascend.backup.choose());
      if (check) setChosen(check);
    });

  const checkHealth = () =>
    run('health', async () => {
      setHealth(await unwrap(window.ascend.backup.checkIntegrity()));
    });

  const exportInfo = () =>
    run('export', async () => {
      const saved = await unwrap(window.ascend.backup.exportInfo());
      if (saved) push({ tone: 'success', title: 'Information saved', detail: saved.path });
    });

  const review = (path: string) =>
    run(`review-${path}`, async () => {
      setPending({ backup: await unwrap(window.ascend.backup.inspect(path)) });
    });

  const restore = async () => {
    if (!pending) return;
    const { backup } = pending;
    setPending(null);
    await run('restore', async () => {
      await unwrap(window.ascend.backup.restore(backup.path));
      setRestarting(true);
    });
  };

  const remove = async () => {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    await run('delete', async () => {
      await unwrap(window.ascend.backup.delete(target.path));
      push({ tone: 'success', title: 'Backup deleted', detail: target.name });
      await refresh();
    });
  };

  if (restarting) {
    return (
      <div role="status" className="mx-auto max-w-md py-20 text-center">
        <p className="font-display text-lg font-semibold">Restoring your backup</p>
        <p className="mt-2 text-muted">
          ASCEND is restarting to load it. Your previous data was saved as a backup first.
        </p>
      </div>
    );
  }

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <Card
        title="Back up your data"
        description="A backup is a single file with everything: tasks, goals, projects, habits, reminders and preferences."
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void createBackup()} disabled={busy !== null}>
            <DatabaseBackup size={15} aria-hidden />
            Create backup
          </Button>
          <Button onClick={() => void saveCopy()} disabled={busy !== null}>
            <HardDriveDownload size={15} aria-hidden />
            Save a copy elsewhere
          </Button>
          <Button onClick={() => void window.ascend.backup.openFolder()}>
            <FolderOpen size={15} aria-hidden />
            Open backup folder
          </Button>
        </div>
        <p className="mt-3 text-[13px] text-muted">
          Backups made here are kept in ASCEND’s backup folder. Copy them to a USB drive or cloud
          folder to protect against losing this computer.
        </p>
      </Card>

      <Card title="Your backups" description="Newest first. Restoring replaces your current data.">
        {loadError ? (
          <div role="alert" className="py-6 text-center">
            <p className="text-danger">{loadError}</p>
            <Button className="mt-3" onClick={() => void refresh()}>
              Try again
            </Button>
          </div>
        ) : backups === null ? (
          <p className="py-6 text-center text-muted">Loading backups…</p>
        ) : backups.length === 0 ? (
          <div className="py-6">
            <EmptyState icon={History} title="No backups yet">
              Create your first backup above. It takes a moment and does not interrupt your work.
            </EmptyState>
          </div>
        ) : (
          <ul aria-label="Backups" className="divide-y divide-line">
            {backups.map((backup) => (
              <li key={backup.path} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">
                    {formatDateTime(new Date(backup.createdAt))}
                    {backup.kind === 'before-restore' && (
                      <Badge tone="warning">Before a restore</Badge>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {backup.name} · {size(backup.sizeBytes)}
                  </p>
                </div>
                <Button onClick={() => void review(backup.path)} disabled={busy !== null}>
                  <RotateCcw size={14} aria-hidden />
                  Restore…
                </Button>
                <Button
                  variant="ghost"
                  aria-label={`Delete backup ${backup.name}`}
                  onClick={() => setDeleting(backup)}
                  disabled={busy !== null}
                >
                  <Trash2 size={14} aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Restore from a file"
        description="Pick a backup you saved earlier, for example from a USB drive. It is checked before anything changes."
      >
        <Button onClick={() => void chooseFile()} disabled={busy !== null}>
          <FileSearch size={15} aria-hidden />
          Choose a backup file…
        </Button>
        {chosen && (
          <div
            aria-label="Chosen file"
            role="group"
            className="mt-3 rounded-lg border border-line bg-raised p-3 text-[13px]"
          >
            <p className="font-medium">{chosen.name}</p>
            {chosen.valid ? (
              <>
                <p className="mt-1 text-success">
                  This is a healthy ASCEND backup
                  {chosen.needsUpgrade ? ' from an older version. It will be upgraded.' : '.'}
                </p>
                <Counts counts={chosen.counts} />
                <Button
                  className="mt-3"
                  variant="danger"
                  onClick={() => setPending({ backup: chosen })}
                >
                  Restore this backup…
                </Button>
              </>
            ) : (
              <ul role="alert" className="mt-1 list-disc pl-5 text-danger">
                {chosen.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <Card
        title="Database health"
        description="ASCEND also checks the database every time it starts."
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void checkHealth()} disabled={busy !== null}>
            <ShieldCheck size={15} aria-hidden />
            Check integrity now
          </Button>
          {health && (
            <p
              role="status"
              className={health.ok ? 'text-[13px] text-success' : 'text-[13px] text-danger'}
            >
              {health.ok
                ? `No problems found (${formatDateTime(new Date(health.checkedAt))}).`
                : 'Problems were found. Create a backup, then see the details below.'}
            </p>
          )}
        </div>
        {health && !health.ok && (
          <ul className="mt-2 list-disc pl-5 text-[13px] text-danger">
            {health.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        {info && (
          <div className="mt-4 border-t border-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-muted">
                {size(info.sizeBytes)} · database version {info.schemaVersion}
              </p>
              <Button onClick={() => void exportInfo()} disabled={busy !== null}>
                Export database information
              </Button>
            </div>
            <Counts counts={info.counts} />
          </div>
        )}
      </Card>

      {pending && (
        <ConfirmDialog
          title="Restore this backup?"
          message={`Your current data will be replaced with the backup from ${formatDateTime(
            new Date(pending.backup.createdAt),
          )}. A copy of your current data is saved first so you can come back to it. ASCEND will restart.`}
          confirmLabel="Restore and restart"
          destructive
          onCancel={() => setPending(null)}
          onConfirm={() => void restore()}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete this backup?"
          message={`${deleting.name} will be removed from the backup folder. Your current data is not affected.`}
          confirmLabel="Delete backup"
          destructive
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove()}
        />
      )}
    </div>
  );
}
