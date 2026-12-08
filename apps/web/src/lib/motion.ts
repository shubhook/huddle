// Shared Motion settings for the landing and account screens, so every
// animation uses the same curves and timings.

/** Strong ease-out: things entering or responding to a press. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** Ease-in-out: things moving from one place on screen to another. */
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;

/** Press feedback for buttons. */
export const PRESS = { scale: 0.97 } as const;
export const PRESS_TRANSITION = { duration: 0.16, ease: EASE_OUT } as const;

/** Entrance: a short fade and rise. Pass a delay to stagger. Long enough for the landing hero. */
export function rise(delay = 0) {
  return {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, ease: EASE_OUT, delay },
  } as const;
}

/** Entrance for a working screen such as a sign-in card: in and ready to type well under 300ms. */
export const RISE_UI = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.24, ease: EASE_OUT },
} as const;
