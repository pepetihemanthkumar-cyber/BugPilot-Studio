"use client";

import { motion, type TargetAndTransition } from "framer-motion";

export type PikachuState =
  | "sitting"
  | "jumping"
  | "thinking"
  | "celebrate"
  | "error";

interface PikachuMascotProps {
  state: PikachuState;
  size?: number;
}

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function getPikachuAnimation(state: PikachuState): TargetAndTransition {
  switch (state) {
    case "sitting":
      return {
        y: [0, -1, 0],
        scaleX: [1, 1.015, 1],
        scaleY: [1, 0.985, 1],
        rotate: 0,
        opacity: 1,
        transition: { duration: 2.8, repeat: Infinity, ease: "easeInOut" },
      };
    case "jumping":
      return {
        y: [0, 2.5, -14, -16, 2, -5, 0],
        scaleX: [1, 1.1, 0.93, 0.95, 1.08, 0.98, 1],
        scaleY: [1, 0.9, 1.09, 1.05, 0.92, 1.02, 1],
        rotate: [0, -2, -3, 3, 0, 0, 0],
        opacity: 1,
        transition: {
          duration: 0.85,
          repeat: Infinity,
          times: [0, 0.14, 0.38, 0.54, 0.74, 0.88, 1],
          ease: OBSIDIAN_EASE,
        },
      };
    case "thinking":
      return {
        y: [0, -2.5, 0],
        scaleX: 1,
        scaleY: 1,
        rotate: [-3, 3, -3],
        opacity: 1,
        transition: { duration: 1.0, repeat: Infinity, ease: "easeInOut" },
      };
    case "celebrate":
      return {
        y: [0, -13, 0, -7, 0],
        scaleX: [1, 0.94, 1.07, 0.97, 1],
        scaleY: [1, 1.07, 0.93, 1.04, 1],
        rotate: [0, -5, 5, -2, 0],
        opacity: 1,
        transition: { duration: 0.75, ease: OBSIDIAN_EASE },
      };
    case "error":
      return {
        y: 3,
        x: [0, -3, 3, -2, 0],
        scaleX: 1,
        scaleY: 0.96,
        rotate: -4,
        opacity: 0.85,
        transition: { duration: 0.45, ease: OBSIDIAN_EASE },
      };
  }
}

/**
 * Self-contained animated 32x32 pixel-art Pikachu rendered directly in code
 * so no external image asset can ever 404 or flash broken alt text on refresh.
 */
