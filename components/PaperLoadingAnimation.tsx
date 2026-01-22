"use client";

import { useSpring, animated, useSpringRef, useChain } from "@react-spring/web";
import { useEffect, useReducer } from "react";

// Paper shape matching the original SVG style - curved trapezoid with text lines
function PaperWithLines() {
  return (
    <>
      {/* Paper outline - curved trapezoid shape */}
      <path
        d="M295 837 C482 739 484 741 671 621 Q566 402 525 153 C429 185 235 270 136 320 Q150 595 295 837"
        fill="white"
        stroke="black"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Text lines */}
      <path
        d="M241 417 Q312 375 455 315"
        fill="none"
        stroke="black"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <path
        d="M267 510 Q395 443 477 416"
        fill="none"
        stroke="black"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <path
        d="M300 603 Q441 527 506 507"
        fill="none"
        stroke="black"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <path
        d="M336 692 L456 631"
        fill="none"
        stroke="black"
        strokeWidth="16"
        strokeLinecap="round"
      />
    </>
  );
}

// Simple paper without lines (for back papers)
function PaperSimple() {
  return (
    <path
      d="M305 750 L412 261 L42 237 L6 729 Z"
      fill="white"
      stroke="black"
      strokeWidth="16"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export default function PaperLoadingAnimation() {
  const [, triggerCycle] = useReducer((x) => x + 1, 0);

  // Restart animation cycle every 2.2s
  useEffect(() => {
    const interval = setInterval(() => {
      triggerCycle();
    }, 2200);
    return () => clearInterval(interval);
  }, []);

  // Paper 1 (left)
  const spring1Ref = useSpringRef();
  const paper1 = useSpring({
    ref: spring1Ref,
    from: { opacity: 0, x: 0, y: -10, rotate: 10 },
    to: [
      { opacity: 1, x: -150, y: -30, rotate: 0 },
      { opacity: 1, x: -150, y: -30, rotate: 0 },
      { opacity: 0, x: -450, y: 30, rotate: -20 },
    ],
    reset: true,
    config: { tension: 100, friction: 16 },
  });

  // Paper 2 (middle)
  const spring2Ref = useSpringRef();
  const paper2 = useSpring({
    ref: spring2Ref,
    from: { opacity: 0, x: 400, y: -30, rotate: 20 },
    to: [
      { opacity: 1, x: 200, y: -20, rotate: 0 },
      { opacity: 1, x: 200, y: -20, rotate: 0 },
      { opacity: 0, x: -80, y: 30, rotate: -20 },
    ],
    reset: true,
    config: { tension: 100, friction: 16 },
  });

  // Paper 3 (right)
  const spring3Ref = useSpringRef();
  const paper3 = useSpring({
    ref: spring3Ref,
    from: { opacity: 0, x: 430, y: 80, rotate: 20 },
    to: [
      { opacity: 1, x: 280, y: 40, rotate: 10 },
      { opacity: 1, x: 280, y: 40, rotate: 10 },
      { opacity: 0, x: 0, y: 80, rotate: -25 },
    ],
    reset: true,
    config: { tension: 100, friction: 16 },
  });

  // Back paper arrives first, then middle, then front (top)
  useChain([spring2Ref, spring1Ref, spring3Ref], [0, 0.03, 0.1]);

  return (
    <svg
      viewBox="0 0 500 600"
      className="w-full h-full"
      style={{ overflow: "visible" }}
    >
      {/* Paper 1 - back */}
      <animated.g
        style={{
          opacity: paper3.opacity,
          transform: paper3.x.to(
            (x) =>
              `translate(${x}px, ${paper3.y.get()}px) rotate(${paper3.rotate.get()}deg)`,
          ),
          transformOrigin: "center center",
        }}
      >
        <PaperSimple />
      </animated.g>

      {/* Paper 2 - middle */}
      <animated.g
        style={{
          opacity: paper2.opacity,
          transform: paper2.x.to(
            (x) =>
              `translate(${x}px, ${paper2.y.get()}px) rotate(${paper2.rotate.get()}deg)`,
          ),
          transformOrigin: "center center",
        }}
      >
        <PaperSimple />
      </animated.g>

      {/* Paper 3 - front with text lines */}
      <animated.g
        style={{
          opacity: paper1.opacity,
          transform: paper1.x.to(
            (x) =>
              `translate(${x}px, ${paper1.y.get()}px) rotate(${paper1.rotate.get()}deg)`,
          ),
          transformOrigin: "center center",
        }}
      >
        <PaperWithLines />
      </animated.g>
    </svg>
  );
}
