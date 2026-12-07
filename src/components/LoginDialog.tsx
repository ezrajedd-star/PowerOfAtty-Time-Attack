import { useState } from 'react';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { btn, ErrorText, inputClass, Modal } from './ui';

/** One password field: no username. */
export default function LoginDialog({ onLogin, onClose }: { onLogin: (password: string) => Promise<void>; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      await onLogin(password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <Modal title="Operator login" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">Operator password</span>
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoFocus
              autoComplete="current-password"
              className={`${inputClass} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShow(s => !s)}
              className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-muted hover:text-white"
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </label>
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" className={`${btn('primary', 'lg')} w-full`} disabled={busy || !password}>
          <LogIn size={18} /> {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="text-center text-xs text-muted">This device stays signed in until you tap Sign out.</p>
      </form>
    </Modal>
  );
}
