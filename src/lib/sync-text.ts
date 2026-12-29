import { clockTime } from './dates';
import type { Snapshot } from './household';
import { errorText, type Language } from './languages';

export function syncText(
  { status, pending, lastSyncedAt, error }: Snapshot['sync'],
  language: Language
): string {
  const text = language.sync;
  switch (status) {
    case 'syncing':
    case 'starting':
      return text.syncing;
    case 'synced':
      return text.synced(clockTime(new Date(lastSyncedAt ?? 0), language));
    case 'away':
      return pending > 0 ? text.awayWithChanges(pending) : text.away;
    case 'error': {
      const failed = text.failed(errorText(error ?? '', language));
      return pending > 0 ? `${failed} ${text.saved(pending)}` : failed;
    }
  }
}
