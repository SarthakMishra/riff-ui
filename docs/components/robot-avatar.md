# Robot avatar

Robot face that watches the pointer, blinks, dozes and reacts to presses.

[Live preview and interactive docs](https://sarthakmishra.com/riff-ui/components/robot-avatar)

```tsx
<RobotAvatar />
```

## Installation

### CLI

```sh
npx shadcn@latest add @riff/robot-avatar
```

### Manual

#### 1. Copy the component

Save this as `components/ui/robot-avatar.tsx`:

```tsx
'use client';
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import './robot-avatar.css';

// Eye geometry, expression poses and the capsule projection are adapted
// from https://github.com/jeremy-prt/bloub (MIT).

/** The item at an index the caller has already bounded. */
function at<T>(items: ArrayLike<T>, index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
}

/** Decorative work waits for the load event and an idle moment. */
function afterPageLoad(callback: () => void) {
  let idle = 0;
  let timer = 0;
  const schedule = () => {
    if (typeof requestIdleCallback === 'function')
      idle = requestIdleCallback(callback, { timeout: 2000 });
    else timer = window.setTimeout(callback, 200);
  };
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
  return () => {
    window.removeEventListener('load', schedule);
    if (idle) cancelIdleCallback(idle);
    window.clearTimeout(timer);
  };
}

/* ---- Face: expressions projected onto a round head ---------------- */

type RobotMood =
  | 'idle'
  | 'curious'
  | 'afraid'
  | 'happy'
  | 'surprised'
  | 'excited'
  | 'thinking'
  | 'wink'
  | 'sad'
  | 'angry'
  | 'bored'
  | 'sleepy'
  | 'waking';
type RobotGaze = {
  x: number;
  y: number;
};
type Vector = [number, number, number];
type Eye = {
  w: number;
  h: number;
  tilt: number;
  open: number;
};
type Face = {
  gaze: Vector;
  split: number;
  eyes: [Eye, Eye];
};

const pair = (w: number, h: number, tilt = 0, open = 1): [Eye, Eye] => [
  { w, h, tilt, open },
  { w, h, tilt: -tilt, open },
];

const FACES: Record<RobotMood, Face> = {
  idle: { gaze: [0, 0, 0], split: 15.46, eyes: pair(0.186, 0.412) },
  curious: { gaze: [0, 0, 0], split: 16.5, eyes: pair(0.22, 0.42, -4) },
  afraid: { gaze: [0, -12, 0], split: 20.5, eyes: pair(0.4, 0.6) },
  happy: { gaze: [5, 9, 0], split: 17, eyes: pair(0.27, 0.17, 14) },
  surprised: { gaze: [3, -3, 0], split: 19, eyes: pair(0.45, 0.47) },
  excited: { gaze: [6, -14, 0], split: 19.5, eyes: pair(0.4, 0.56, -10) },
  thinking: {
    gaze: [-14, 3, 8],
    split: 16.5,
    eyes: [
      { w: 0.2, h: 0.44, tilt: -18, open: 1 },
      { w: 0.28, h: 0.17, tilt: 14, open: 1 },
    ],
  },
  wink: {
    gaze: [4, 5, -4],
    split: 16,
    eyes: [
      { w: 0.21, h: 0.44, tilt: 0, open: 1 },
      { w: 0.35, h: 0.08, tilt: 0, open: 1 },
    ],
  },
  sad: { gaze: [3, -13, 0], split: 16, eyes: pair(0.22, 0.4, -28) },
  angry: { gaze: [3, 7, 0], split: 17, eyes: pair(0.34, 0.15, 30) },
  bored: { gaze: [-22, 2, 0], split: 16, eyes: pair(0.3, 0.12) },
  sleepy: { gaze: [6, -9, -3], split: 16, eyes: pair(0.2, 0.42, 0, 0.42) },
  waking: { gaze: [4, 5, -4], split: 16, eyes: pair(0.21, 0.44) },
};

function spin(u: Vector, v: Vector, degrees: number): [Vector, Vector] {
  const angle = (degrees * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s],
    [v[0] * c - u[0] * s, v[1] * c - u[1] * s, v[2] * c - u[2] * s],
  ];
}

/** Project two capsule eyes onto the visible surface of a circular face. */
function getRobotEyes(
  mood: RobotMood,
  gaze: RobotGaze | null,
  intensity = 1,
  motion?: RobotGaze & { roll: number },
) {
  let face = FACES[mood];
  if (mood === 'angry' && intensity < 1) {
    const amount = Math.max(0, intensity);
    const blend = (a: number, b: number) => a + (b - a) * amount;
    const blendEye = (eye: Eye, from: Eye): Eye => {
      return {
        w: blend(from.w, eye.w),
        h: blend(from.h, eye.h),
        tilt: blend(from.tilt, eye.tilt),
        open: blend(from.open, eye.open),
      };
    };
    face = {
      ...face,
      eyes: [
        blendEye(face.eyes[0], FACES.curious.eyes[0]),
        blendEye(face.eyes[1], FACES.curious.eyes[1]),
      ],
    };
  }
  const follow = ['idle', 'happy', 'curious', 'angry', 'afraid'].includes(mood)
    ? 1
    : 0.35;
  let forward: Vector = [0, 0, 1];
  let right: Vector = [1, 0, 0];
  let down: Vector = [0, 1, 0];
  [forward, right] = spin(
    forward,
    right,
    gaze ? face.gaze[0] * (1 - follow) + gaze.x * 45 * follow : face.gaze[0],
  );
  [down, forward] = spin(
    down,
    forward,
    gaze ? face.gaze[1] * (1 - follow) - gaze.y * 32 * follow : face.gaze[1],
  );
  [right, down] = spin(right, down, face.gaze[2]);

  if (motion) {
    const yaw = (motion.x * Math.PI) / 180;
    const pitch = (motion.y * Math.PI) / 180;
    const roll = (motion.roll * Math.PI) / 180;
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    // Turn in screen axes, then undo the parent roll before SVG applies it again.
    const turn = (v: Vector): Vector => {
      const x = v[0] * c - v[1] * s;
      const y = v[0] * s + v[1] * c;
      const turnedX = x * Math.cos(yaw) + v[2] * Math.sin(yaw);
      const turnedZ = v[2] * Math.cos(yaw) - x * Math.sin(yaw);
      const turnedY = y * Math.cos(pitch) + turnedZ * Math.sin(pitch);
      return [
        turnedX * c + turnedY * s,
        turnedY * c - turnedX * s,
        turnedZ * Math.cos(pitch) - y * Math.sin(pitch),
      ];
    };
    forward = turn(forward);
    right = turn(right);
    down = turn(down);
  }

  const project = (eye: Eye, side: -1 | 1) => {
    const [normal, tangent] = spin(forward, right, face.split * side);
    const angle = (eye.tilt * Math.PI) / 180;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const x = 120 + normal[0] * 100;
    const y = 120 + normal[1] * 100;
    const matrix = [
      tangent[0] * c + down[0] * s,
      (tangent[1] * c + down[1] * s) * eye.open,
      -tangent[0] * s + down[0] * c,
      (-tangent[1] * s + down[1] * c) * eye.open,
      x,
      y,
    ];
    return {
      matrix,
      x,
      y,
      width: eye.w * 120,
      height: eye.h * 120,
      transform: `matrix(${matrix.join(',')})`,
    };
  };
  return [project(face.eyes[0], -1), project(face.eyes[1], 1)] as const;
}

/* ---- Motion: easing, blinks, gestures and attention ---------------- */

type Pose = {
  roll: number;
  tilt: number;
  scale: number;
};
const POSE_KEYS = ['roll', 'tilt', 'scale'] as const;
const REST_POSE: Pose = {
  roll: 0,
  tilt: 0,
  scale: 1,
};
type HeadGesture = { kind: 'no' | 'yes'; started: number };
type EyeFrame = { matrix: number[]; width: number; height: number };

const BLINK_MS = 200;
const BLINK_EVERY_MS = 4200;
const BLINK_IDLE_MS = 180;
const SETTLED = 0.05;

/** Fraction of the remaining distance to cover this frame. */
function easing(dt: number, responseMs: number, immediate: boolean) {
  return immediate ? 1 : 1 - Math.exp(-dt / responseMs);
}

function easePose(pose: Pose, target: Pose, mix: number) {
  let moving = false;
  const next = { ...pose };
  for (const key of POSE_KEYS) {
    const delta = target[key] - pose[key];
    if (Math.abs(delta) > SETTLED) moving = true;
    next[key] = pose[key] + delta * mix;
  }
  return { pose: next, moving };
}

/**
 * Eyelid openness, 1 open to 0.06 shut. A mood change forces one blink; idle
 * desktop eyes also blink on a schedule, except while drowsy or guarding.
 */
function blinkLid({
  now,
  blinkStarted,
  lifeTime,
  immediate,
  touch,
  guarding,
  mood,
}: {
  now: number;
  blinkStarted: number;
  lifeTime: number;
  immediate: boolean;
  touch: boolean;
  guarding: boolean;
  mood: RobotMood;
}) {
  if (immediate || guarding) return 1;
  const forced = (now - blinkStarted) / BLINK_MS;
  if (forced >= 0 && forced < 1)
    return Math.max(0.06, Math.abs(forced * 2 - 1));
  const scheduled =
    ((lifeTime % BLINK_EVERY_MS) - (BLINK_EVERY_MS - BLINK_IDLE_MS)) /
    BLINK_IDLE_MS;
  if (!touch && mood !== 'waking' && mood !== 'sleepy' && scheduled >= 0)
    return Math.max(0.06, Math.abs(scheduled * 2 - 1));
  return 1;
}

/**
 * Life time until just inside the next scheduled blink, so a settled face can
 * sleep instead of drawing every frame until then. A face already past the
 * start of a blink waits for the following one.
 */
function untilScheduledBlink(lifeTime: number) {
  const phase = lifeTime % BLINK_EVERY_MS;
  const start = BLINK_EVERY_MS - BLINK_IDLE_MS;
  return (phase < start ? start - phase : BLINK_EVERY_MS - phase + start) + 1;
}

/** A head shake (no) or nod (yes) as a damped wave; `done` once it ends. */
function gestureWave(gesture: HeadGesture | null, now: number) {
  if (!gesture) return { no: 0, yes: 0, done: true };
  const progress =
    (now - gesture.started) / (gesture.kind === 'no' ? 680 : 800);
  if (progress >= 1) return { no: 0, yes: 0, done: true };
  const wave = Math.sin(progress * Math.PI * 4) * Math.sin(progress * Math.PI);
  return {
    no: gesture.kind === 'no' ? wave : 0,
    yes: gesture.kind === 'yes' ? wave : 0,
    done: false,
  };
}

/** Where a guarding eye looks, from the pointer in face coordinates (120, 120 centre). */
function guardGaze(local: { x: number; y: number }): RobotGaze {
  return {
    x: Math.max(
      -0.85,
      Math.min(0.85, Math.atan2(local.x - 120, 144) / (Math.PI / 4)),
    ),
    y: Math.max(
      -0.8,
      Math.min(0.8, Math.atan2(local.y - 120, 144) / (Math.PI / 5.625)),
    ),
  };
}

/** The emotion layer's offset, turned back by the parent roll so it moves along head axes. */
function emotionTransform({
  motionX,
  motionY,
  roll,
  parentRollDegrees,
}: {
  motionX: number;
  motionY: number;
  roll: number;
  parentRollDegrees: number;
}) {
  const parent = (parentRollDegrees * Math.PI) / 180;
  const x = motionX * Math.cos(parent) + motionY * Math.sin(parent);
  const y = motionY * Math.cos(parent) - motionX * Math.sin(parent);
  return `translate(${x} ${y}) rotate(${roll} 120 120)`;
}

function easeEye(
  eye: EyeFrame,
  target: EyeFrame,
  mix: number,
): { eye: EyeFrame; moving: boolean } {
  const moving =
    Math.abs(target.width - eye.width) > SETTLED ||
    Math.abs(target.height - eye.height) > SETTLED ||
    // Linear terms scale the eye; the last two translate it in SVG units.
    eye.matrix.some(
      (entry, i) =>
        Math.abs((target.matrix[i] ?? entry) - entry) >
        (i < 4 ? 0.002 : SETTLED),
    );
  return {
    eye: {
      matrix: eye.matrix.map(
        (entry, i) => entry + ((target.matrix[i] ?? entry) - entry) * mix,
      ),
      width: eye.width + (target.width - eye.width) * mix,
      height: eye.height + (target.height - eye.height) * mix,
    },
    moving,
  };
}

/** The eye matrix squashed vertically by the lid. */
function lidMatrix(matrix: readonly number[], lid: number) {
  return matrix.map((entry, i) => (i === 1 || i === 3 ? entry * lid : entry));
}

const TRACKING_RADIUS = 640;
const ANGRY_RADIUS = 260;
const AFRAID_RADIUS = 100;

/**
 * How the face answers a cursor `dx`/`dy` pixels from its centre, inside
 * TRACKING_RADIUS: curious far away, angry closer, afraid up close (the head
 * recoils). `direction` is the last unit vector towards the cursor, kept when
 * it sits on the centre; `depth` is how far behind the screen the eyes focus.
 */
function pointerAttention({
  dx,
  dy,
  direction,
  depth,
}: {
  dx: number;
  dy: number;
  direction: { x: number; y: number };
  depth: number;
}): {
  attention: Extract<RobotMood, 'curious' | 'angry' | 'afraid'>;
  intensity: number;
  look: RobotGaze;
  head: { x: number; y: number; roll: number };
} {
  const distance = Math.hypot(dx, dy);
  const edge = Math.min(1, (TRACKING_RADIUS - distance) / 100);
  let attention: 'curious' | 'angry' | 'afraid' = 'curious';
  let headX = direction.x * 12 * edge;
  let headY = direction.y * 9 * edge;
  let roll = direction.x * 18 * Math.min(1, distance / 400) * edge;
  let intensity = 1;
  if (distance < AFRAID_RADIUS) {
    attention = 'afraid';
    const retreat = 1 - distance / AFRAID_RADIUS;
    headX = -direction.x * 24 * retreat;
    headY = -direction.y * 18 * retreat;
    roll = -direction.x * 18 * retreat;
  } else if (distance < ANGRY_RADIUS) {
    attention = 'angry';
    intensity = (ANGRY_RADIUS - distance) / (ANGRY_RADIUS - AFRAID_RADIUS);
  }
  // Aim in the head's local coordinates, so recoiling never loses eye contact.
  const angle = (-roll * Math.PI) / 180;
  const localX =
    (dx - headX) * Math.cos(angle) - (dy - headY) * Math.sin(angle);
  const localY =
    (dx - headX) * Math.sin(angle) + (dy - headY) * Math.cos(angle);
  const look = {
    x:
      Math.max(
        -0.85,
        Math.min(0.85, Math.atan2(localX, depth) / (Math.PI / 4)),
      ) * edge,
    y:
      Math.max(
        -0.8,
        Math.min(0.8, Math.atan2(localY, depth) / (Math.PI / 5.625)),
      ) * edge,
  };
  return { attention, intensity, look, head: { x: headX, y: headY, roll } };
}

/**
 * Where the robot's attention is: on the pointer with a mood (curious, angry,
 * afraid), looking for it, or wondering where it went.
 */
type Attention =
  | 'searching'
  | 'wondering'
  | Extract<RobotMood, 'curious' | 'angry' | 'afraid'>;

// How long a mood holds before the face settles back; others hold SETTLE_MS.
const SETTLE_MS = 1800;
const HOLD_MS: Partial<Record<RobotMood, number>> = {
  excited: 2300,
  sleepy: 1600,
  waking: 500,
};

/**
 * After a reaction, how long until the face settles back to what its
 * attention calls for, or null when it already shows that.
 */
function settleDelay(mood: RobotMood, attention: Attention) {
  if (mood === attention || (mood === 'happy' && attention === 'searching'))
    return null;
  return HOLD_MS[mood] ?? SETTLE_MS;
}

/** The mood a reaction settles into: waking from sleep, else the pointer mood or happy. */
function settledMood(mood: RobotMood, attention: Attention): RobotMood {
  if (mood === 'sleepy') return 'waking';
  if (
    attention === 'curious' ||
    attention === 'angry' ||
    attention === 'afraid'
  )
    return attention;
  return 'happy';
}

/* ---- State shared by the behaviours, and the rest pose ---------------- */

// The face at rest, `getRobotEyes('happy', null)`: the first frame and the
// server HTML draw it, so hydrating never moves the eyes.
const REST_EYES: ReturnType<typeof getRobotEyes> = [
  {
    matrix: [
      0.9520864337785256, 0.1945650090978967, -0.22333025589445524,
      0.9694145602257894, 99.10621637495831, 105.04009770854941,
    ],
    x: 99.10621637495831,
    y: 105.04009770854941,
    width: 32.400000000000006,
    height: 20.400000000000002,
    transform:
      'matrix(0.9520864337785256,0.1945650090978967,-0.22333025589445524,0.9694145602257894,99.10621637495831,105.04009770854941)',
  },
  {
    matrix: [
      0.8966485344388644, -0.1945650090978967, 0.2376111415175378,
      0.9694145602257894, 157.35804479832547, 105.04009770854941,
    ],
    x: 157.35804479832547,
    y: 105.04009770854941,
    width: 32.400000000000006,
    height: 20.400000000000002,
    transform:
      'matrix(0.8966485344388644,-0.1945650090978967,0.2376111415175378,0.9694145602257894,157.35804479832547,105.04009770854941)',
  },
];

/** A press on the robot: where it started and what it became. */
type RobotPress = {
  id: number;
  x: number;
  y: number;
  moved: boolean;
  held: boolean;
};

/**
 * What the robot's behaviours share without re-rendering the face. The draw
 * loop (useRobotFace) reads it every frame; attention (useRobotAttention),
 * presses (useRobotPress) and mood changes (RobotAvatar) write it. One mutable
 * object, created once per robot and never replaced.
 */
type RobotState = {
  /** The page has loaded, the robot is on screen and the tab is visible. */
  active: boolean;
  mood: RobotMood;
  /** How strongly the mood shows (an angry face softens below 1). */
  intensity: number;
  /** Where attention is and how strongly, kept for the mood settle timer. */
  attention: Attention;
  attentionIntensity: number;
  gaze: RobotGaze | null;
  /** The pointer while it is near enough to track, in client pixels. */
  pointer: { x: number; y: number } | null;
  /** Until when a press or click reaction holds its mood over attention. */
  reactionUntil: number;
  press: RobotPress | null;
  headGesture: HeadGesture | null;
  blinkStarted: number;
  /** The eyes the draw loop eases towards. */
  targetEyes: ReturnType<typeof getRobotEyes>;
};

function createRobotState(): RobotState {
  return {
    active: false,
    mood: 'happy',
    intensity: 1,
    attention: 'searching',
    attentionIntensity: 1,
    gaze: null,
    pointer: null,
    reactionUntil: 0,
    press: null,
    headGesture: null,
    blinkStarted: -Infinity,
    targetEyes: REST_EYES,
  };
}

function setSvgAttribute(element: Element, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

/**
 * Draws the robot's face from `state` and the button's pose properties: eases
 * the head and eyes, blinks, shakes and guards an eye, then sleeps once the
 * face settles. Returns `queueDraw`, which wakes it for the next frame, and
 * `renderEyes`, which retargets the eyes after the mood, gaze or intensity
 * changes.
 */
function useRobotFace(
  buttonRef: RefObject<HTMLButtonElement | null>,
  eyeRefs: RefObject<Array<SVGGElement | null>>,
  stateRef: RefObject<RobotState>,
) {
  const drawRef = useRef<((time: number) => void) | null>(null);
  const frameRef = useRef(0);

  const queueDraw = () => {
    if (!frameRef.current && drawRef.current)
      frameRef.current = requestAnimationFrame(drawRef.current);
  };
  // The loop calls this through an Effect Event: it reads the latest refs,
  // but is not a reactive input that should restart the loop.
  const drawSoon = useEffectEvent(() => queueDraw());

  useEffect(() => {
    const button = buttonRef.current;
    const robot = stateRef.current;
    const svg = button?.querySelector('svg');
    const follow = svg?.querySelector('.riff-robot-follow');
    const head = svg?.querySelector('.riff-robot-head');
    const gaze = svg?.querySelector('.riff-robot-gaze');
    const emotion = svg?.querySelector<SVGGElement>('.riff-robot-emotion');
    if (!button || !svg || !follow || !head || !gaze || !emotion) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const capsules = eyeRefs.current.map((eye) => eye?.querySelector('rect'));
    let eyes: EyeFrame[] = REST_EYES.map((eye) => ({
      matrix: [...eye.matrix],
      width: eye.width,
      height: eye.height,
    }));
    let pose = REST_POSE;
    let unitsPerPixel = 240 / Math.max(1, button.clientWidth);
    let lastTime = performance.now();
    let lifeTime = 0;
    let nextRefusalAt = 0;
    let droop = 0;
    let guardedEye: number | null = null;
    let avoidDirection = 0;
    let avoidRoll = 0;
    let restTimer = 0;
    // A settled desktop face sleeps between draws; its life time keeps
    // counting through the sleep so scheduled blinks stay on time.
    let asleep = false;
    const value = (name: string) =>
      Number.parseFloat(button.style.getPropertyValue(`--robot-${name}`)) || 0;
    const restBlink = () => {
      restTimer = 0;
      if (!robot.active) return;
      robot.blinkStarted = performance.now();
      drawSoon();
    };

    // Native SVG attributes repaint the vectors; CSS transform layers resample the eyes.
    drawRef.current = (now) => {
      frameRef.current = 0;
      window.clearTimeout(restTimer);
      // Touch devices keep idle motion at 30fps without the desktop cursor work.
      if (
        robot.active &&
        !reducedMotion.matches &&
        !finePointer.matches &&
        now - lastTime < 1000 / 30 - 1
      ) {
        drawSoon();
        return;
      }
      const elapsed = Math.max(0, now - lastTime);
      const slept = asleep;
      asleep = false;
      const dt = Math.min(64, elapsed);
      lastTime = now;
      const immediate = reducedMotion.matches || !robot.active;
      const cautious =
        button.dataset.searching === 'true' || robot.attention === 'curious';
      const pressed = button.dataset.pressed === 'true';
      // Touch devices rest sooner, so the loop can stop once the face settles.
      const touch = !finePointer.matches;
      let moving = pressed;
      const { pointer } = robot;
      let nextGuard: number | null = null;
      if (
        pointer &&
        !immediate &&
        !pressed &&
        now > robot.reactionUntil &&
        robot.mood === 'afraid'
      ) {
        const centers = eyeRefs.current.map((eye) => eye?.getScreenCTM());
        const distances = centers.map((center) =>
          center
            ? Math.hypot(pointer.x - center.e, pointer.y - center.f) *
              unitsPerPixel
            : Infinity,
        );
        const distance = (eye: number) => distances[eye] ?? Infinity;
        const nearest = distance(0) <= distance(1) ? 0 : 1;
        // A wider release zone keeps the eyelid steady while the head dodges.
        if (
          guardedEye !== null &&
          distance(guardedEye) < 64 &&
          distance(guardedEye) < distance(1 - guardedEye) + 14
        )
          nextGuard = guardedEye;
        else if (distance(nearest) < 42) nextGuard = nearest;
        if (nextGuard !== null && nextGuard !== guardedEye) {
          const center = centers[nextGuard];
          const matrix = emotion.getScreenCTM();
          if (center && matrix) {
            const origin = new DOMPoint(120, 120).matrixTransform(matrix);
            avoidDirection =
              Math.sign(
                -(center.f - origin.y) * (center.e - pointer.x) +
                  (center.e - origin.x) * (center.f - pointer.y),
              ) || (nextGuard === 0 ? -1 : 1);
          }
        }
      }
      guardedEye = nextGuard;
      let response = cautious ? 150 : 75;
      if (pressed) response = 30;
      const mix = easing(dt, response, immediate);
      if (!immediate) lifeTime += slept ? elapsed : dt;
      const lid = blinkLid({
        now,
        blinkStarted: robot.blinkStarted,
        lifeTime,
        immediate,
        touch,
        guarding: guardedEye !== null,
        mood: robot.mood,
      });
      const targetPose = {
        roll: reducedMotion.matches ? 0 : value('roll'),
        tilt: reducedMotion.matches ? 0 : value('tilt'),
        scale: pressed && !reducedMotion.matches ? 0.96 : 1,
      };
      const { pose: easedPose, moving: poseMoving } = easePose(
        pose,
        targetPose,
        mix,
      );
      pose = easedPose;
      if (poseMoving) moving = true;
      if (lid < 1) moving = true;
      // The robot stays in place: it turns, tilts and presses, but its head
      // never shifts towards the pointer, drifts or follows a drag.
      setSvgAttribute(follow, 'transform', `rotate(${pose.roll} 120 120)`);
      setSvgAttribute(
        head,
        'transform',
        `rotate(${pose.tilt} 120 120) translate(120 120) scale(${pose.scale}) translate(-120 -120)`,
      );
      const waking = (now - robot.blinkStarted) / 480;
      const shake =
        !immediate && robot.mood === 'waking' && waking >= 0 && waking < 1
          ? Math.sin(waking * Math.PI * 6) * (1 - waking)
          : 0;
      const afraid =
        robot.attention === 'afraid' &&
        robot.mood === 'afraid' &&
        guardedEye === null;
      if (immediate || pressed || guardedEye !== null) {
        robot.headGesture = null;
        nextRefusalAt = 0;
      } else if (afraid) {
        if (robot.headGesture?.kind === 'yes') robot.headGesture = null;
        if (!nextRefusalAt) nextRefusalAt = now + 1200;
        if (now >= nextRefusalAt) {
          robot.headGesture = { kind: 'no', started: now };
          nextRefusalAt = now + 6000 + Math.random() * 4000;
        }
      } else {
        nextRefusalAt = 0;
        if (robot.headGesture?.kind === 'no') robot.headGesture = null;
      }
      const gesture = robot.headGesture;
      const { no, yes, done } = gestureWave(gesture, now);
      if (done) robot.headGesture = null;
      const droopTarget = !immediate && robot.mood === 'sleepy' ? 1 : 0;
      droop = immediate
        ? 0
        : droop + (droopTarget - droop) * (1 - Math.exp(-dt / 450));
      const avoidTarget = guardedEye === null ? 0 : avoidDirection * 7;
      avoidRoll += (avoidTarget - avoidRoll) * mix;
      if (
        shake !== 0 ||
        robot.headGesture ||
        Math.abs(droopTarget - droop) > 0.005 ||
        Math.abs(avoidTarget - avoidRoll) > 0.05
      )
        moving = true;
      const emotionRoll = shake * 8 + droop * 3 + avoidRoll;
      setSvgAttribute(
        emotion,
        'transform',
        emotionTransform({
          motionX: no * 4 + shake * 3,
          motionY: yes * 2 + droop * 7,
          roll: emotionRoll,
          parentRollDegrees: pose.roll + pose.tilt,
        }),
      );
      setSvgAttribute(gaze, 'transform', `translate(${shake * 2} 0)`);
      let targets = robot.targetEyes;
      if (guardedEye !== null && pointer) {
        const matrix = emotion.getScreenCTM();
        if (matrix) {
          const local = new DOMPoint(pointer.x, pointer.y).matrixTransform(
            matrix.inverse(),
          );
          targets = getRobotEyes('afraid', guardGaze(local));
        }
      } else if (gesture) {
        targets = getRobotEyes(robot.mood, robot.gaze, robot.intensity, {
          x: no * 22,
          y: yes * 9,
          roll: pose.roll + pose.tilt + emotionRoll,
        });
      }
      eyes = eyes.map((current, index) => {
        const target = at(targets, index);
        const next = easeEye(
          current,
          {
            matrix: target.matrix,
            width: target.width,
            // A guarded eye squeezes shut.
            height: guardedEye === index ? 5 : target.height,
          },
          mix,
        );
        if (next.moving) moving = true;
        const { eye } = next;
        const matrix = lidMatrix(eye.matrix, lid);
        const group = eyeRefs.current[index];
        const capsule = capsules[index];
        if (group)
          setSvgAttribute(
            group,
            'transform',
            `matrix(${matrix.map((n) => n.toFixed(5)).join(' ')})`,
          );
        if (capsule) {
          setSvgAttribute(capsule, 'x', (-eye.width / 2).toFixed(3));
          setSvgAttribute(capsule, 'y', (-eye.height / 2).toFixed(3));
          setSvgAttribute(capsule, 'width', eye.width.toFixed(3));
          setSvgAttribute(capsule, 'height', eye.height.toFixed(3));
          setSvgAttribute(
            capsule,
            'rx',
            (Math.min(eye.width, eye.height) / 2).toFixed(3),
          );
        }
        return eye;
      });
      if (immediate) return;
      if (moving) drawSoon();
      else if (touch) restTimer = window.setTimeout(restBlink, 4000);
      else {
        // Nothing moves until the next scheduled blink, refusal shake or
        // the end of a reaction (which lets a guarded eye close); input and
        // mood changes wake the face sooner through drawSoon.
        let wake = untilScheduledBlink(lifeTime);
        for (const at of [nextRefusalAt, robot.reactionUntil])
          if (at > now) wake = Math.min(wake, at - now);
        asleep = true;
        restTimer = window.setTimeout(drawSoon, wake);
      }
    };
    const resize = new ResizeObserver(([entry]) => {
      if (!entry) return;
      unitsPerPixel = 240 / Math.max(1, entry.contentRect.width);
      drawSoon();
    });
    resize.observe(button);
    reducedMotion.addEventListener('change', drawSoon);
    drawSoon();
    return () => {
      resize.disconnect();
      window.clearTimeout(restTimer);
      reducedMotion.removeEventListener('change', drawSoon);
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      drawRef.current = null;
    };
  }, [buttonRef, eyeRefs, stateRef]);

  return {
    queueDraw,
    renderEyes: () => {
      const robot = stateRef.current;
      robot.targetEyes = getRobotEyes(robot.mood, robot.gaze, robot.intensity);
      queueDraw();
    },
  };
}

const DROWSY_AFTER_MS = 45_000;
const IDLE_REACTIONS = [
  'happy',
  'wink',
  'thinking',
  'excited',
  'bored',
] as const;

type AttentionActions = {
  setMood: (mood: RobotMood) => void;
  /** Retargets the eyes after the gaze changes (useRobotFace). */
  refreshEyes: () => void;
  /** Ends a press in progress (useRobotPress). */
  releasePress: () => void;
  /** Wakes the draw loop (useRobotFace). */
  drawSoon: () => void;
};

/**
 * Where the robot looks and how it feels about it: it runs only while the
 * page has loaded, the robot is on screen and the tab is visible
 * (`stateRef.current.active`). A fine pointer nearby is followed, feared up close and
 * nodded off when it retreats; otherwise the robot searches around, pauses to
 * think, emotes now and then and grows drowsy without activity.
 */
function useRobotAttention(
  buttonRef: RefObject<HTMLButtonElement | null>,
  stateRef: RefObject<RobotState>,
  actions: AttentionActions,
) {
  // Effect Events read the latest actions without restarting the listeners.
  const changeMood = useEffectEvent((mood: RobotMood) => actions.setMood(mood));
  const refreshEyes = useEffectEvent(() => actions.refreshEyes());
  const releaseGesture = useEffectEvent(() => actions.releasePress());
  const drawSoon = useEffectEvent(() => actions.drawSoon());

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;
    const robot = stateRef.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    let visible = true;
    let started = false;
    let pointerInside = true;
    let frame = 0;
    let drowsyTimer = 0;
    let searchTimer = 0;
    let pointerNearby = false;
    let lastDirection = { x: 1, y: 0 };
    let latestLook = { x: 0, y: 0 };
    let latestRoll = 0;
    let lastPointerAt = 0;
    let retreatPending = false;
    let lastNodAt = -Infinity;
    let looksUntilPause = 3 + Math.floor(Math.random() * 3);
    let lastDrowsy = performance.now();
    let emoteTimer = 0;
    let lastActivity = performance.now();

    const resetLook = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      button.dataset.tracking = 'false';
      button.dataset.searching = 'false';
      robot.attention = 'searching';
      robot.gaze = null;
      robot.pointer = null;
      refreshEyes();
      button.style.removeProperty('--robot-roll');
    };
    const lookAt = (x: number, y: number, roll?: number) => {
      robot.gaze = { x, y };
      refreshEyes();
      button.style.setProperty('--robot-roll', `${roll ?? x * 14}deg`);
    };
    const scheduleSearch = (delay?: number) => {
      const wait = delay ?? 2200 + Math.random() * 1800;
      window.clearTimeout(searchTimer);
      if (!robot.active || reducedMotion.matches) return;
      searchTimer = window.setTimeout(() => {
        if (
          !robot.press &&
          button.dataset.mood !== 'sleepy' &&
          button.dataset.mood !== 'waking' &&
          robot.attention !== 'afraid'
        ) {
          const angle = Math.random() * Math.PI * 2;
          if (pointerNearby) {
            if (performance.now() - lastPointerAt > 3000)
              lookAt(
                latestLook.x + Math.cos(angle) * 0.08,
                latestLook.y + Math.sin(angle) * 0.08,
                latestRoll,
              );
          } else {
            if (performance.now() < robot.reactionUntil) {
              scheduleSearch();
              return;
            }
            looksUntilPause -= 1;
            if (looksUntilPause <= 0) {
              looksUntilPause = 3 + Math.floor(Math.random() * 3);
              button.dataset.searching = 'false';
              robot.attention = 'wondering';
              changeMood('thinking');
              scheduleSearch(3200 + Math.random() * 2000);
              return;
            }
            const reach = 0.5 + Math.random() * 0.3;
            button.dataset.searching = 'true';
            robot.attention = 'searching';
            lookAt(Math.cos(angle) * reach, Math.sin(angle) * reach);
            changeMood('happy');
          }
        }
        scheduleSearch();
      }, wait);
    };
    const checkDrowsiness = () => {
      window.clearTimeout(drowsyTimer);
      if (!robot.active || reducedMotion.matches) return;
      const remaining =
        DROWSY_AFTER_MS -
        (performance.now() - Math.max(lastActivity, lastDrowsy));
      if (
        remaining <= 0 &&
        !robot.press &&
        !pointerNearby &&
        button.dataset.mood === 'happy'
      ) {
        lastDrowsy = performance.now();
        changeMood('sleepy');
        drowsyTimer = window.setTimeout(checkDrowsiness, DROWSY_AFTER_MS);
      } else
        drowsyTimer = window.setTimeout(
          checkDrowsiness,
          Math.max(remaining, 1000),
        );
    };
    const scheduleEmote = () => {
      window.clearTimeout(emoteTimer);
      if (!robot.active || reducedMotion.matches) return;
      emoteTimer = window.setTimeout(
        () => {
          if (
            robot.active &&
            !robot.press &&
            button.dataset.mood === 'happy' &&
            !pointerNearby &&
            performance.now() - lastActivity > 3000
          ) {
            changeMood(
              at(
                IDLE_REACTIONS,
                Math.floor(Math.random() * IDLE_REACTIONS.length),
              ),
            );
          }
          scheduleEmote();
        },
        8000 + Math.random() * 6000,
      );
    };
    const noteActivity = () => {
      lastActivity = performance.now();
      if (robot.active && button.dataset.mood === 'sleepy')
        changeMood('waking');
    };
    const updateActivity = () => {
      const wasActive = robot.active;
      robot.active = started && visible && !document.hidden;
      button.dataset.paused = String(!robot.active);
      if (!robot.active) {
        pointerNearby = false;
        retreatPending = false;
        resetLook();
        releaseGesture();
        window.clearTimeout(drowsyTimer);
        window.clearTimeout(searchTimer);
        window.clearTimeout(emoteTimer);
      } else if (!wasActive) {
        changeMood('happy');
        noteActivity();
        checkDrowsiness();
        scheduleSearch(600);
        scheduleEmote();
        drawSoon();
      }
    };
    const enterWindow = () => {
      pointerInside = true;
      updateActivity();
      noteActivity();
    };
    const leaveWindow = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointerInside = false;
      pointerNearby = false;
      retreatPending = false;
      resetLook();
      if (performance.now() > robot.reactionUntil) changeMood('happy');
      releaseGesture();
      noteActivity();
      scheduleSearch(400);
    };
    const followPointer = (event: PointerEvent) => {
      noteActivity();
      if (
        !robot.active ||
        !pointerInside ||
        reducedMotion.matches ||
        robot.press ||
        event.pointerType === 'touch'
      )
        return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = button.getBoundingClientRect();
        const dx = event.clientX - rect.x - rect.width / 2;
        const dy = event.clientY - rect.y - rect.height / 2;
        const distance = Math.hypot(dx, dy);
        lastPointerAt = performance.now();
        if (distance < AFRAID_RADIUS) retreatPending = true;
        else if (retreatPending && distance > AFRAID_RADIUS + 60) {
          retreatPending = false;
          if (
            lastPointerAt - lastNodAt > 8000 &&
            lastPointerAt > robot.reactionUntil
          ) {
            robot.headGesture = { kind: 'yes', started: lastPointerAt };
            lastNodAt = lastPointerAt;
          }
        }
        if (distance >= TRACKING_RADIUS) {
          if (pointerNearby) {
            pointerNearby = false;
            resetLook();
            if (performance.now() > robot.reactionUntil) changeMood('happy');
            scheduleSearch(400);
          }
          return;
        }
        pointerNearby = true;
        robot.pointer = { x: event.clientX, y: event.clientY };
        button.dataset.searching = 'false';
        button.dataset.tracking = 'true';
        if (distance > 4)
          lastDirection = { x: dx / distance, y: dy / distance };
        const { attention, intensity, look, head } = pointerAttention({
          dx,
          dy,
          direction: lastDirection,
          depth: rect.width * 0.6,
        });
        latestLook = look;
        latestRoll = head.roll;
        robot.attention = attention;
        robot.attentionIntensity = intensity;
        if (performance.now() > robot.reactionUntil) {
          robot.intensity = intensity;
          if (robot.mood !== attention) changeMood(attention);
        }
        lookAt(look.x, look.y, head.roll);
        scheduleSearch(3500);
      });
    };
    const motionChanged = () => {
      pointerNearby = false;
      resetLook();
      scheduleSearch(600);
      checkDrowsiness();
      scheduleEmote();
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      visible = entry.isIntersecting;
      updateActivity();
    });
    observer.observe(button);
    updateActivity();
    const cancelStart = afterPageLoad(() => {
      started = true;
      updateActivity();
    });
    const updatePointerListeners = () => {
      window.removeEventListener('pointermove', followPointer);
      document.documentElement.removeEventListener('pointerenter', enterWindow);
      document.documentElement.removeEventListener('pointerleave', leaveWindow);
      if (finePointer.matches) {
        window.addEventListener('pointermove', followPointer, {
          passive: true,
        });
        document.documentElement.addEventListener('pointerenter', enterWindow);
        document.documentElement.addEventListener('pointerleave', leaveWindow);
      } else {
        pointerNearby = false;
        resetLook();
      }
    };
    updatePointerListeners();
    finePointer.addEventListener('change', updatePointerListeners);
    window.addEventListener('pointerdown', noteActivity, { passive: true });
    window.addEventListener('keydown', noteActivity);
    window.addEventListener('scroll', noteActivity, { passive: true });
    window.addEventListener('focus', updateActivity);
    window.addEventListener('blur', updateActivity);
    document.addEventListener('visibilitychange', updateActivity);
    reducedMotion.addEventListener('change', motionChanged);
    return () => {
      robot.active = false;
      cancelStart();
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(drowsyTimer);
      window.clearTimeout(searchTimer);
      window.clearTimeout(emoteTimer);
      finePointer.removeEventListener('change', updatePointerListeners);
      window.removeEventListener('pointermove', followPointer);
      window.removeEventListener('pointerdown', noteActivity);
      window.removeEventListener('keydown', noteActivity);
      window.removeEventListener('scroll', noteActivity);
      window.removeEventListener('focus', updateActivity);
      window.removeEventListener('blur', updateActivity);
      document.removeEventListener('visibilitychange', updateActivity);
      document.documentElement.removeEventListener('pointerenter', enterWindow);
      document.documentElement.removeEventListener('pointerleave', leaveWindow);
      reducedMotion.removeEventListener('change', motionChanged);
    };
  }, [buttonRef, stateRef]);
}

const REACTIONS = [
  'happy',
  'surprised',
  'excited',
  'thinking',
  'wink',
  'sad',
  'angry',
  'bored',
] as const;

/**
 * Presses on the robot: a click or Enter cycles its reactions, holding makes
 * it angry, and dragging surprises it and tilts it towards the pointer
 * (`--robot-drag-*` on the button, which the draw loop reads). A drag or hold
 * does not also click. Returns the button's handlers, whether it is pressed,
 * and `release`, which ends a press from outside.
 */
function useRobotPress(
  buttonRef: RefObject<HTMLButtonElement | null>,
  stateRef: RefObject<RobotState>,
  {
    setMood,
    queueDraw,
  }: { setMood: (mood: RobotMood) => void; queueDraw: () => void },
) {
  const [pressed, setPressed] = useState(false);
  const holdTimerRef = useRef<number | undefined>(undefined);
  const suppressClickRef = useRef(false);
  const reactionIndexRef = useRef(1);

  useEffect(() => () => window.clearTimeout(holdTimerRef.current), []);

  const release = () => {
    window.clearTimeout(holdTimerRef.current);
    stateRef.current.press = null;
    setPressed(false);
    buttonRef.current?.style.removeProperty('--robot-tilt');
    queueDraw();
  };

  const startPress = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const robot = stateRef.current;
    if (!event.isPrimary || event.button !== 0) return;
    suppressClickRef.current = false;
    robot.reactionUntil = performance.now() + 2500;
    robot.intensity = 1;
    robot.press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      held: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setPressed(true);
    queueDraw();
    holdTimerRef.current = window.setTimeout(() => {
      if (!robot.press) return;
      robot.press.held = true;
      setMood('angry');
    }, 450);
  };

  const drag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const robot = stateRef.current;
    const gesture = robot.press;
    if (gesture?.id !== event.pointerId) return;
    const x = event.clientX - gesture.x;
    const y = event.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(x, y) > 6) {
      gesture.moved = true;
      window.clearTimeout(holdTimerRef.current);
      setMood('surprised');
    }
    if (!gesture.moved) return;
    event.currentTarget.style.setProperty(
      '--robot-tilt',
      `${Math.max(-12, Math.min(12, x * 0.2))}deg`,
    );
    queueDraw();
  };

  const endPress = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const robot = stateRef.current;
    const gesture = robot.press;
    if (gesture?.id !== event.pointerId) return;
    suppressClickRef.current = gesture.moved || gesture.held;
    robot.reactionUntil = performance.now() + 1800;
    release();
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };

  return {
    pressed,
    release,
    handlers: {
      onPointerDown: startPress,
      onPointerMove: drag,
      onPointerUp: endPress,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onClick: (event: { detail: number }) => {
        const robot = stateRef.current;
        if (event.detail === 0 || !suppressClickRef.current) {
          robot.reactionUntil = performance.now() + 2200;
          robot.intensity = 1;
          // Oxc 0.152 evaluates an embedded postfix increment as a prefix increment.
          setMood(at(REACTIONS, reactionIndexRef.current % REACTIONS.length));
          reactionIndexRef.current += 1;
        }
        suppressClickRef.current = false;
      },
    },
  };
}

/* ---- The component ---------------------------------------------------- */

function RobotSvg({
  id,
  eyeRef,
}: {
  id: string;
  eyeRef: (index: number, node: SVGGElement | null) => void;
}) {
  return (
    <svg viewBox="0 0 240 240" aria-hidden="true" focusable="false">
      <defs>
        <circle id={`${id}-head`} cx="120" cy="120" r="112" />
        <clipPath id={`${id}-clip`}>
          <use href={`#${id}-head`} transform="translate(7.2 7.2) scale(.94)" />
        </clipPath>
      </defs>
      <g className="riff-robot-follow">
        <g className="riff-robot-head">
          <g className="riff-robot-emotion">
            <use
              className="riff-robot-shell"
              href={`#${id}-head`}
              transform="translate(7.2 7.2) scale(.94)"
            />
            <g clipPath={`url(#${id}-clip)`}>
              <g className="riff-robot-gaze">
                {REST_EYES.map((eye, index) => (
                  <g key={eye.x}>
                    <g
                      ref={(node) => eyeRef(index, node)}
                      transform={eye.transform}
                    >
                      <rect
                        className="riff-robot-eye"
                        x={-eye.width / 2}
                        y={-eye.height / 2}
                        width={eye.width}
                        height={eye.height}
                        rx={Math.min(eye.width, eye.height) / 2}
                      />
                    </g>
                  </g>
                ))}
              </g>
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}

