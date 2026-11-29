'use client';
import {
  createContext,
  use,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type AnimationEvent,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import './dock.css';

// The pointer widens slots within 2.5 slots of it, at most to 1.25×.
const REACH_IN_SLOTS = 2.5;
const MAGNIFICATION = 0.25;
// Magnification eases in as the pointer enters and out as it leaves.
const EASE_MS = 150;
// Moving between neighbours keeps the label open and gliding.
const LABEL_CLOSE_MS = 120;
// A launch bounce stops after a few hops even if the item never opens.
const MAX_HOPS = 3;

type Label = { id: string; text: string; gliding: boolean };

type DockContext = {
  label: Label | null;
  bouncing: ReadonlySet<string>;
  target: (
    id: string,
    text: string,
  ) => {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: () => void;
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    onBlur: () => void;
  };
  launch: (id: string, event: MouseEvent) => void;
  land: (id: string, current: boolean) => (event: AnimationEvent) => void;
};

const Context = createContext<DockContext | null>(null);

function useDockContext() {
  const context = use(Context);
  if (!context) throw new Error('DockItem must be rendered inside a Dock');
  return context;
}

/**
 * Centres the label on its item's live slot, which moves while the dock
 * magnifies. The label reads the position from the bar.
 */
function placeLabel(bar: HTMLElement | null) {
  const slot = bar
    ?.querySelector('.riff-dock-item[data-labelled]')
    ?.getBoundingClientRect();
  if (!bar || !slot) return;
  const x = slot.left - bar.getBoundingClientRect().left + slot.width / 2;
  bar.style.setProperty('--riff-dock-label-x', `${x}px`);
}

/** The label: shown at once for a hovered or keyboard-focused item. */
function useDockLabel(bar: RefObject<HTMLElement | null>) {
  const [label, setLabel] = useState<Label | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hovered = useRef<string | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!label) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLabel(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [label]);
  // Children mark the labelled slot during the commit; place before paint.
  const labelled = label?.id;
  useLayoutEffect(() => {
    if (labelled) placeLabel(bar.current);
  }, [bar, labelled]);
  const show = (id: string, text: string) => {
    clearTimeout(timer.current);
    setLabel((current) => ({ id, text, gliding: current !== null }));
  };
  const hide = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLabel(null), LABEL_CLOSE_MS);
  };
  // Touch never labels; tapping opens the item.
  const target = (id: string, text: string) => ({
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'touch') return;
      hovered.current = id;
      show(id, text);
    },
    onPointerLeave: () => {
      hovered.current = null;
      hide();
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.matches(':focus-visible')) show(id, text);
    },
    onBlur: () => {
      if (hovered.current !== id) hide();
    },
  });
  return { label, target };
}

/**
 * Widens each slot by the pointer's distance from where it rests, and
 * scales its target to match, so gaps hold and the dock grows. Distances
 * use the resting slots, measured once per hover, so the widening dock
 * never shifts what the pointer is measured against.
 */
function useMagnification(
  bar: RefObject<HTMLElement | null>,
  list: RefObject<HTMLUListElement | null>,
) {
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const eligible = matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
    );
    let frame = 0;
    let pointer = 0;
    let resting: { item: HTMLElement; center: number; width: number }[] | null =
      null;
    // 0 at rest, 1 fully magnified, eased between.
    let strength = 0;
    let tween = { from: 0, to: 0, start: 0 };
    const items = () => [
      ...element.querySelectorAll<HTMLElement>('.riff-dock-item'),
    ];
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      strength = 0;
      tween = { from: 0, to: 0, start: 0 };
      resting = null;
      for (const item of items())
        item.style.removeProperty('--riff-dock-scale');
      placeLabel(bar.current);
    };
    const magnify = (now: number) => {
      frame = 0;
      // Read every resting slot before writing any scale.
      resting ??= items().map((item) => {
        const slot = item.getBoundingClientRect();
        return { item, center: slot.left + slot.width / 2, width: slot.width };
      });
      const progress = Math.min(Math.max((now - tween.start) / EASE_MS, 0), 1);
      strength =
        tween.from + (tween.to - tween.from) * (1 - (1 - progress) ** 3);
      for (const { item, center, width } of resting) {
        const distance = Math.min(
          Math.abs(pointer - center) / (width * REACH_IN_SLOTS),
          1,
        );
        const scale =
          1 +
          MAGNIFICATION * strength * ((Math.cos(distance * Math.PI) + 1) / 2);
        if (scale === 1) item.style.removeProperty('--riff-dock-scale');
        else item.style.setProperty('--riff-dock-scale', String(scale));
      }
      placeLabel(bar.current);
      if (progress < 1) frame = requestAnimationFrame(magnify);
      else if (strength === 0) reset();
    };
    const ease = (to: number) => {
      if (tween.to !== to)
        tween = { from: strength, to, start: performance.now() };
      if (!frame) frame = requestAnimationFrame(magnify);
    };
    const move = (event: globalThis.PointerEvent) => {
      if (!eligible.matches || event.pointerType !== 'mouse') return reset();
      pointer = event.clientX;
      ease(1);
    };
    const leave = () => {
      if (resting) ease(0);
    };
    // Scrolling or resizing moves the resting slots; measure them again.
    const remeasure = () => {
      if (resting) reset();
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', leave);
    element.addEventListener('keydown', reset);
    eligible.addEventListener('change', reset);
    window.addEventListener('blur', reset);
    window.addEventListener('resize', remeasure);
    window.addEventListener('scroll', remeasure, {
      capture: true,
      passive: true,
    });
    return () => {
      reset();
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', leave);
      element.removeEventListener('keydown', reset);
      eligible.removeEventListener('change', reset);
      window.removeEventListener('blur', reset);
      window.removeEventListener('resize', remeasure);
      window.removeEventListener('scroll', remeasure, { capture: true });
    };
  }, [bar, list]);
}

