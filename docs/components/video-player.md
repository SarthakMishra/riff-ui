# Video player

Video with custom controls, a seek preview, captions, speeds and shortcuts.

[Live preview and interactive docs](https://sarthakmishra.com/riff-ui/components/video-player)

```tsx
<VideoPlayer
  src="/videos/my-next-filing/walkthrough/native.m3u8"
  title="My Next Filing walkthrough"
  poster="/videos/my-next-filing/walkthrough/poster.webp"
  captions="/videos/my-next-filing/walkthrough/captions.vtt"
  preview={sprite}
  attach={attachHls}
/>
```

Turn on captions to follow the walkthrough. Hover or drag along the seek bar to preview frames; release to jump to that point. In browsers with a streaming engine, open Settings → Quality to try 480p, 720p or 1080p. Auto lets the engine choose.

## Installation

### CLI

```sh
npx shadcn@latest add @riff/video-player
```

### Manual

#### 1. Install UI SDK

```sh
npm install @ui-sdk/react @ui-sdk/core
```

#### 2. Copy the component

Save this as `components/ui/video-player.tsx`:

```tsx
'use client';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover';
import { createPortal } from 'react-dom';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectTrigger,
} from '@ui-sdk/react/select';
import './video-player.css';

type CustomProperties = CSSProperties & Record<`--${string}`, string | number>;
/** Custom properties for `style`, typed without a global declaration. */
const cssVars = (values: CustomProperties): CSSProperties => values;

/** A sprite sheet of evenly spaced frames, shown above the seek bar. */
export type VideoPreview = {
  src: string;
  /** One frame's size in CSS pixels. */
  width: number;
  height: number;
  columns: number;
  frames: number;
  /** Seconds between frames. */
  interval: number;
};

/** One rendition of an adaptive stream. */
export type VideoRendition = {
  id: string;
  /** Picture height in pixels, such as 720. */
  height?: number;
  /** Peak bitrate in bits per second. */
  bitrate: number;
};

/** What `attach` reports so the settings menu can offer renditions. */
export type VideoQualityReport = {
  /**
   * Lists the stream's renditions and how to pick one; `null` returns to
   * automatic switching. Call it again whenever the list changes.
   */
  offer: (
    renditions: readonly VideoRendition[],
    select: (id: string | null) => void,
  ) => void;
  /** The rendition on screen, so Auto can name it. */
  playing: (id: string | null) => void;
};

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const AUTO = 'auto';
const IDLE_MS = 2000;
const SEEK_STEP = 5;
const SETTINGS_CLOSE_MS = 150;

function formatBitrate(bitrate: number) {
  return bitrate >= 1e6
    ? `${(bitrate / 1e6).toFixed(1)} Mbps`
    : `${Math.round(bitrate / 1e3)} kbps`;
}

const renditionName = (rendition: VideoRendition) =>
  rendition.height ? `${rendition.height}p` : formatBitrate(rendition.bitrate);

function formatTime(seconds: number) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`;
}

type Snapshot = {
  time: number;
  duration: number;
  buffered: number;
  paused: boolean;
  muted: boolean;
  volume: number;
  rate: number;
  waiting: boolean;
  error: MediaError | null;
};

const SOURCE_ERROR =
  'Your browser couldn’t open this video source. The format may be unsupported or the file may be unavailable.';

function mediaErrorMessage(error: MediaError): string {
  if (/AUDIO_RENDERER_ERROR/i.test(error.message))
    return 'Your browser couldn’t play sound through the selected audio output. Check the speakers or headphones selected for your browser.';
  if (error.code === 2)
    return 'The video download was interrupted. Check your connection and try again.';
  if (/\bDEMUXER_ERROR_NO_SUPPORTED_STREAMS\b/.test(error.message))
    return 'Your browser doesn’t support the codec for this video. Try another browser.';
  if (error.code === 3)
    return 'Your browser couldn’t decode this video. Try again or use another browser.';
  if (error.code === 4) return SOURCE_ERROR;
  return 'This video couldn’t play.';
}

const EVENTS = [
  'timeupdate',
  'durationchange',
  'progress',
  'play',
  'pause',
  'ended',
  'volumechange',
  'ratechange',
  'loadedmetadata',
  'waiting',
  'playing',
  'canplay',
  'seeked',
  'error',
  'emptied',
] as const;

function read(video: HTMLVideoElement): Snapshot {
  const time = video.currentTime;
  let buffered = 0;
  for (let index = 0; index < video.buffered.length; index++)
    if (video.buffered.start(index) <= time + 0.05)
      buffered = Math.max(buffered, video.buffered.end(index));
  return {
    time,
    duration: Number.isFinite(video.duration) ? video.duration : 0,
    buffered,
    paused: video.paused,
    muted: video.muted,
    volume: video.volume,
    rate: video.playbackRate,
    waiting: !video.paused && video.readyState < 3,
    error: video.error,
  };
}

