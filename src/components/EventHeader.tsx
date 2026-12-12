import { Flag } from 'lucide-react';
import type { Entry, RaceEvent } from '../types';
import { ClassBadge } from './ui';

export function formatEventDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function StatusBadge({ event, large = false }: { event: RaceEvent; large?: boolean }) {
  const size = large ? 'px-4 py-2 text-[2.2vh]' : 'px-2.5 py-1 text-xs';
  if (event.status === 'final') {
    return (
      <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-chrome/60 bg-white font-bold uppercase tracking-widest text-black ${size}`}>
        <Flag size={large ? 22 : 13} /> Final results
      </span>
    );
  }
  return (
    <span className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-red font-bold uppercase tracking-widest text-white ${size}`}>
      <span className={`pulse-dot rounded-full bg-white ${large ? 'h-3 w-3' : 'h-2 w-2'}`} />
      {event.sessionCount > 0 ? `Live · Session ${event.sessionCount}` : 'Live · Starting soon'}
    </span>
  );
}

export function LogoBar({ className = '' }: { className?: string }) {
  return (
    <img
      src="/logo-lockup.webp"
      alt="Power of Atty by Ubec Mags"
      className={`h-auto object-contain [mask-image:radial-gradient(ellipse_at_center,black_70%,transparent_100%)] ${className}`}
    />
  );
}

export function EventInfo({ event }: { event: RaceEvent }) {
  return (
    <div className="min-w-0">
      <h1 className="truncate text-lg font-bold uppercase leading-tight tracking-wide text-white sm:text-2xl">{event.name}</h1>
      <p className="truncate text-xs font-semibold uppercase tracking-wider text-muted sm:text-sm">
        {[formatEventDate(event.date), event.venue].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}

export function OnTrackBanner({ event, entries, large = false }: { event: RaceEvent; entries: Entry[]; large?: boolean }) {
  if (!event.onTrack || event.status === 'final') return null;
  const entry = entries.find(e => e.id === event.onTrack!.entryId);
  if (!entry || entry.isHidden) return null;
  return (
    <div
      className={`red-glow flex items-center gap-3 overflow-hidden rounded-lg border border-red bg-gradient-to-r from-red-deep via-red/80 to-red-deep font-bold uppercase text-white ${
        large ? 'px-6 py-3 text-[3.2vh]' : 'px-3 py-2 text-sm'
      }`}
      role="status"
    >
      <span className="flex shrink-0 items-center gap-2 tracking-widest">
        <span className={`pulse-dot rounded-full bg-white ${large ? 'h-4 w-4' : 'h-2.5 w-2.5'}`} /> On track
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="tnum">#{entry.carNumber}</span>
        <span className={`normal-case ${entry.attyCar ? 'text-gold' : ''}`}>{entry.driverName}</span>
        {entry.car && <span className={`font-semibold normal-case ${entry.attyCar ? 'text-gold' : 'text-white/80'}`}>{entry.car}</span>}
        <ClassBadge cls={entry.class} size={large ? 'lg' : 'sm'} />
        <span className="text-white/80">Session {event.onTrack.session}</span>
      </span>
    </div>
  );
}
