import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { SITE_URL } from '../firebase';
import QrCode from './QrCode';
import { btn, Modal } from './ui';

export default function ShareModal({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SITE_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the link is shown below to copy by hand */
    }
  };
  const share = () =>
    navigator.share({ title: 'Power of Atty Timing', text: 'Live Time Attack results', url: SITE_URL }).catch(() => {});

  return (
    <Modal title="Share live results" onClose={onClose}>
      <div className="flex flex-col items-center gap-4">
        <p className="text-center text-sm font-semibold text-white">Scan with a phone camera to open live times</p>
        <QrCode url={SITE_URL} className="w-full max-w-[280px] rounded p-2" />
        <p className="select-all break-all text-center text-base font-bold text-red-bright">{SITE_URL.replace(/^https:\/\//, '')}</p>
        <div className={`grid w-full gap-2 ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <button onClick={copy} className={btn('ghost')}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy link'}
          </button>
          {canShare && (
            <button onClick={share} className={btn('primary')}>
              <Share2 size={16} /> Share
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