function useVideo(video: RefObject<HTMLVideoElement | null>) {
  const [state, setState] = useState<Snapshot>({
    time: 0,
    duration: 0,
    buffered: 0,
    paused: true,
    muted: false,
    volume: 1,
    rate: 1,
    waiting: false,
    error: null,
  });
  useLayoutEffect(() => {
    const element = video.current;
    if (!element) return;
    const update = () => setState(read(element));
    for (const event of EVENTS) element.addEventListener(event, update);
    update();
    return () => {
      for (const event of EVENTS) element.removeEventListener(event, update);
    };
  }, [video]);
  const sync = () => {
    if (video.current) setState(read(video.current));
  };
  return { state, sync };
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      className="riff-video-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const PLAY = <path d="M6 4.5v15l13-7.5z" fill="currentColor" stroke="none" />;
const PAUSE = (
  <path d="M7 4h3v16H7zM14 4h3v16h-3z" fill="currentColor" stroke="none" />
);
const LOADER = <path d="M21 12a9 9 0 1 1-6.219-8.56" />;
const CHECK = <path d="m5 12 5 5 9-10" />;
const QUALITY = <path d="M4 7h6m4 0h6M4 17h10m4 0h2M10 4v6m4 4v6" />;
const SPEED = <path d="M3 18a10 10 0 1 1 18 0H3Zm9-4 5-6" />;
const CAPTIONS = (
  <>
    <rect x="2" y="5" width="20" height="14" rx="3" />
    <path d="M10 9H7v6h3m8-6h-3v6h3" />
  </>
);

type Choice = { value: string; label: string; detail?: string };

function SettingsChoice({
  label,
  icon,
  value,
  display,
  choices,
  onChange,
}: {
  label: string;
  icon: ReactNode;
  value: string;
  display: string;
  choices: readonly Choice[];
  onChange: (value: string) => void;
}) {
  return (
    <Select
      modal={false}
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onChange(next);
      }}
    >
      <SelectTrigger
        className="riff-video-menu-item"
        aria-label={`${label}: ${display}`}
      >
        <Icon>{icon}</Icon>
        {label}
        <span className="riff-video-menu-detail">{display}</span>
        <Icon>
          <path d="m8 9 4-4 4 4m-8 6 4 4 4-4" />
        </Icon>
      </SelectTrigger>
      <SelectContent
        className="riff-video-menu"
        side="top"
        align="end"
        sideOffset={6}
        alignItemWithTrigger={false}
      >
        <SelectList aria-label={label}>
          {choices.map((choice) => (
            <SelectItem
              key={choice.value}
              value={choice.value}
              className="riff-video-menu-item"
            >
              <SelectItemText>{choice.label}</SelectItemText>
              {choice.detail && (
                <span className="riff-video-menu-detail">{choice.detail}</span>
              )}
              <SelectItemIndicator className="riff-video-menu-check">
                <Icon>{CHECK}</Icon>
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </Select>
  );
}

const speedChoices = RATES.map((rate) => ({
  value: String(rate),
  label: `${rate}×`,
}));

/**
 * A video with its own controls: a large play button, a seek bar with a
 * hover preview, volume, a settings menu for speed and captions, and
 * fullscreen. Controls fade while it plays and the pointer rests. Server
 * HTML and no-JS readers get the browser's native controls.
 *
 * Keys while focused: Space or K plays and pauses, ← and → seek 5 seconds,
 * M mutes, C toggles captions and F toggles fullscreen.
 */
export function VideoPlayer({
  src,
  title,
  poster,
  captions,
  preview,
  aspectRatio = '16 / 9',
  autoPlay = false,
  muted = false,
  loop = false,
  type,
  attach,
}: {
  /** An MP4 or WebM file, or a stream that `attach` loads. */
  src: string;
  /** The source's MIME type, so browsers that can't play it skip it. */
  type?: string;
  /** Names the player for screen readers. */
  title: string;
  poster?: string;
  /** A WebVTT file of English captions. */
  captions?: string;
  preview?: VideoPreview;
  aspectRatio?: string;
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  /**
   * Loads `src` into the video yourself, such as an HLS stream with hls.js.
   * It gets the element with its `<source>` removed. Return a function that
   * detaches it.
   */
  attach?: (
    video: HTMLVideoElement,
    src: string,
    quality: VideoQualityReport,
    reportError: (message: string) => void,
  ) => (() => void) | undefined;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<HTMLTrackElement>(null);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settings = useRef<HTMLDivElement>(null);
  const { state, sync } = useVideo(video);
  const [enhanced, setEnhanced] = useState(false);
  const [reportedError, setReportedError] = useState<{
    src: string;
    message: string;
  } | null>(null);
  const currentReport =
    reportedError?.src === src ? reportedError.message : null;
  const errorMessage = state.error
    ? mediaErrorMessage(state.error)
    : currentReport;
  const [started, setStarted] = useState(false);
  const [awake, setAwake] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [renditions, setRenditions] = useState<{
    list: readonly VideoRendition[];
    select: (id: string | null) => void;
  } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [playingRendition, setPlayingRendition] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stay = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const move = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.buttons) return;
      if (
        event.target instanceof Node &&
        settings.current?.contains(event.target)
      )
        return stay();
      if (timer !== undefined) return;
      timer = setTimeout(() => setMenuOpen(false), SETTINGS_CLOSE_MS);
    };
    // Removing a selected option can fire pointerleave under a stationary mouse.
    // Only actual movement outside the trigger, panel and nested lists dismisses.
    const exit = (event: globalThis.PointerEvent) => {
      if (event.relatedTarget === null && event.pointerType === 'mouse')
        setMenuOpen(false);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerout', exit);
    document.addEventListener('keydown', stay);
    return () => {
      stay();
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerout', exit);
      document.removeEventListener('keydown', stay);
    };
  }, [menuOpen]);

  // Hand over from native controls once scripts run.
  useLayoutEffect(() => {
    const element = video.current;
    if (!element) return;
    element.controls = false;
    setEnhanced(true);
    if (!element.paused || element.currentTime > 0) setStarted(true);
    const onPlay = () => setStarted(true);
    element.addEventListener('play', onPlay);
    return () => {
      element.removeEventListener('play', onPlay);
      element.controls = true;
    };
  }, []);

  const attachRef = useRef(attach);
  useEffect(() => {
    const element = video.current;
    const load = attachRef.current;
    if (!element || !load) return;
    // Engines need an empty element; the <source> serves no-JS readers.
    for (const source of element.querySelectorAll('source')) source.remove();
    element.removeAttribute('src');
    element.load();
    let active = true;
    const detach = load(
      element,
      src,
      {
        offer: (list, select) => setRenditions({ list, select }),
        playing: setPlayingRendition,
      },
      (message) => {
        if (active) setReportedError({ src, message });
      },
    );
    return () => {
      active = false;
      detach?.();
      setReportedError(null);
      setRenditions(null);
      setChosen(null);
      setPlayingRendition(null);
    };
  }, [src]);

  useEffect(() => {
    const update = () =>
      setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', update);
    return () => {
      document.removeEventListener('fullscreenchange', update);
      clearTimeout(idle.current);
    };
  }, []);

  const wake = () => {
    setAwake(true);
    clearTimeout(idle.current);
    idle.current = setTimeout(() => setAwake(false), IDLE_MS);
  };
  const togglePlay = () => {
    const element = video.current;
    if (!element) return;
    wake();
    if (element.paused)
      void element.play().catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'NotSupportedError')
          setReportedError({ src, message: SOURCE_ERROR });
      });
    else element.pause();
  };
  const seek = (time: number) => {
    const element = video.current;
    if (!element || !Number.isFinite(element.duration)) return;
    element.currentTime = Math.min(element.duration, Math.max(0, time));
    sync();
    wake();
  };
  const toggleMute = () => {
    const element = video.current;
    if (!element) return;
    const silent = element.muted || element.volume === 0;
    if (element.volume === 0) element.volume = 1;
    element.muted = !silent;
    sync();
  };
  const setVolume = (volume: number) => {
    const element = video.current;
    if (!element) return;
    element.volume = volume;
    element.muted = volume === 0;
    sync();
  };
  const toggleFullscreen = async () => {
    const element = frame.current;
    const media:
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null = video.current;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (element && document.fullscreenEnabled)
        await element.requestFullscreen();
      // iPhone only fullscreens the video element itself.
      else media?.webkitEnterFullscreen?.();
    } catch {
      // The browser refused; the player stays inline.
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { target } = event;
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      menuOpen ||
      (target instanceof HTMLInputElement && target.type !== 'range')
    )
      return;
    const time = video.current?.currentTime ?? 0;
    const actions: Record<string, () => void> = {
      ' ': togglePlay,
      k: togglePlay,
      m: toggleMute,
      c: () => setCaptionsOn((on) => !on),
      f: () => void toggleFullscreen(),
      arrowleft: () => seek(time - SEEK_STEP),
      arrowright: () => seek(time + SEEK_STEP),
    };
    // A focused button presses itself with Space; the range seeks with arrows.
    if (event.key === ' ' && target instanceof HTMLButtonElement) return;
    if (target instanceof HTMLInputElement && event.key.startsWith('Arrow'))
      return;
    const action = actions[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
    wake();
  };

  const silent = state.muted || state.volume === 0;
  const selected = renditions?.list.find((item) => item.id === chosen);
  const playing = renditions?.list.find((item) => item.id === playingRendition);
  const autoLabel = playing ? `Auto (${renditionName(playing)})` : 'Auto';
  const visible = !enhanced || awake || state.paused || menuOpen;
  let volumeIcon: ReactNode = (
    <>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </>
  );
  if (silent)
    volumeIcon = (
      <>
        <path d="M11 5 6 9H3v6h3l5 4z" />
        <path d="m22 9-6 6M16 9l6 6" />
      </>
    );
  else if (state.volume <= 0.5)
    volumeIcon = (
      <>
        <path d="M11 5 6 9H3v6h3l5 4z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      </>
    );

  return (
    <div className="riff-video" role="group" aria-label={title}>
      <div
        ref={frame}
        className="riff-video-frame"
        style={{ aspectRatio }}
        data-enhanced={enhanced ? '' : undefined}
        data-controls={visible ? 'visible' : 'hidden'}
        data-settings-open={menuOpen || undefined}
        onPointerMove={wake}
        onPointerDown={wake}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') setAwake(false);
        }}
        // Capture, so shortcuts work from any control inside the player.
        onKeyDownCapture={onKeyDown}
      >
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- Captions are optional. */}
        <video
          ref={video}
          className="riff-video-media"
          poster={poster}
          muted={muted}
          loop={loop}
          autoPlay={autoPlay}
          playsInline
          controls
          preload={attach ? 'none' : 'metadata'}
          aria-label={title}
          onClick={togglePlay}
        >
          <source
            src={src}
            {...(type && { type })}
            onError={() => {
              if (!attach) setReportedError({ src, message: SOURCE_ERROR });
            }}
          />
          {captions && (
            <track
              ref={track}
              kind="captions"
              src={captions}
              srcLang="en"
              label="English"
            />
          )}
        </video>
        {enhanced && errorMessage && (
          <p className="riff-video-message" role="alert">
            {errorMessage}
          </p>
        )}
        {enhanced && !errorMessage && !started && (
          <button
            type="button"
            className="riff-video-start"
            aria-label="Play"
            onClick={togglePlay}
          >
            <Icon>{PLAY}</Icon>
          </button>
        )}
        {enhanced && started && !errorMessage && state.waiting && (
          <span
            className="riff-video-spinner"
            role="status"
            aria-label="Loading"
          >
            <Icon>{LOADER}</Icon>
          </span>
        )}
        {enhanced && started && !errorMessage && (
          <Captions
            video={video}
            track={track}
            enabled={captionsOn}
            src={captions}
          />
        )}
        {enhanced && started && !errorMessage && (
          <div className="riff-video-controls">
            <div className="riff-video-toolbar">
              <button
                type="button"
                className="riff-video-button"
                aria-label={state.paused ? 'Play' : 'Pause'}
                aria-keyshortcuts="k"
                onClick={togglePlay}
              >
                <Icon>{state.paused ? PLAY : PAUSE}</Icon>
              </button>
              <span className="riff-video-time" aria-hidden="true">
                {formatTime(state.time)}
                <span className="riff-video-duration">
                  {' / '}
                  {formatTime(state.duration)}
                </span>
              </span>
              <Scrubber
                time={state.time}
                duration={state.duration}
                buffered={state.buffered}
                preview={preview}
                onSeek={seek}
              />
              <span className="riff-video-spacer" />
              <div
                className="riff-video-volume"
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse' && !event.buttons)
                    setMenuOpen(false);
                }}
              >
                <button
                  type="button"
                  className="riff-video-button"
                  aria-label={silent ? 'Unmute' : 'Mute'}
                  aria-keyshortcuts="m"
                  onClick={toggleMute}
                >
                  <Icon>{volumeIcon}</Icon>
                </button>
                <div className="riff-video-volume-popup" hidden={menuOpen}>
                  <input
                    type="range"
                    className="riff-video-range riff-video-volume-range"
                    aria-label="Volume"
                    aria-orientation="vertical"
                    aria-valuetext={`${Math.round((silent ? 0 : state.volume) * 100)}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={silent ? 0 : state.volume}
                    style={cssVars({
                      '--riff-video-fill': `${(silent ? 0 : state.volume) * 100}%`,
                    })}
                    onChange={(event) =>
                      setVolume(event.currentTarget.valueAsNumber)
                    }
                  />
                </div>
              </div>
              <div className="riff-video-settings" ref={settings}>
                <Popover
                  modal={false}
                  open={menuOpen}
                  onOpenChange={setMenuOpen}
                  openOnHover
                  delay={100}
                  closeDelay={SETTINGS_CLOSE_MS}
                >
                  <PopoverTrigger
                    className="riff-video-button"
                    aria-label="Settings"
                  >
                    <Icon>
                      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
                      <circle cx="16" cy="6" r="2" />
                      <circle cx="10" cy="12" r="2" />
                      <circle cx="18" cy="18" r="2" />
                    </Icon>
                  </PopoverTrigger>
                  <PopoverContent
                    className="riff-video-menu"
                    aria-label="Video settings"
                    side="top"
                    align="end"
                    sideOffset={10}
                  >
                    <SettingsChoice
                      label="Speed"
                      icon={SPEED}
                      value={String(state.rate)}
                      display={`${state.rate}×`}
                      choices={speedChoices}
                      onChange={(value) => {
                        if (video.current)
                          video.current.playbackRate = Number(value);
                      }}
                    />
                    {renditions && renditions.list.length > 1 && (
                      <SettingsChoice
                        label="Quality"
                        icon={QUALITY}
                        value={selected ? `id:${selected.id}` : AUTO}
                        display={selected ? renditionName(selected) : autoLabel}
                        choices={[
                          { value: AUTO, label: 'Auto' },
                          ...[...renditions.list]
                            .sort(
                              (a, b) =>
                                (b.height ?? 0) - (a.height ?? 0) ||
                                b.bitrate - a.bitrate,
                            )
                            .map((item) => ({
                              value: `id:${item.id}`,
                              label: renditionName(item),
                              ...(item.height && {
                                detail: formatBitrate(item.bitrate),
                              }),
                            })),
                        ]}
                        onChange={(value) => {
                          const id = value === AUTO ? null : value.slice(3);
                          renditions.select(id);
                          setChosen(id);
                        }}
                      />
                    )}
                    {captions && (
                      <button
                        type="button"
                        className="riff-video-menu-item"
                        aria-pressed={captionsOn}
                        onClick={() => setCaptionsOn((on) => !on)}
                      >
                        <Icon>{CAPTIONS}</Icon>
                        Captions
                        <span className="riff-video-menu-detail">
                          {captionsOn ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}
                  </PopoverContent>
                </Popover>
              </div>
              <button
                type="button"
                className="riff-video-button"
                aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                aria-keyshortcuts="f"
                onClick={() => void toggleFullscreen()}
              >
                <Icon>
                  {fullscreen ? (
                    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                  ) : (
                    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                  )}
                </Icon>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Captions({
  video,
  track,
  enabled,
  src,
}: {
  video: RefObject<HTMLVideoElement | null>;
  track: RefObject<HTMLTrackElement | null>;
  enabled: boolean;
  src: string | undefined;
}) {
  const [text, setText] = useState('');
  const [below, setBelow] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const media = video.current;
    const element = track.current;
    if (!media || !element || !src) return;
    const cues = element.track;
    // Settings can cover the entire picture in a short inline player.
    const frame = media.parentElement;
    const place = () =>
      setBelow(
        enabled &&
          frame &&
          frame.clientHeight < 300 &&
          document.fullscreenElement !== frame
          ? frame.parentElement
          : null,
      );
    const bounds = new ResizeObserver(place);
    if (frame && enabled) bounds.observe(frame);
    place();
    const read = () => {
      setText(
        enabled && cues.mode === 'hidden' && !media.seeking
          ? Array.from(cues.activeCues ?? [], (cue) =>
              cue instanceof VTTCue ? cue.getCueAsHTML().textContent : '',
            ).join('\n')
          : '',
      );
    };
    const mode = (native: boolean) => {
      cues.mode = enabled && native ? 'showing' : 'hidden';
      read();
    };
    const native = () => mode(true);
    const sync = () =>
      mode(
        document.fullscreenElement === media ||
          document.pictureInPictureElement === media ||
          ('webkitDisplayingFullscreen' in media &&
            media.webkitDisplayingFullscreen === true),
      );
    cues.addEventListener('cuechange', read);
    element.addEventListener('load', sync);
    media.addEventListener('seeking', read);
    media.addEventListener('seeked', read);
    media.addEventListener('webkitbeginfullscreen', native);
    media.addEventListener('webkitendfullscreen', sync);
    media.addEventListener('enterpictureinpicture', native);
    media.addEventListener('leavepictureinpicture', sync);
    document.addEventListener('fullscreenchange', sync);
    sync();
    return () => {
      bounds.disconnect();
      cues.removeEventListener('cuechange', read);
      element.removeEventListener('load', sync);
      media.removeEventListener('seeking', read);
      media.removeEventListener('seeked', read);
      media.removeEventListener('webkitbeginfullscreen', native);
      media.removeEventListener('webkitendfullscreen', sync);
      media.removeEventListener('enterpictureinpicture', native);
      media.removeEventListener('leavepictureinpicture', sync);
      document.removeEventListener('fullscreenchange', sync);
    };
  }, [video, track, enabled, src]);
  if (!enabled || !src || (!below && !text)) return null;
  const caption = (
    <span
      className="riff-video-caption"
      data-below={below ? '' : undefined}
      aria-hidden="true"
    >
      {text}
    </span>
  );
  return below ? createPortal(caption, below) : caption;
}

function paintSeek(
  input: HTMLInputElement,
  rail: HTMLSpanElement | null,
  value: number,
  duration: number,
) {
  rail?.style.setProperty(
    '--riff-video-fill',
    `${duration ? (value / duration) * 100 : 0}%`,
  );
  input.setAttribute(
    'aria-valuetext',
    `${formatTime(value)} of ${formatTime(duration)}`,
  );
}

/** The native thumb tracks the pointer; only releasing it seeks the decoder. */
function Scrubber({
  time,
  duration,
  buffered,
  preview,
  onSeek,
}: {
  time: number;
  duration: number;
  buffered: number;
  preview?: VideoPreview | undefined;
  onSeek: (time: number) => void;
}) {
  const range = useRef<HTMLInputElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const timestamp = useRef<HTMLSpanElement>(null);
  const thumbnail = useRef<HTMLSpanElement>(null);
  const pointer = useRef<number | null>(null);
  const draft = useRef<number | null>(null);
  useLayoutEffect(() => {
    const input = range.current;
    if (!input || pointer.current !== null) return;
    input.valueAsNumber = Math.min(time, duration);
    paintSeek(input, rail.current, time, duration);
  }, [time, duration]);

  const show = (event: PointerEvent<HTMLInputElement>) => {
    if (!popup.current || !timestamp.current || !duration) return;
    if (event.pointerType === 'touch' && pointer.current === null) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const x = Math.max(0, Math.min(box.width, event.clientX - box.left));
    const track = rail.current?.getBoundingClientRect();
    if (!track?.width) return;
    const timeAtPointer =
      Math.max(0, Math.min(1, (event.clientX - track.left) / track.width)) *
      duration;
    const inset = Math.min(box.width / 2, (preview?.width ?? 64) / 2 + 6);
    const left = Math.max(inset, Math.min(box.width - inset, x));
    popup.current.style.transform = `translateX(calc(${left}px - 50%))`;
    popup.current.dataset.visible = '';
    const text = formatTime(timeAtPointer);
    if (timestamp.current.textContent !== text)
      timestamp.current.textContent = text;
    if (preview && thumbnail.current) {
      const frame = Math.min(
        preview.frames - 1,
        Math.floor(timeAtPointer / preview.interval),
      );
      thumbnail.current.style.setProperty(
        '--riff-video-thumb-column',
        String(frame % preview.columns),
      );
      thumbnail.current.style.setProperty(
        '--riff-video-thumb-row',
        String(Math.floor(frame / preview.columns)),
      );
    }
  };
  const hide = () => {
    if (popup.current) delete popup.current.dataset.visible;
  };
  const endDrag = (event: PointerEvent<HTMLInputElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    const requested = draft.current;
    draft.current = null;
    if (event.type === 'pointerup' && requested !== null) onSeek(requested);
    else {
      event.currentTarget.valueAsNumber = time;
      paintSeek(event.currentTarget, rail.current, time, duration);
    }
    if (event.pointerType === 'touch' || !event.currentTarget.matches(':hover'))
      hide();
  };
  return (
    <div className="riff-video-scrubber">
      <div ref={popup} className="riff-video-preview" aria-hidden="true">
        {preview && (
          <span
            ref={thumbnail}
            className="riff-video-thumb"
            style={cssVars({
              '--riff-video-source-height': `${preview.height}px`,
              '--riff-video-thumb-ratio': preview.width / preview.height,
              '--riff-video-thumb-sheet': `url(${JSON.stringify(preview.src)})`,
              backgroundSize: `${preview.columns * 100}% auto`,
            })}
          />
        )}
        <span ref={timestamp} />
      </div>
      <span
        ref={rail}
        className="riff-video-seek-rail"
        aria-hidden="true"
        style={cssVars({
          '--riff-video-buffer-end': `${duration ? (buffered / duration) * 100 : 0}%`,
        })}
      />
      <input
        ref={range}
        type="range"
        className="riff-video-range riff-video-seek"
        aria-label="Seek"
        min={0}
        max={duration || 1}
        step={0.1}
        disabled={!duration}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          pointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          show(event);
        }}
        onInput={(event) => {
          const value = event.currentTarget.valueAsNumber;
          paintSeek(event.currentTarget, rail.current, value, duration);
          if (pointer.current === null) onSeek(value);
          else draft.current = value;
        }}
        onPointerUp={endDrag}
        onLostPointerCapture={endDrag}
        onPointerCancel={endDrag}
        onPointerEnter={show}
        onPointerMove={show}
        onPointerLeave={hide}
      />
    </div>
  );
}
```

#### 3. Copy its styles

Save this beside it as `video-player.css`:

```css
/* Host roles first, system colours after: the component reads your theme
   when it has these properties and stays legible when it does not. The
   controls float on the page's surface in a bordered bar, so they match
   the rest of your chrome in either theme. */
@layer components {
  .riff-video {
    --riff-video-thumb-size: 12px;
    --riff-video-surface: var(--color-background, Canvas);
    --riff-video-ink: var(--color-foreground, CanvasText);
    --riff-video-edge: var(--color-border, GrayText);
    --riff-video-hover: var(--color-muted, ButtonFace);
    --riff-video-subtle: var(--color-muted-foreground, GrayText);
    --riff-video-accent: var(--color-primary, Highlight);
    --riff-video-shadow:
      0 4px 6px -1px rgb(0 0 0 / 10%), 0 2px 4px -2px rgb(0 0 0 / 10%);
    --riff-video-ease: cubic-bezier(0.23, 1, 0.32, 1);
  }
  .riff-video {
    --riff-video-track: color-mix(
      in oklab,
      var(--riff-video-ink) 18%,
      var(--riff-video-surface)
    );
    --riff-video-buffer: color-mix(
      in oklab,
      var(--riff-video-ink) 34%,
      transparent
    );
    --riff-video-loader: color-mix(
      in oklab,
      var(--riff-video-ink) 20%,
      transparent
    );
    /* Match the settings popover's sideOffset, measured from its button. */
    --riff-video-popup-gap: 10px;
    width: 100%;
  }
  /* The hairline is an outline, outside the clip, so corners stay whole. */
  .riff-video-frame {
    position: relative;
    display: grid;
    grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
    width: 100%;
    overflow: clip;
    border-radius: 0.5rem;
    outline: 1px solid var(--riff-video-edge);
    background-color: var(--riff-video-hover);
    color: var(--riff-video-ink);
    container-type: size;
    &:fullscreen {
      border-radius: 0;
      outline: none;
      background-color: #000;
    }
    &[data-controls='hidden'] {
      cursor: none;
    }
  }
  .riff-video-media {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    &::cue {
      background-color: var(--riff-video-surface);
      color: var(--riff-video-ink);
      font-family: inherit;
      font-size: clamp(0.8125rem, 5cqw, 1.0625rem);
    }
  }
  .riff-video-icon {
    width: 1rem;
    height: 1rem;
    flex: none;
  }
  /* A rounded square on the surface; it takes the accent on hover. */
  .riff-video-start {
    position: absolute;
    top: 50%;
    left: 50%;
    display: grid;
    width: 3rem;
    height: 3rem;
    place-items: center;
    border: 1px solid var(--riff-video-edge);
    border-radius: 0.375rem;
    padding: 0;
    background-color: var(--riff-video-surface);
    box-shadow: var(--riff-video-shadow);
    color: var(--riff-video-ink);
    cursor: pointer;
    translate: -50% -50%;
    transition:
      background-color 150ms var(--riff-video-ease),
      border-color 150ms var(--riff-video-ease),
      color 150ms var(--riff-video-ease);
    & > .riff-video-icon {
      width: 1.25rem;
      height: 1.25rem;
      translate: 1px 0;
    }
  }
  .riff-video-message {
    position: absolute;
    inset: 0;
    display: grid;
    margin: 0;
    padding: 1.5rem;
    place-items: center;
    background-color: var(--riff-video-surface);
    color: var(--riff-video-ink);
    font-size: 0.875rem;
    text-align: center;
  }
  .riff-video-spinner {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--riff-video-loader);
    pointer-events: none;
    & > .riff-video-icon {
      width: 2.5rem;
      height: 2.5rem;
    }
  }
  /* The bar floats 8px in from the frame, 12px in wide players. */
  .riff-video-controls {
    position: relative;
    grid-area: 2 / 1;
    margin: 0 0.5rem 0.5rem;
    z-index: 2;
    border: 1px solid var(--riff-video-edge);
    border-radius: 0.5rem;
    padding: 0.25rem;
    background-color: var(--riff-video-surface);
    box-shadow: var(--riff-video-shadow);
    color: var(--riff-video-ink);
    transition:
      opacity 200ms var(--riff-video-ease),
      translate 200ms var(--riff-video-ease);
    @starting-style {
      opacity: 0;
      translate: 0 6px;
    }
    .riff-video-frame[data-controls='hidden']:not(
        :has(:focus-visible, .riff-video-range:active)
      )
      & {
      opacity: 0;
      pointer-events: none;
      translate: 0 6px;
      transition:
        opacity 150ms cubic-bezier(0, 0, 0.2, 1),
        translate 150ms cubic-bezier(0, 0, 0.2, 1);
    }
  }
  .riff-video-toolbar {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 2px;
  }
  .riff-video-settings {
    display: flex;
    flex: none;
  }
  .riff-video-caption {
    grid-area: 1 / 1;
    place-self: end center;
    position: relative;
    margin: 0.75rem 1rem 0.5rem;
    border-radius: 0.25rem;
    padding: 0.125rem 0.5rem;
    background: var(--riff-video-surface);
    color: var(--riff-video-ink);
    font-size: clamp(0.8125rem, 5cqw, 1.0625rem);
    line-height: 1.35;
    text-align: center;
    white-space: pre-line;
    pointer-events: none;
    &[data-below] {
      display: block;
      box-sizing: border-box;
      min-height: 2lh;
      margin: 0.5rem auto 0;
      font-size: 0.875rem;
      &:empty {
        visibility: hidden;
      }
    }
    .riff-video-frame[data-settings-open] & {
      margin-inline-end: min(65%, 18rem);
      align-self: start;
    }
    .riff-video-frame:has(
        .riff-video-preview[data-visible],
        .riff-video-volume:focus-within
      )
      & {
      align-self: start;
    }
  }
  .riff-video-spacer {
    display: none;
    flex: 1;
  }
  .riff-video-time {
    padding-inline: 2px;
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
    font-weight: 500;
    white-space: nowrap;
  }
  .riff-video-duration {
    color: var(--riff-video-subtle);
    font-weight: 400;
  }
  /* 28px controls, 32px under a coarse pointer. */
  .riff-video-button {
    display: grid;
    min-width: 1.75rem;
    height: 1.75rem;
    flex: none;
    place-items: center;
    border: 0;
    border-radius: 0.375rem;
    padding: 0 0.3125rem;
    background: none;
    color: inherit;
    cursor: pointer;
    transition: background-color 150ms var(--riff-video-ease);
    &[data-open] {
      background-color: var(--riff-video-hover);
    }
  }
  .riff-video-button,
  .riff-video-start,
  .riff-video-range {
    &:focus-visible {
      outline: 2px solid var(--color-ring, Highlight);
      outline-offset: 2px;
    }
  }
  /* Ranges: a 4px track filled with the accent to --riff-video-fill, under
     a 12px thumb in the text colour. */
  .riff-video-range {
    --riff-video-rail: linear-gradient(
      to right,
      var(--riff-video-accent) var(--riff-video-fill, 0%),
      transparent var(--riff-video-fill, 0%)
    );
    width: 100%;
    height: 2rem;
    margin: 0;
    border-radius: 0.25rem;
    background: none;
    appearance: none;
    cursor: pointer;
    &:disabled {
      cursor: default;
      opacity: 0.5;
    }
    &::-webkit-slider-runnable-track {
      height: 4px;
      border-radius: 999px;
      background: var(--riff-video-rail), var(--riff-video-track);
    }
    &::-moz-range-track {
      height: 4px;
      border-radius: 999px;
      background: var(--riff-video-rail), var(--riff-video-track);
    }
    &::-webkit-slider-thumb {
      width: var(--riff-video-thumb-size);
      height: var(--riff-video-thumb-size);
      margin-top: -4px;
      border: 0;
      border-radius: 999px;
      background: var(--riff-video-ink);
      appearance: none;
    }
    &::-moz-range-thumb {
      width: var(--riff-video-thumb-size);
      height: var(--riff-video-thumb-size);
      border: 0;
      border-radius: 999px;
      background: var(--riff-video-ink);
    }
  }
  .riff-video-scrubber {
    position: relative;
    min-width: 0;
    flex: 1;
    margin-block: -2px;
    margin-inline: 0.5rem;
  }
  .riff-video-seek {
    position: relative;
    display: block;
    padding: 0;
    border: 0;
    &::-webkit-slider-runnable-track {
      background: none;
    }
    &::-moz-range-track {
      background: none;
    }
    &::-moz-range-progress {
      background: none;
    }
  }
  .riff-video-seek-rail {
    pointer-events: none;
    position: absolute;
    top: 50%;
    inset-inline: calc(var(--riff-video-thumb-size) / 2);
    height: 4px;
    translate: 0 -50%;
    border-radius: 999px;
    background: var(--riff-video-rail), var(--riff-video-track);
    /* The buffered range sits between the track and the played fill. */
    --riff-video-rail:
      linear-gradient(
        to right,
        var(--riff-video-accent) var(--riff-video-fill, 0%),
        transparent var(--riff-video-fill, 0%)
      ),
      linear-gradient(
        to right,
        var(--riff-video-buffer) var(--riff-video-buffer-end, 0%),
        transparent var(--riff-video-buffer-end, 0%)
      );
  }
  /* Volume rises above its button in a popup on hover or focus; the
     ::before bridges the gap so the pointer can cross it. */
  .riff-video-volume {
    position: relative;
    display: flex;
    &::before {
      content: '';
      position: absolute;
      right: 0;
      bottom: 100%;
      left: 0;
      height: var(--riff-video-popup-gap);
    }
  }
  .riff-video-volume-popup {
    &[hidden] {
      display: none;
    }
    position: absolute;
    bottom: calc(100% + var(--riff-video-popup-gap));
    left: 50%;
    z-index: 2;
    display: flex;
    width: 100%;
    height: 7rem;
    justify-content: center;
    border: 1px solid var(--riff-video-edge);
    border-radius: 0.5rem;
    padding: 0.5rem 0;
    background-color: var(--riff-video-surface);
    box-shadow: var(--riff-video-shadow);
    opacity: 0;
    pointer-events: none;
    translate: -50% 4px;
    visibility: hidden;
    transition:
      opacity 150ms var(--riff-video-ease),
      translate 150ms var(--riff-video-ease),
      visibility 150ms;
  }
  .riff-video-volume:has(:focus-visible, input:active)
    .riff-video-volume-popup {
    opacity: 1;
    pointer-events: auto;
    translate: -50% 0;
    visibility: visible;
  }
  /* Vertical: the minimum sits at the bottom and the fill rises. */
  .riff-video-volume-range {
    --riff-video-rail: linear-gradient(
      to top,
      var(--riff-video-accent) var(--riff-video-fill, 0%),
      transparent var(--riff-video-fill, 0%)
    );
    width: 2rem;
    height: 100%;
    direction: rtl;
    writing-mode: vertical-lr;
    &::-webkit-slider-runnable-track {
      width: 4px;
      height: 100%;
    }
    &::-moz-range-track {
      width: 4px;
      height: 100%;
    }
    &::-webkit-slider-thumb {
      margin-top: 0;
      margin-left: -4px;
    }
  }
  .riff-video-preview {
    position: absolute;
    left: 0;
    z-index: 1;
    bottom: calc(100% + var(--riff-video-popup-gap));
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    border: 1px solid var(--riff-video-edge);
    border-radius: 0.5rem;
    padding: 0.25rem;
    background-color: var(--riff-video-surface);
    box-shadow: var(--riff-video-shadow);
    color: var(--riff-video-ink);
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    opacity: 0;
    pointer-events: none;
    transition: opacity 125ms var(--riff-video-ease);
    &[data-visible] {
      opacity: 1;
      .riff-video-thumb {
        background-image: var(--riff-video-thumb-sheet);
      }
    }
  }
  .riff-video-thumb {
    /* Leave the toolbar and preview time visible even in a short frame. */
    --riff-video-thumb-height: clamp(
      0px,
      calc(100cqh - 6.75rem),
      var(--riff-video-source-height)
    );
    --riff-video-thumb-width: calc(
      var(--riff-video-thumb-height) * var(--riff-video-thumb-ratio)
    );
    display: block;
    width: var(--riff-video-thumb-width);
    height: var(--riff-video-thumb-height);
    border-radius: 0.25rem;
    background-repeat: no-repeat;
    background-position: calc(
        var(--riff-video-thumb-column) * -1 * var(--riff-video-thumb-width)
      )
      calc(var(--riff-video-thumb-row) * -1 * var(--riff-video-thumb-height));
  }
  .riff-video-menu {
    width: 13.5rem;
    max-width: calc(100vw - 1rem);
    max-height: var(--available-height);
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 1px solid var(--riff-video-edge);
    border-radius: 0.5rem;
    padding: 0.25rem;
    background-color: var(--riff-video-surface);
    box-shadow: var(--riff-video-shadow);
    color: var(--riff-video-ink);
    font-size: 0.8125rem;
    transform-origin: var(--transform-origin);
    transition:
      opacity 150ms var(--riff-video-ease),
      scale 150ms var(--riff-video-ease);
    &:is([data-starting-style], [data-ending-style]) {
      opacity: 0;
      scale: 0.97;
    }
  }
  .riff-video-menu-item {
    display: flex;
    width: 100%;
    min-height: 2rem;
    align-items: center;
    gap: 0.5rem;
    border: 0;
    border-radius: 0.375rem;
    padding: 0 0.5rem;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    outline: none;
    &:is([data-highlighted], [data-open], :focus-visible) {
      background-color: var(--riff-video-hover);
    }
    &:focus-visible {
      outline: 2px solid var(--color-ring, Highlight);
      outline-offset: -2px;
    }
  }
  /* The bitrate, or the rendition Auto is showing, at the row's end. */
  .riff-video-menu-detail {
    margin-inline-start: auto;
    color: var(--riff-video-subtle);
    font-variant-numeric: tabular-nums;
  }
  .riff-video-menu-check {
    display: grid;
    width: 1rem;
    place-items: center;
    margin-inline-start: auto;
    & .riff-video-icon {
      width: 0.875rem;
      height: 0.875rem;
    }
  }
  @container (width >= 40rem) {
    .riff-video-start {
      width: 3.5rem;
      height: 3.5rem;
      & > .riff-video-icon {
        width: 1.5rem;
        height: 1.5rem;
      }
    }
  }
  @container (width >= 600px) {
    .riff-video-controls {
      margin: 0 0.75rem 0.75rem;
    }
  }
  /* Narrow players give the seek bar its own row above the buttons. */
  @container (width < 460px) {
    .riff-video-toolbar {
      flex-wrap: wrap;
      row-gap: 0;
    }
    .riff-video-scrubber {
      flex: 1 0 calc(100% - 1rem);
      order: -1;
      margin-block: -0.375rem -0.5rem;
    }
    .riff-video-spacer {
      display: block;
    }
  }
  @media (pointer: coarse) {
    .riff-video-menu-item {
      min-height: 2.75rem;
    }
    .riff-video-button {
      min-width: 2rem;
      height: 2rem;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .riff-video-spinner > .riff-video-icon {
      animation: riff-video-spin 1s linear infinite;
    }
  }
  @keyframes riff-video-spin {
    to {
      rotate: 1turn;
    }
  }
  @media (hover: hover) and (pointer: fine) {
    /* Hand off to the slider without leaving the closing panel across it. */
    .riff-video-volume:hover
      ~ .riff-video-settings
      .riff-video-menu[data-closed] {
      visibility: hidden;
    }
    .riff-video-frame:has(.riff-video-volume:hover) .riff-video-caption {
      align-self: start;
    }
    .riff-video-menu-item:hover {
      background-color: var(--riff-video-hover);
    }
    .riff-video-button:hover {
      background-color: var(--riff-video-hover);
    }
    .riff-video-start:hover {
      border-color: var(--riff-video-accent);
      background-color: var(--riff-video-accent);
      color: var(--color-primary-foreground, Canvas);
    }
    .riff-video-volume:hover .riff-video-volume-popup {
      opacity: 1;
      pointer-events: auto;
      translate: -50% 0;
      visibility: visible;
    }
  }
  @media (hover: none) {
    .riff-video-volume:focus-within .riff-video-volume-popup {
      opacity: 1;
      pointer-events: auto;
      translate: -50% 0;
      visibility: visible;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .riff-video-start,
    .riff-video-button,
    .riff-video-volume-popup,
    .riff-video-preview,
    .riff-video-menu {
      transition: none;
    }
    .riff-video-controls,
    .riff-video-frame[data-controls='hidden'] .riff-video-controls {
      translate: none;
      transition: none;
    }
  }
  @media (forced-colors: active) {
    .riff-video-controls,
    .riff-video-volume-popup,
    .riff-video-preview,
    .riff-video-menu {
      border-color: CanvasText;
      background: Canvas;
      color: CanvasText;
    }
    .riff-video-menu-item[data-highlighted] {
      outline: 1px solid Highlight;
    }
  }
}
```

## Usage

```tsx
import { VideoPlayer } from '@/components/ui/video-player';

<VideoPlayer
  src="/videos/demo.mp4"
  title="Product demo"
  poster="/videos/demo.webp"
  captions="/videos/demo.vtt"
/>;
```

Before scripts run, the browser's own controls work. Then the player takes over: Space or K plays and pauses, the arrows seek 5 seconds, M mutes, C toggles captions and F goes fullscreen. Pass `preview` with a sprite sheet to show frames above the seek bar.

Hover over the speaker for volume or the settings button for playback options. You can also open Settings by clicking, tapping, or pressing Enter.

For HLS where the browser has no native support, load the stream in `attach`, for example with hls.js. Offer its renditions through `quality` and the settings menu lists them under Auto, with each one’s bitrate:

```tsx
<VideoPlayer
  src="/stream.m3u8"
  title="Talk"
  attach={(video, src, quality) => {
    const hls = new Hls();
    hls.on(Hls.Events.MANIFEST_PARSED, () =>
      quality.offer(
        hls.levels.map((level, index) => ({
          id: String(index),
          height: level.height,
          bitrate: level.bitrate,
        })),
        (id) => {
          hls.currentLevel = id === null ? -1 : Number(id);
        },
      ),
    );
    hls.on(Hls.Events.LEVEL_SWITCHED, (_, { level }) =>
      quality.playing(String(level)),
    );
    hls.loadSource(src);
    hls.attachMedia(video);
    return () => hls.destroy();
  }}
/>
```

## Props

| Prop                    | Type                                               | Default    | Description                                                                                                                                             |
| ----------------------- | -------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src`                   | `string`                                           |            | An MP4 or WebM file, or the stream `attach` loads.                                                                                                      |
| `title`                 | `string`                                           |            | Names the player.                                                                                                                                       |
| `poster`                | `string`                                           |            | The image before playback.                                                                                                                              |
| `captions`              | `string`                                           |            | A WebVTT file of English captions.                                                                                                                      |
| `preview`               | `VideoPreview`                                     |            | A frame sprite for the seek preview.                                                                                                                    |
| `aspectRatio`           | `string`                                           | `'16 / 9'` | The frame’s ratio.                                                                                                                                      |
| `autoPlay, muted, loop` | `boolean`                                          | `false`    | As on `<video>`.                                                                                                                                        |
| `attach`                | `(video, src, quality, reportError) => () => void` |            | Loads `src` with your own engine; `quality.offer` and `quality.playing` fill the Quality menu. Call `reportError(message)` if the engine can’t recover. |
