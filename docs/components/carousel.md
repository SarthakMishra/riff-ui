# Carousel

Looping image carousel with arrows, dots, swipe and per-slide captions.

[Live preview and interactive docs](https://sarthakmishra.com/riff-ui/components/carousel)

```tsx
<Carousel
  label="Landscape photos"
  aspectRatio="3 / 2"
  slides={[
    { src: '/coast.webp', alt: 'A sea arch beside a beach', caption: 'A sea arch above the bay' },
    { src: '/dunes.webp', alt: 'Sand dunes at dusk', caption: 'Dunes at dusk' },
    { src: '/forest.webp', alt: 'Fog over pine trees', caption: 'Fog over the pines' },
  ]}
/>
```

## Installation

### CLI

```sh
npx shadcn@latest add @riff/carousel
```

### Manual

#### 1. Copy the component

Save this as `components/ui/carousel.tsx`:

```tsx
'use client';
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type TouchEvent,
} from 'react';
import './carousel.css';

export type CarouselSlide = { src: string; alt: string; caption?: string };

// A horizontal swipe shorter than this is a tap or a scroll.
const SWIPE_PX = 50;
// An image within 2% of the frame's ratio fills it: the crop is invisible,
// and containing it would leave a sliver of the window beside it.
const FILL_TOLERANCE = 0.02;

function fitImage(image: HTMLImageElement) {
  const slide = image.parentElement;
  if (!slide?.clientHeight || !image.naturalHeight) return;
  const ratio = image.naturalWidth / image.naturalHeight;
  const frame = slide.clientWidth / slide.clientHeight;
  image.toggleAttribute(
    'data-fill',
    Math.abs(ratio / frame - 1) <= FILL_TOLERANCE,
  );
}

function observeTrack(element: HTMLDivElement | null) {
  if (!element) return;
  // The first resize also measures images that finished loading before hydration.
  const observer = new ResizeObserver(() => {
    for (const image of element.querySelectorAll('img')) fitImage(image);
  });
  observer.observe(element);
  return () => observer.disconnect();
}

function Chevron({ direction }: { direction: 'previous' | 'next' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={direction === 'previous' ? 'm15 19-7-7 7-7' : 'm9 5 7 7-7 7'} />
    </svg>
  );
}

/**
 * Images in one frame that loops in either direction: arrows on hover or
 * focus, dots to jump, swipe on touch and the arrow keys when focused. Each
 * slide's caption shows beside the dots.
 */
export function Carousel({
  slides,
  label = 'Image gallery',
  aspectRatio = '16 / 10',
}: {
  slides: readonly CarouselSlide[];
  label?: string;
  /** The frame's ratio; slides are contained inside it. */
  aspectRatio?: string;
}) {
  const captionId = useId();
  // `position` counts every step taken, so the track can keep sliding the
  // same way past either end; slides are recycled by whole laps.
  const [{ position, instant, direction }, setSlide] = useState({
    position: 0,
    instant: true,
    direction: -1,
  });
  const count = slides.length;
  const index = count ? ((position % count) + count) % count : 0;
  const lap = direction > 0 ? Math.floor : Math.ceil;
  const touch = useRef<number | null>(null);

  const shift = (step: -1 | 1, keyboard = false) =>
    setSlide((current) => ({
      position: current.position + step,
      instant: keyboard || count < 2,
      direction: step,
    }));
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    shift(event.key === 'ArrowLeft' ? -1 : 1, true);
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const end = event.changedTouches[0]?.clientX;
    if (
      touch.current !== null &&
      end !== undefined &&
      Math.abs(touch.current - end) > SWIPE_PX
    )
      shift(touch.current > end ? 1 : -1);
    touch.current = null;
  };

  if (!count) return null;
  const caption = slides[index]?.caption;
  return (
    <section
      className="riff-carousel"
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div
        className="riff-carousel-window"
        aria-describedby={caption ? captionId : undefined}
        // The arrow keys step slides while an arrow button has focus.
        onKeyDownCapture={onKeyDown}
        onTouchStart={(event) => {
          touch.current = event.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => {
          touch.current = null;
        }}
      >
        <div
          ref={observeTrack}
          className="riff-carousel-track"
          data-instant={instant ? '' : undefined}
          style={{ transform: `translateX(${-position * 100}%)` }}
        >
          {slides.map((slide, slideIndex) => {
            const laps = lap((position - slideIndex) / count);
            return (
              <div
                // oxlint-disable-next-line react/no-array-index-key -- Slides are positional and may repeat an image.
                key={`${slide.src}:${slideIndex}`}
                className="riff-carousel-slide"
                role="group"
                aria-roledescription="slide"
                aria-label={`${slideIndex + 1} of ${count}`}
                aria-hidden={slideIndex !== index}
                inert={slideIndex !== index}
                style={{
                  aspectRatio,
                  // Keep the outgoing slide on the side the track came from.
                  translate: laps ? `${laps * count * 100}%` : undefined,
                }}
              >
                <img
                  className="riff-carousel-image"
                  onLoad={(event) => fitImage(event.currentTarget)}
                  src={slide.src}
                  alt={slide.alt}
                  draggable={false}
                  loading={slideIndex === 0 ? 'eager' : 'lazy'}
                />
              </div>
            );
          })}
        </div>
        {count > 1 && (
          <>
            <button
              type="button"
              className="riff-carousel-arrow"
              data-side="previous"
              aria-label="Previous slide"
              onClick={() => shift(-1)}
            >
              <Chevron direction="previous" />
            </button>
            <button
              type="button"
              className="riff-carousel-arrow"
              data-side="next"
              aria-label="Next slide"
              onClick={() => shift(1)}
            >
              <Chevron direction="next" />
            </button>
          </>
        )}
      </div>
      <div className="riff-carousel-footer">
        {caption && (
          <p id={captionId} className="riff-carousel-caption">
            {caption}
          </p>
        )}
        {count > 1 && (
          <div className="riff-carousel-dots">
            {slides.map((slide, slideIndex) => (
              <button
                // oxlint-disable-next-line react/no-array-index-key -- Dots are positional.
                key={`${slide.src}:${slideIndex}`}
                type="button"
                className="riff-carousel-dot"
                aria-label={`Go to slide ${slideIndex + 1}`}
                aria-current={slideIndex === index ? 'true' : undefined}
                onClick={(event) =>
                  setSlide({
                    position: position + slideIndex - index,
                    instant: event.detail === 0,
                    direction: slideIndex >= index ? 1 : -1,
                  })
                }
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
```

#### 2. Copy its styles

Save this beside it as `carousel.css`:

```css
/* Host roles first, system colours after: the component reads your theme
   when it has these properties and stays legible when it does not. A flat
   window with a hairline, square arrows on the page surface, quiet dots
   and a caption below. */
@layer components {
  .riff-carousel {
    --riff-carousel-ease: cubic-bezier(0.4, 0, 0.2, 1);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: 100%;
  }
  /* The hairline is an outline, outside the clip, so corners stay whole. */
  .riff-carousel-window {
    position: relative;
    overflow: hidden;
    border-radius: 0.5rem;
    outline: 1px solid var(--color-border, GrayText);
    background-color: var(--color-muted, Canvas);
    &:focus-visible {
      outline: 2px solid var(--color-ring, Highlight);
      outline-offset: 2px;
    }
  }
  .riff-carousel-track {
    display: flex;
  }
  @media (prefers-reduced-motion: no-preference) {
    .riff-carousel-track:not([data-instant]) {
      transition: transform 500ms var(--riff-carousel-ease);
    }
  }
  .riff-carousel-slide {
    position: relative;
    width: 100%;
    flex-shrink: 0;
    overflow: hidden;
  }
  .riff-carousel-image {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    user-select: none;
    &[data-fill] {
      object-fit: cover;
    }
  }
  /* 32px rounded squares on the page surface, shown on hover or focus. */
  .riff-carousel-arrow {
    position: absolute;
    z-index: 1;
    top: 50%;
    display: grid;
    width: 2rem;
    height: 2rem;
    place-items: center;
    border: 1px solid var(--color-border, GrayText);
    border-radius: 0.375rem;
    padding: 0;
    background-color: var(--color-background, Canvas);
    box-shadow:
      0 1px 3px rgb(0 0 0 / 10%),
      0 1px 2px -1px rgb(0 0 0 / 10%);
    color: var(--color-foreground, CanvasText);
    cursor: pointer;
    opacity: 0;
    translate: 0 -50%;
    transition:
      opacity 150ms var(--riff-carousel-ease),
      background-color 150ms var(--riff-carousel-ease);
    &[data-side='previous'] {
      left: 0.75rem;
    }
    &[data-side='next'] {
      right: 0.75rem;
    }
    &:focus-visible {
      opacity: 1;
      outline: 2px solid var(--color-ring, Highlight);
      outline-offset: 2px;
    }
    & > svg {
      width: 1.25rem;
      height: 1.25rem;
    }
  }
  .riff-carousel-footer {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
  }
  .riff-carousel-caption {
    margin: 0;
    padding: 0.375rem 0 0 0.125rem;
    color: var(--color-muted-foreground, GrayText);
    font-size: 0.875rem;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  /* The 24px targets centre on the caption's first line. */
  .riff-carousel-dots {
    display: flex;
    max-inline-size: 50%;
    flex: none;
    flex-wrap: wrap;
    justify-content: flex-end;
    margin-block-start: 0.25rem;
    margin-inline-start: auto;
  }
  /* 24px targets around 4px dots; the current dot stretches to 12px. */
  .riff-carousel-dot {
    display: grid;
    width: 0.75rem;
    height: 1.5rem;
    place-items: center;
    border: 0;
    padding: 0;
    background: none;
    cursor: pointer;
    &::before {
      content: '';
      width: 4px;
      height: 4px;
      border-radius: 999px;
      background-color: var(--color-muted-foreground, GrayText);
      transition:
        width 200ms var(--riff-carousel-ease),
        background-color 200ms var(--riff-carousel-ease);
    }
    &[aria-current='true'] {
      width: 1.25rem;
      &::before {
        width: 0.75rem;
        background-color: var(--color-foreground, CanvasText);
      }
    }
    &:focus-visible {
      border-radius: 0.25rem;
      outline: 2px solid var(--color-ring, Highlight);
    }
  }
  @media (hover: hover) {
    .riff-carousel-window:hover .riff-carousel-arrow {
      opacity: 1;
    }
    .riff-carousel-arrow:hover {
      background-color: var(--color-muted, ButtonFace);
    }
    .riff-carousel-dot:not([aria-current='true']):hover::before {
      background-color: var(--color-foreground, CanvasText);
    }
  }
  /* Touch screens have no hover, so arrows stay visible. */
  @media (hover: none) {
    .riff-carousel-arrow {
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .riff-carousel-arrow,
    .riff-carousel-dot::before {
      transition: none;
    }
  }
}
```

## Usage

```tsx
import { Carousel } from '@/components/ui/carousel';

<Carousel
  slides={[
    { src: '/one.webp', alt: 'The dashboard' },
    { src: '/two.webp', alt: 'The settings page' },
  ]}
/>;
```

It loops in both directions without rewinding. Arrows show on hover and focus, the dots jump to a slide, touch swipes, and the arrow keys step while an arrow button has focus. Slides are contained in the frame, so mixed sizes stay whole.

## Props

| Prop          | Type              | Default           | Description                               |
| ------------- | ----------------- | ----------------- | ----------------------------------------- |
| `slides`      | `CarouselSlide[]` |                   | Each `src`, `alt` and optional `caption`. |
| `label`       | `string`          | `'Image gallery'` | Names the carousel.                       |
| `aspectRatio` | `string`          | `'16 / 10'`       | The frame’s ratio.                        |
