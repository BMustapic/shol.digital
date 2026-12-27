import type { Snapshot } from './household';

export function syncText({ status, pending, lastSyncedAt, error }: Snapshot['sync']): string {
  const changes = pending === 1 ? '1 change' : `${pending} changes`;
  switch (status) {
    case 'syncing':
    case 'starting':
      return 'Syncing…';
    case 'synced': {
      const time = new Date(lastSyncedAt ?? 0);
      // Not the device's language, which can be one with AM and PM.
      const clock = time.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      return `Synced at ${clock}.`;
    }
    case 'away':
      return pending > 0
        ? `${changes} will sync when you're on your home Wi-Fi.`
        : `Not connected to your home Wi-Fi. Nothing is waiting to sync.`;
    case 'error':
      return `Sync failed: ${error}.${pending > 0 ? ` ${changes} saved on this phone.` : ''}`;
  }
}
