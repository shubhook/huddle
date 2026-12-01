import { motion } from "motion/react";
import { useState } from "react";

import { PixelBubble } from "@/components/landing/PixelBubble";
import { EASE_OUT, PRESS, PRESS_TRANSITION, rise } from "@/lib/motion";
import { savePendingRoomName } from "@/lib/pendingRoom";

interface HeroProps {
  onGetStarted?: () => void;
}

/** The white note on the bubble is the real form: name the room, create it. */
function RoomNote({ onGetStarted }: HeroProps) {
  const [name, setName] = useState("");
  const [focused, setFocused] = useState(false);

  return (
    <motion.form
      className="note"
      // Tilted like a note pinned to the bubble; straightens while typing.
      initial={false}
      animate={{ rotate: focused ? 0 : -2 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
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
          whileTap={PRESS}
          variants={{ rest: { backgroundColor: "#1435e2" }, hover: { backgroundColor: "#0f2bc0" } }}
          transition={PRESS_TRANSITION}
        >
          Create
          <motion.svg
            viewBox="0 0 16 16"
            aria-hidden
            variants={{ rest: { x: 0 }, hover: { x: 2 } }}
            transition={PRESS_TRANSITION}
          >
            <path d="M3 8h10M9 4l4 4-4 4" />
          </motion.svg>
        </motion.button>
      </div>
    </motion.form>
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
