import { motion, type HTMLMotionProps } from "motion/react";

import { PRESS, PRESS_TRANSITION } from "@/lib/motion";

/** A button that scales down slightly while pressed. */
export function PressButton(props: HTMLMotionProps<"button">) {
  return <motion.button whileTap={PRESS} transition={PRESS_TRANSITION} {...props} />;
}
