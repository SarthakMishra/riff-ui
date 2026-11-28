'use client';
import {
  Children,
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import './timeline.css';

const ActiveEntry = createContext<string | undefined>(undefined);

/**
 * Dated entries on a rail. The entry in the upper reading zone lights its
 * node, date and the rail below it; on wide layouts each date and node stay
 * stuck beside its entry while the entry scrolls past.
 */
export function Timeline({
  label,
  scrollRoot,
  onActiveChange,
  children,
}: {
  /** Names the list for screen readers. */
  label: string;
  /** The element that scrolls the entries; the window when omitted. */
  scrollRoot?: RefObject<HTMLElement | null>;
  /** Called with the active entry's id, such as to sync a sidebar. */
  onActiveChange?: (id: string) => void;
  children: ReactNode;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState<string>();
  const count = Children.count(children);
  const notify = useRef(onActiveChange);
  useEffect(() => {
    notify.current = onActiveChange;
  });

  useEffect(() => {
    const root = scrollRoot?.current ?? null;
    const entries = [
      ...(list.current?.querySelectorAll<HTMLElement>(
        ':scope > .riff-timeline-entry',
      ) ?? []),
    ];
    const [first] = entries;
    if (!count || !first) return;
    const visible = new Set<Element>();
    let frame = 0;
    const choose = (id: string) => {
      setActive((current) => {
        if (current !== id) notify.current?.(id);
        return id;
      });
    };
    const pick = () => {
      frame = 0;
      const top = root ? root.getBoundingClientRect().top : 0;
      const height = root ? root.clientHeight : innerHeight;
      const scrolled = root ? root.scrollTop : scrollY;
      const total = root
        ? root.scrollHeight
        : document.documentElement.scrollHeight;
      // At the very bottom the last entry may never reach the reading zone.
      const last = entries.at(-1);
      if (last && scrolled + height >= total - 48) return choose(last.id);
      const inZone = entries.find((entry) => visible.has(entry));
      if (inZone) return choose(inZone.id);
      let current = first.id;
      for (const entry of entries)
        if (entry.getBoundingClientRect().top - top <= height * 0.35)
          current = entry.id;
      choose(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(pick);
    };
    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records)
          if (record.isIntersecting) visible.add(record.target);
          else visible.delete(record.target);
        schedule();
      },
      { root, rootMargin: '-12% 0px -58% 0px' },
    );
    for (const entry of entries) observer.observe(entry);
    const target = root ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    pick();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      target.removeEventListener('scroll', schedule);
    };
    // Rebinds when entries are added or removed.
  }, [scrollRoot, count]);

  return (
    <ActiveEntry value={active}>
      <ol ref={list} className="riff-timeline" aria-label={label}>
        {children}
      </ol>
    </ActiveEntry>
  );
}

/** One entry: its date and node on the rail, then its title and content. */
export function TimelineEntry({
  id,
  date,
  title,
  children,
}: {
  /** A unique id, also the entry's link target. */
  id: string;
  /** A month and year, or a year. */
  date: ReactNode;
  title: ReactNode;
  children?: ReactNode;
}) {
  const active = use(ActiveEntry) === id;
  return (
    <li
      id={id}
      className="riff-timeline-entry"
      data-active={active ? '' : undefined}
      aria-current={active ? 'step' : undefined}
    >
      <p className="riff-timeline-date">{date}</p>
      <div className="riff-timeline-rail" aria-hidden="true">
        <span className="riff-timeline-node" />
        <span className="riff-timeline-line" />
      </div>
      <div className="riff-timeline-content">
        <h3 className="riff-timeline-title">{title}</h3>
        {children && <div className="riff-timeline-body">{children}</div>}
      </div>
    </li>
  );
}
