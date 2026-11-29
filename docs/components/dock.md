# Dock

Horizontal app dock with magnification, a gliding label and a launch bounce.

[Live preview and interactive docs](https://sarthakmishra.com/riff-ui/components/dock)

```tsx
<Dock>
  <DockItem label="Home" icon={<House />} current />
  <DockItem label="Mail" icon={<Mail />} />
  <DockItem label="Calendar" icon={<Calendar />} />
  <DockSeparator />
  <DockItem label="Settings" icon={<Settings />} />
</Dock>
```

## Installation

### CLI

```sh
npx shadcn@latest add @riff/dock
```

### Manual

#### 1. Copy the component

Save this as `components/ui/dock.tsx`:

```tsx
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
```

#### 2. Copy its styles

Save this beside it as `dock.css`:

```css
/* Host roles first, system colours after: the component reads your theme
   when it has these properties and stays legible when it does not. 48px
   slots hold 40px artwork with 2px between them. */
@layer components {
  .riff-dock {
    --riff-dock-slot: 3rem;
    --riff-dock-art: 2.5rem;
    --riff-dock-ease: cubic-bezier(0.23, 1, 0.32, 1);
    position: relative;
    display: inline-flex;
    max-width: 100%;
    border: 1px solid var(--color-border, GrayText);
    border-radius: 1.25rem;
    padding: 0.5rem 0.5rem 0.625rem;
    /* The surface at 85% opacity; dark schemes shade it 40% toward black
       so the dock stands off a dark page. */
    --riff-dock-surface: var(--color-popover, Canvas);
    background-color: color-mix(
      in srgb,
      light-dark(
          var(--riff-dock-surface),
          color-mix(in srgb, var(--riff-dock-surface) 60%, #000)
        )
        85%,
      transparent
    );
    box-shadow:
      0 1px 2px rgb(0 0 0 / 6%),
      0 8px 24px rgb(0 0 0 / 10%);
    color: var(--color-foreground, CanvasText);
    backdrop-filter: blur(12px);
  }
  .riff-dock-list {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* --riff-dock-scale (unitless, default 1) is written per item by the
     magnification: the slot widens by it and its target scales by it, so
     the 2px gaps hold and the dock grows. */
  .riff-dock-item {
    position: relative;
    display: grid;
    flex: none;
    justify-items: center;
    width: calc(var(--riff-dock-slot) * var(--riff-dock-scale, 1));
    height: var(--riff-dock-slot);
  }
  .riff-dock-separator {
    flex: none;
    width: 1px;
    height: var(--riff-dock-art);
    margin: auto 0.375rem;
    background-color: var(--color-border, GrayText);
  }
  /* Targets swell upward from the slot's base, filling its widened
     width; the bounce translates the artwork inside. */
  .riff-dock-target {
    display: grid;
    width: var(--riff-dock-slot);
    height: 100%;
    place-items: center;
    border: 0;
    border-radius: 0.75rem;
    padding: 0;
    background: none;
    color: inherit;
    cursor: pointer;
    scale: var(--riff-dock-scale, 1);
    transform-origin: bottom center;
    &:focus-visible {
      outline: 2px solid var(--color-ring, Highlight);
      outline-offset: -2px;
    }
    &:active:not(:focus-visible) > .riff-dock-icon {
      scale: 0.96;
    }
  }
  .riff-dock-icon {
    display: grid;
    width: var(--riff-dock-art);
    height: var(--riff-dock-art);
    place-items: center;
    transition: scale 150ms var(--riff-dock-ease);
    & > :is(img, svg) {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
  /* The current item's dot, below its slot. */
  .riff-dock-dot {
    position: absolute;
    bottom: -0.3125rem;
    left: calc(50% - 2px);
    width: 4px;
    height: 4px;
    border-radius: 999px;
    background-color: currentColor;
    pointer-events: none;
  }
  /* One arrowless pill above the dock, centred on its item; it fades in,
     then glides between items. */
  .riff-dock-label {
    position: absolute;
    z-index: 1;
    bottom: calc(100% + 0.5rem);
    left: 0;
    border: 1px solid var(--color-border, GrayText);
    border-radius: 999px;
    padding: 0.25rem 0.625rem;
    background-color: var(--color-popover, Canvas);
    color: var(--color-foreground, CanvasText);
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1rem;
    white-space: nowrap;
    pointer-events: none;
    transform: translateX(calc(var(--riff-dock-label-x) - 50%));
    transition:
      opacity 125ms var(--riff-dock-ease),
      scale 125ms var(--riff-dock-ease);
    @starting-style {
      opacity: 0;
      scale: 0.97;
    }
    /* A bouncing item's label returns once it lands. */
    &[data-hidden] {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .riff-dock-label[data-glide] {
      transition:
        opacity 125ms var(--riff-dock-ease),
        scale 125ms var(--riff-dock-ease),
        transform 200ms var(--riff-dock-ease);
    }
    /* Each hop rises half the artwork over 650ms on a gravity curve. */
    .riff-dock-item[data-bouncing] .riff-dock-icon {
      animation: riff-dock-bounce 650ms infinite;
    }
  }
  @keyframes riff-dock-bounce {
    0% {
      translate: 0;
      animation-timing-function: cubic-bezier(0.25, 0.46, 0.45, 0.94);
    }
    50% {
      translate: 0 calc(var(--riff-dock-art) * -0.5);
      animation-timing-function: cubic-bezier(0.55, 0.085, 0.68, 0.53);
    }
    100% {
      translate: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .riff-dock-icon,
    .riff-dock-label {
      transition: none;
    }
  }
  @media (forced-colors: active) {
    .riff-dock-dot {
      background-color: CanvasText;
      forced-color-adjust: none;
    }
  }
}
```

## Usage

```tsx
import { Dock, DockItem, DockSeparator } from '@/components/ui/dock';

<Dock label="Apps">
  <DockItem label="Mail" icon={<MailIcon />} href="/mail" current />
  <DockItem label="Notes" icon={<NotesIcon />} href="/notes" />
</Dock>;
```

Under a mouse, icons near the pointer swell, the dock widens to keep their spacing, and a single label glides between them. A pressed item bounces until it becomes `current`, as macOS does while an app launches. Items with `href` are links; others are buttons. Icons are decorative, so the `label` names each item.

## Props

| Prop               | Type              | Default  | Description                            |
| ------------------ | ----------------- | -------- | -------------------------------------- |
| `Dock.label`       | `string`          | `'Dock'` | Names the navigation.                  |
| `DockItem.label`   | `string`          |          | The item’s name and its hover label.   |
| `DockItem.icon`    | `ReactNode`       |          | Square artwork, up to 40px.            |
| `DockItem.href`    | `string`          |          | Makes the item a link.                 |
| `DockItem.current` | `boolean`         | `false`  | Shows the dot and sets `aria-current`. |
| `DockItem.onClick` | `(event) => void` |          | Runs on press.                         |
