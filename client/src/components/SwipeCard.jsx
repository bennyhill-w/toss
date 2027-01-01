import { useEffect, useRef, useState } from "react";

const THRESHOLD = 120;

export default function SwipeCard({ onToss, disabled, flick, children }) {
  const [dx, setDx] = useState(0);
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
    start.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!start.current) return;
    setDx(e.clientX - start.current.x);
    setDy(Math.min(0, e.clientY - start.current.y));
  };
  const up = (e) => {
    if (!start.current) return;
    const x = e.clientX - start.current.x;
    const y = e.clientY - start.current.y;
    const speed = Math.hypot(x, y) / (e.timeStamp - start.current.t || 1);
    start.current = null;
    if (y < -THRESHOLD) {
      setGone(true);
      onToss({
        x: Math.max(-1, Math.min(1, x / 150)),
        power: Math.min(1, speed / 2),
      });
    } else {
      setDx(0);
      setDy(0);
    }
  };
  const cancel = () => {
    start.current = null;
    setDx(0);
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
        transform: gone
          ? `translate(${dx / 2}vw, -120vh)`
          : `translate(${dx}px, ${dy}px)`,
        transition: dy === 0 || gone ? "transform 0.35s ease" : "none",
      }}
    >
      {children}
    </div>
  );
}
