import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { PixelBubble } from "@/components/landing/PixelBubble";
import { PRESS, PRESS_TRANSITION, rise } from "@/lib/motion";
import { savePendingRoomName } from "@/lib/pendingRoom";

interface HeroProps {
  onGetStarted?: () => void;
}

/** The white note on the bubble is the real form: name the room, create it. */
function RoomNote({ onGetStarted }: HeroProps) {
  const [name, setName] = useState("");
  const reduceMotion = useReducedMotion();

  return (
    <div className="note-anchor">
      <form
        className="note"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) savePendingRoomName(name.trim());
          onGetStarted?.();
        }}
      >
        <label htmlFor="room-name">Name your room</label>
        <div className="note__row">
          <input
            id="room-name"
            value={name}
            maxLength={80}
            placeholder="Saturday football"
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
          <motion.button
            type="submit"
            className="note__go"
            initial="rest"
            whileHover="hover"
            whileTap={reduceMotion ? undefined : PRESS}
            variants={{ rest: { backgroundColor: "#1435e2" }, hover: { backgroundColor: "#0f2bc0" } }}
            transition={PRESS_TRANSITION}
          >
            Create
            <motion.svg
              viewBox="0 0 16 16"
              aria-hidden
              variants={{ rest: { x: 0 }, hover: { x: reduceMotion ? 0 : 2 } }}
              transition={PRESS_TRANSITION}
            >
              <path d="M3 8h10M9 4l4 4-4 4" />
            </motion.svg>
          </motion.button>
        </div>
      </form>
    </div>
  );
}

export function Hero({ onGetStarted }: HeroProps) {
  return (
    <section className="hero">
      <motion.h1 className="hero__title" {...rise()}>
        Temporary group chat.
      </motion.h1>
      <motion.div className="hero__art" {...rise(0.08)}>
        <PixelBubble />
        <RoomNote onGetStarted={onGetStarted} />
      </motion.div>
      <motion.div className="hero__facts" {...rise(0.14)}>
        <p>Built for the conversation, not to record it.</p>
      </motion.div>
    </section>
  );
}
