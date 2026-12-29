import { clockTime, toDateKey } from './dates';
import type { SyncStatus } from './household';
import type { Language } from './languages';
import type { LaptopHealth } from './types';

/** Longer than the time between two syncs at home. */
const OUTDATED_MS = 60_000;

/** Skips warnings that only a newer app knows. */
export function warningTexts(health: LaptopHealth | null, language: Language) {
  const texts: Record<string, { title: string; advice: string } | undefined> =
    language.health.warnings;
  return (health?.warnings ?? []).flatMap((id) => {
    const text = texts[id];
    return text ? [{ id, ...text }] : [];
  });
}

export function backupText(
  { lastBackupAt, receivedAt }: LaptopHealth,
  status: SyncStatus,
  language: Language
): string {
  const text = language.health;
  const dayAndTime = (time: number) => {
    const date = new Date(time);
    return text.dayAndTime(toDateKey(date), clockTime(date, language));
  };
  const backup = lastBackupAt === null ? text.noBackup : text.lastBackup(dayAndTime(lastBackupAt));
  const outdated = status !== 'synced' && Date.now() - receivedAt > OUTDATED_MS;
  return outdated ? `${backup} ${text.asOf(dayAndTime(receivedAt))}` : backup;
}
