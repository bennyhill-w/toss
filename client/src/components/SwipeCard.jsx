import { useEffect, useRef, useState } from "react";

const THRESHOLD = 120;

export default function SwipeCard({ onToss, disabled, flick, children }) {
  const [dy, setDy] = useState(0);
  const [gone, setGone] = useState(false);
  const start = useRef(null);

  useEffect(() => {
    if (!flick || disabled || gone) return;
    let fired = false;
    const onMotion = (e) => {
      const a = e.acceleration;
      if (fired || !a) return;
      if (Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) < 14) return;
      fired = true;
      setGone(true);
      onToss();
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [flick, disabled, gone, onToss]);

  const down = (e) => {
    if (disabled || gone) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (start.current !== null) setDy(Math.min(0, e.clientY - start.current));
  };
  const up = (e) => {
    if (start.current === null) return;
    const distance = e.clientY - start.current;
    start.current = null;
    if (distance < -THRESHOLD) {
      setGone(true);
      onToss();
    } else setDy(0);
  };
  const cancel = () => {
    start.current = null;
    setDy(0);
  };

  return (
    <div
      className="toss-card"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      style={{
        touchAction: "none",
        userSelect: "none",
        transform: `translateY(${gone ? "-120vh" : `${dy}px`})`,
        transition: dy === 0 || gone ? "transform 0.35s ease" : "none",
      }}
    >
      {children}
    </div>
  );
}
