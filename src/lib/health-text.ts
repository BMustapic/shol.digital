import { clockTime, monthName, toDateKey } from './dates';
import type { SyncStatus } from './household';
import type { LaptopHealth } from './types';

/** Longer than the time between two syncs at home. */
const OUTDATED_MS = 60_000;

const WARNINGS: Record<string, { title: string; advice: string }> = {
  backup_failed: {
    title: 'The last backup failed',
    advice: 'On the laptop, run “systemctl status expense-tracker-backup” as root to see why.',
  },
  backup_old: {
    title: 'No recent backup',
    advice:
      'On the laptop, run “systemctl status expense-tracker-backup.timer” to check that the nightly backup is on.',
  },
  disk_low: {
    title: 'The laptop is running out of space',
    advice: "Delete files that you don't need from the laptop.",
  },
};

/** Skips warnings that only a newer app knows. */
export function warningTexts(health: LaptopHealth | null) {
  return (health?.warnings ?? []).flatMap((id) => (WARNINGS[id] ? [{ id, ...WARNINGS[id] }] : []));
}

export function backupText({ lastBackupAt, receivedAt }: LaptopHealth, status: SyncStatus): string {
  const backup =
    lastBackupAt === null
      ? 'No backup recorded yet.'
      : `Last good backup: ${dayAndTime(lastBackupAt)}.`;
  const outdated = status !== 'synced' && Date.now() - receivedAt > OUTDATED_MS;
  return outdated ? `${backup} As of ${dayAndTime(receivedAt)}.` : backup;
}

function dayAndTime(time: number): string {
  const date = new Date(time);
  return `${date.getDate()} ${monthName(toDateKey(date))}, ${clockTime(date)}`;
}
