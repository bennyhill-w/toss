import { useEffect, useState } from "react";
import { socket } from "../socket";

const create = (done) => socket.emit("session:create", done);

export default function Laptop() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("waiting");
  const [deadline, setDeadline] = useState(0);

  const reset = () =>
    create((s) => {
      setCode(s.code);
      setDeadline(Date.now() + s.expiresIn);
      setStatus("waiting");
    });

  useEffect(() => {
    socket.on("connect", reset);
    socket.on("session:request", () => setStatus("request"));
    socket.on("phone:left", reset);
    socket.on("disconnect", () => {
      setCode("");
      setStatus("disconnected");
    });
    socket.connect();
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, []);

  const answer = (allow) => {
    socket.emit("session:approve", allow, (r) => {
      if (r.ok) setStatus("paired");
      else reset();
    });
  };

  useEffect(() => {
    if (status !== "waiting" && status !== "request") return;
    const timer = setTimeout(reset, deadline - Date.now());
    return () => clearTimeout(timer);
  }, [status, deadline]);

  return (
    <main>
      <h1>{code}</h1>
      <p>{status}</p>
      {status === "request" && (
        <>
          <button onClick={() => answer(true)}>Allow</button>
          <button onClick={() => answer(false)}>Reject</button>
        </>
      )}
    </main>
  );
}