/**
 * The macOS launch bounce: a pressed item hops until it becomes current,
 * then stops on its next landing. A modified click (opening elsewhere)
 * hops once. Reduced motion never hops.
 */
function useBounce() {
  const [bouncing, setBouncing] = useState<ReadonlySet<string>>(new Set());
  const launches = useRef(new Map<string, { hops: number; ready: boolean }>());
  const stop = (id: string) => {
    launches.current.delete(id);
    setBouncing((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  };
  const launch = (id: string, event: MouseEvent) => {
    if (
      launches.current.has(id) ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const ready = event.metaKey || event.ctrlKey || event.shiftKey;
    // A newer launch supersedes running ones.
    for (const running of launches.current.values()) running.ready = true;
    launches.current.set(id, { hops: 0, ready });
    setBouncing((current) => new Set(current).add(id));
  };
  const land = (id: string, current: boolean) => (event: AnimationEvent) => {
    const launched = launches.current.get(id);
    if (event.animationName !== 'riff-dock-bounce' || !launched) return;
    launched.hops += 1;
    if (launched.ready || current || launched.hops >= MAX_HOPS) stop(id);
  };
  return { bouncing, launch, land };
}

/**
 * A horizontal dock of app icons. The pointer magnifies nearby icons, one
 * label glides between them, the current item shows a dot, and a pressed
 * item bounces until it opens.
 */
export function Dock({
  label = 'Dock',
  children,
}: {
  /** Names the dock's navigation landmark. */
  label?: string;
  children: ReactNode;
}) {
  const bar = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const tooltip = useId();
  const { label: shown, target } = useDockLabel(bar);
  const { bouncing, launch, land } = useBounce();
  useMagnification(bar, list);
  return (
    <Context value={{ label: shown, bouncing, target, launch, land }}>
      <nav ref={bar} className="riff-dock" aria-label={label}>
        <ul ref={list} className="riff-dock-list">
          {children}
        </ul>
        {shown && (
          <span
            id={tooltip}
            role="tooltip"
            className="riff-dock-label"
            data-glide={shown.gliding ? '' : undefined}
            data-hidden={bouncing.has(shown.id) ? '' : undefined}
          >
            {shown.text}
          </span>
        )}
      </nav>
    </Context>
  );
}

/**
 * One item: a link when it has `href`, otherwise a button. `icon` is its
 * artwork, decorative and up to 40px square.
 */
export function DockItem({
  label,
  icon,
  href,
  current = false,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  href?: string;
  /** The page or app being shown; it gets a dot and `aria-current`. */
  current?: boolean;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}) {
  const id = useId();
  const dock = useDockContext();
  const handlers = dock.target(id, label);
  const press = (event: MouseEvent<HTMLElement>) => {
    dock.launch(id, event);
    onClick?.(event);
  };
  const content = (
    <span className="riff-dock-icon" aria-hidden="true">
      {icon}
    </span>
  );
  return (
    <li
      className="riff-dock-item"
      data-bouncing={dock.bouncing.has(id) ? '' : undefined}
      data-labelled={dock.label?.id === id ? '' : undefined}
      onAnimationIteration={dock.land(id, current)}
    >
      {href ? (
        <a
          {...handlers}
          href={href}
          className="riff-dock-target"
          aria-label={label}
          aria-current={current ? 'page' : undefined}
          onClick={press}
        >
          {content}
        </a>
      ) : (
        <button
          {...handlers}
          type="button"
          className="riff-dock-target"
          aria-label={label}
          aria-current={current ? 'true' : undefined}
          onClick={press}
        >
          {content}
        </button>
      )}
      {current && <span className="riff-dock-dot" aria-hidden="true" />}
    </li>
  );
}

/** A thin divider between groups of items. */
export function DockSeparator() {
  return <li className="riff-dock-separator" aria-hidden="true" />;
}
