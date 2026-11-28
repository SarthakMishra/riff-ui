'use client';
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import './before-after.css';

export type ComparisonImage = { src: string; alt: string };

const clamp = (value: number) =>
  Number.isNaN(value) ? 50 : Math.min(100, Math.max(0, value));

/**
 * Two images stacked in one frame, split by a divider. Drag anywhere on the
 * frame, or focus the handle and use the arrow keys, Page Up/Down, Home and
 * End.
 */
export function BeforeAfter({
  before,
  after,
  beforeLabel = 'Before',
  afterLabel = 'After',
  defaultPosition = 50,
  aspectRatio = '3 / 2',
  caption,
}: {
  before: ComparisonImage;
  after: ComparisonImage;
  beforeLabel?: string;
  afterLabel?: string;
  /** Where the divider starts, as a percentage from the left. */
  defaultPosition?: number;
  /** The frame's ratio; images cover it. */
  aspectRatio?: string;
  caption?: ReactNode;
}) {
  const captionId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(() => clamp(defaultPosition));
  const rounded = Math.round(position);

  const moveTo = (clientX: number) => {
    const rect = stage.current?.getBoundingClientRect();
    if (rect && rect.width > 0)
      setPosition(clamp(((clientX - rect.left) / rect.width) * 100));
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Keeps the browser from moving focus off the handle focused below.
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    moveTo(event.clientX);
    handle.current?.focus({ preventScroll: true });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      moveTo(event.clientX);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 1 : 5;
    const moves: Record<string, (value: number) => number> = {
      ArrowLeft: (value) => value - step,
      ArrowDown: (value) => value - step,
      ArrowRight: (value) => value + step,
      ArrowUp: (value) => value + step,
      PageDown: (value) => value - 10,
      PageUp: (value) => value + 10,
      Home: () => 0,
      End: () => 100,
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setPosition((value) => clamp(move(value)));
  };

  return (
    <figure className="riff-compare">
      <div
        ref={stage}
        role="group"
        aria-label={`${beforeLabel} and ${afterLabel} comparison`}
        aria-describedby={caption ? captionId : undefined}
        className="riff-compare-stage"
        style={{ aspectRatio }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
      >
        <img
          className="riff-compare-image"
          src={after.src}
          alt={after.alt}
          draggable={false}
        />
        <img
          className="riff-compare-image"
          data-side="before"
          src={before.src}
          alt={before.alt}
          draggable={false}
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        />
        <span
          aria-hidden="true"
          className="riff-compare-label"
          data-side="before"
          data-faded={position < 15 ? '' : undefined}
        >
          {beforeLabel}
        </span>
        <span
          aria-hidden="true"
          className="riff-compare-label"
          data-side="after"
          data-faded={position > 85 ? '' : undefined}
        >
          {afterLabel}
        </span>
        <div className="riff-compare-divider" style={{ left: `${position}%` }}>
          <div
            ref={handle}
            role="slider"
            tabIndex={0}
            aria-label={`Compare ${beforeLabel} and ${afterLabel}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rounded}
            aria-valuetext={`${rounded}% ${beforeLabel}, ${100 - rounded}% ${afterLabel}`}
            className="riff-compare-handle"
            onKeyDown={onKeyDown}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />
            </svg>
          </div>
        </div>
      </div>
      {caption && (
        <figcaption id={captionId} className="riff-compare-caption">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
