import { useEffect, useState } from 'react';
import { AlertTriangle, Download, Trash2 } from 'lucide-react';
import type { Entry, RaceEvent } from '../types';
import { btn, downloadFile, ErrorText, errorMessage, Modal } from './ui';

// Seconds the final button stays locked, so a double tap can't confirm by accident.
const ARM_SECONDS = 3;

export function downloadBackup(event: RaceEvent, entries: Entry[]) {
  const backup = { exportedAt: new Date().toISOString(), event, entries };
  const slug = `${event.date}_${event.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  downloadFile(`power_of_atty_backup_${slug}.json`, JSON.stringify(backup, null, 2), 'application/json');
}

export default function ResetEventDialog({
  event, entries, onConfirm, onClose,
}: {
  event: RaceEvent;
  entries: Entry[];
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [countdown, setCountdown] = useState(ARM_SECONDS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (step !== 2 || countdown <= 0) return;
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [step, countdown]);

  const laps = entries.reduce((n, e) => n + Object.keys(e.laps).length, 0);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Modal title={step === 1 ? 'Reset event data?' : 'Are you sure?'} onClose={busy ? () => {} : onClose} tone="danger">
      <div className="space-y-4">
        <div className="flex gap-3">
          <AlertTriangle className="shrink-0 text-red-bright" size={28} />
          {step === 1 ? (
            <div className="space-y-2 text-sm">
              <p>
                This deletes all <b>{entries.length}</b> entries and <b>{laps}</b> laps of <b>{event.name}</b>.
              </p>
              <p className="font-bold uppercase text-red-bright">You cannot get the data back after a reset.</p>
              <p className="text-muted">The sessions start over: the event goes back to Session 1 not yet started, like a new event. Kept: the event itself (name, date, venue) and every other event.</p>
            </div>
          ) : (
            <p className="text-sm">All entries and laps of {event.name} will be permanently deleted.</p>
          )}
        </div>
        {step === 1 && (
          <button className={`${btn('ghost')} w-full`} onClick={() => downloadBackup(event, entries)}>
            <Download size={16} /> Download a JSON backup first
          </button>
        )}
        {error && <ErrorText>{error}</ErrorText>}
        {step === 1 ? (
          <div className="grid grid-cols-2 gap-2">
            <button className={btn('ghost')} onClick={onClose}>Cancel</button>
            <button className={btn('danger')} onClick={() => { setStep(2); setCountdown(ARM_SECONDS); }}>Continue</button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button className={btn('danger')} disabled={busy || countdown > 0} onClick={confirm}>
              <Trash2 size={16} /> {busy ? 'Deleting…' : countdown > 0 ? `Yes, reset (${countdown})` : 'Yes, reset'}
            </button>
            <button className={btn('ghost')} disabled={busy} onClick={onClose}>No, keep data</button>
          </div>
        )}
      </div>
    </Modal>
  );
}
