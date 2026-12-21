import type { BackupStatus } from '../lib/backup';
import { formatLong } from '../lib/dates';

interface Props {
  status: BackupStatus;
  /** Name of the file just downloaded, until the user confirms or undoes it. */
  savedAs: string | null;
  snoozed: boolean;
  onBackup: () => void;
  onSnooze: () => void;
  onConfirm: () => void;
  onUndo: () => void;
}

/** Banner above the chart: a reminder when a backup is overdue, then a check that the file was saved. */
export function BackupNotice({ status, savedAs, snoozed, onBackup, onSnooze, onConfirm, onUndo }: Props) {
  if (savedAs) {
    return (
      <div className="backup-notice no-print" role="status">
        <p>
          Did <strong>{savedAs}</strong> save? On an iPad it goes to the Downloads folder in the Files app.
        </p>
        <div className="row">
          <button onClick={onConfirm}>Yes, it saved</button>
          <button onClick={onUndo}>No</button>
        </div>
      </div>
    );
  }
  if (!status.overdue || snoozed) return null;
  return (
    <div className="backup-notice no-print" role="status">
      <p>
        <strong>Time for a backup.</strong>{' '}
        {status.lastBackup
          ? `Your last one was on ${formatLong(status.lastBackup)}, and you've made changes since.`
          : "You don't have one yet."}{' '}
        Your entries are only in this browser, which can clear them if you don't open the app for a while.
      </p>
      <div className="row">
        <button onClick={onBackup}>Download backup</button>
        <button onClick={onSnooze}>Not today</button>
      </div>
    </div>
  );
}