export function PikachuMascot({ state, size = 44 }: PikachuMascotProps) {
  const isJumping = state === "jumping" || state === "celebrate";

  return (
    <motion.div
      animate={getPikachuAnimation(state)}
      style={{ width: size, height: size, imageRendering: "pixelated" }}
      className="relative flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        style={{ imageRendering: "pixelated" }}
        className="h-full w-full overflow-visible"
      >
        {/* Zig-zag Lightning Tail */}
        <motion.g
          animate={
            isJumping
              ? { rotate: [-8, 10, -8] }
              : { rotate: [-2, 3, -2] }
          }
          transition={{
            duration: isJumping ? 0.35 : 2.0,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          style={{ originX: "22px", originY: "23px" }}
        >
          <rect x="21" y="21" width="3" height="2" fill="#92400E" />
          <rect x="23" y="18" width="3" height="3" fill="#CA8A04" />
          <rect x="24" y="15" width="4" height="3" fill="#FACC15" />
          <rect x="26" y="11" width="4" height="4" fill="#FDE047" />
          <rect x="25" y="10" width="5" height="1" fill="#18181B" />
          <rect x="30" y="11" width="1" height="4" fill="#18181B" />
        </motion.g>

        {/* Left Ear */}
        <motion.g
          animate={isJumping ? { rotate: [-5, 5, -5] } : { rotate: 0 }}
          transition={{ duration: 0.4, repeat: isJumping ? Infinity : 0 }}
          style={{ originX: "10px", originY: "10px" }}
        >
          <rect x="6" y="2" width="3" height="1" fill="#18181B" />
          <rect x="5" y="3" width="4" height="2" fill="#18181B" />
          <rect x="6" y="5" width="4" height="3" fill="#FACC15" />
          <rect x="7" y="8" width="4" height="2" fill="#FACC15" />
        </motion.g>

        {/* Right Ear */}
        <motion.g
          animate={isJumping ? { rotate: [5, -5, 5] } : { rotate: 0 }}
          transition={{ duration: 0.4, repeat: isJumping ? Infinity : 0 }}
          style={{ originX: "21px", originY: "10px" }}
        >
          <rect x="22" y="2" width="3" height="1" fill="#18181B" />
          <rect x="22" y="3" width="4" height="2" fill="#18181B" />
          <rect x="21" y="5" width="4" height="3" fill="#FACC15" />
          <rect x="20" y="8" width="4" height="2" fill="#FACC15" />
        </motion.g>

        {/* Head Outline */}
        <rect x="10" y="8" width="11" height="1" fill="#18181B" />
        <rect x="8" y="9" width="2" height="1" fill="#18181B" />
        <rect x="21" y="9" width="2" height="1" fill="#18181B" />
        <rect x="7" y="10" width="1" height="6" fill="#18181B" />
        <rect x="23" y="10" width="1" height="6" fill="#18181B" />

        {/* Head Fill */}
        <rect x="10" y="9" width="11" height="1" fill="#FACC15" />
        <rect x="8" y="10" width="15" height="7" fill="#FACC15" />

        {/* Body Outline & Fill */}
        <rect x="8" y="17" width="1" height="9" fill="#18181B" />
        <rect x="22" y="17" width="1" height="9" fill="#18181B" />
        <rect x="9" y="17" width="13" height="9" fill="#FACC15" />
        <rect x="10" y="25" width="11" height="1" fill="#EAB308" />
        <rect x="9" y="26" width="13" height="1" fill="#18181B" />

        {/* Cute Front Paws */}
        <rect x="10" y="19" width="2" height="3" fill="#CA8A04" />
        <rect x="19" y="19" width="2" height="3" fill="#CA8A04" />

        {/* Feet */}
        <rect x="9" y="27" width="4" height="2" fill="#CA8A04" />
        <rect x="18" y="27" width="4" height="2" fill="#CA8A04" />
        <rect x="9" y="29" width="4" height="1" fill="#18181B" />
        <rect x="18" y="29" width="4" height="1" fill="#18181B" />

        {/* Rosy Cheeks */}
        <rect
          x="8"
          y="14"
          width="3"
          height="2"
          fill={state === "thinking" ? "#FB7185" : "#EF4444"}
        />
        <rect
          x="20"
          y="14"
          width="3"
          height="2"
          fill={state === "thinking" ? "#FB7185" : "#EF4444"}
        />

        {/* Eyes + Catchlights + Periodic Blink */}
        <motion.g
          animate={
            state === "sitting"
              ? { scaleY: [1, 1, 0.12, 1, 1] }
              : { scaleY: state === "error" ? 0.35 : 1 }
          }
          transition={{
            duration: 4.0,
            repeat: state === "sitting" ? Infinity : 0,
            times: [0, 0.46, 0.5, 0.54, 1],
          }}
          style={{ originY: "12px" }}
        >
          <rect x="10" y="11" width="2" height="3" fill="#09090B" />
          <rect x="19" y="11" width="2" height="3" fill="#09090B" />
          <rect x="10" y="11" width="1" height="1" fill="#FFFFFF" />
          <rect x="19" y="11" width="1" height="1" fill="#FFFFFF" />
        </motion.g>

        {/* Nose & Mouth */}
        <rect x="15" y="13" width="1" height="1" fill="#18181B" />
        <rect
          x="14"
          y="15"
          width="3"
          height={state === "celebrate" || state === "jumping" ? 2 : 1}
          fill={
            state === "celebrate" || state === "jumping"
              ? "#DC2626"
              : "#18181B"
          }
        />
      </svg>
    </motion.div>
  );
}
