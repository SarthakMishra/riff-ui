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