/**
 * A robot face that watches a nearby pointer: curious from afar, cross up
 * close, and afraid when the pointer is on top of it. Left alone it looks
 * around, pulls faces and dozes off. Click or press Enter to cycle its
 * expressions, hold to anger it, drag to tilt it. Reduced motion keeps it
 * still.
 */
export function RobotAvatar({
  label = 'Play with the robot',
}: {
  /** The button's name; the current expression is added to it. */
  label?: string;
}) {
  const [mood, setMood] = useState<RobotMood>('happy');
  const buttonRef = useRef<HTMLButtonElement>(null);
  const eyeRefs = useRef<Array<SVGGElement | null>>([]);
  const stateRef = useRef(createRobotState());
  const id = useId().replace(/[^\w-]/g, '');
  const helpId = `${id}-help`;
  const face = useRobotFace(buttonRef, eyeRefs, stateRef);
  const press = useRobotPress(buttonRef, stateRef, {
    setMood,
    queueDraw: face.queueDraw,
  });
  const { pressed } = press;

  const refreshEyes = useEffectEvent(() => face.renderEyes());
  useEffect(() => {
    const robot = stateRef.current;
    if (robot.mood !== mood) robot.blinkStarted = performance.now();
    robot.mood = mood;
    refreshEyes();
  }, [mood]);

  useEffect(() => {
    if (pressed) return;
    const robot = stateRef.current;
    const delay = settleDelay(mood, robot.attention);
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      if (!robot.active) return;
      const next = settledMood(mood, robot.attention);
      robot.intensity = next === 'angry' ? robot.attentionIntensity : 1;
      setMood(next);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [mood, pressed]);

  useRobotAttention(buttonRef, stateRef, {
    setMood,
    refreshEyes: face.renderEyes,
    releasePress: press.release,
    drawSoon: face.queueDraw,
  });

  return (
    <div className="riff-robot">
      <button
        ref={buttonRef}
        type="button"
        className="riff-robot-button"
        data-mood={mood}
        data-pressed={pressed}
        aria-label={`${label}. Expression: ${mood}.`}
        aria-describedby={helpId}
        {...press.handlers}
      >
        <RobotSvg
          id={id}
          eyeRef={(index, node) => {
            eyeRefs.current[index] = node;
          }}
        />
      </button>
      <span id={helpId} className="riff-robot-help">
        Press to change its expression. You can also hold or drag it.
      </span>
    </div>
  );
}
```

#### 2. Copy its styles

Save this beside it as `robot-avatar.css`:

```css
/* Host roles first, system colours after: the component reads your theme
   when it has these properties and stays legible when it does not. */
@layer components {
  /* Set --riff-robot-size to place it; 7.25rem by default. */
  .riff-robot {
    position: relative;
    width: var(--riff-robot-size, 7.25rem);
    height: var(--riff-robot-size, 7.25rem);
    flex-shrink: 0;
  }
  .riff-robot-button {
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 50%;
    padding: 0;
    background: transparent;
    cursor: grab;
    touch-action: pan-y;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    &:focus-visible {
      outline: 2px solid var(--color-ring, Highlight);
      outline-offset: 4px;
    }
    &[data-pressed='true'] {
      cursor: grabbing;
    }
    & svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
  }
  .riff-robot-shell {
    fill: var(--color-primary, CanvasText);
  }
  .riff-robot-eye {
    fill: var(--color-primary-foreground, Canvas);
  }
  .riff-robot-shell,
  .riff-robot-eye {
    transition: fill 300ms ease;
  }
  .riff-robot-help {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) {
    .riff-robot-shell,
    .riff-robot-eye {
      transition: none;
    }
  }
  @media (forced-colors: active) {
    .riff-robot-shell {
      fill: CanvasText;
    }
    .riff-robot-eye {
      fill: Canvas;
    }
  }
}
```

## Usage

```tsx
import { RobotAvatar } from '@/components/ui/robot-avatar';

<div style={{ '--riff-robot-size': '9rem' }}>
  <RobotAvatar />
</div>;
```

Move the pointer near it, press it, hold it or drag it. It colours itself with `--color-primary` and `--color-primary-foreground`; set `--riff-robot-size` to resize it. It starts after the page loads, pauses off screen and in background tabs, and stays still with reduced motion.

## Props

| Prop    | Type     | Default                 | Description        |
| ------- | -------- | ----------------------- | ------------------ |
| `label` | `string` | `'Play with the robot'` | The button’s name. |
