import { useEffect, useState } from "react";
import { socket } from "../socket";

const create = (done) => socket.emit("session:create", done);

export default function Laptop() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("waiting");

  const reset = () =>
    create((s) => {
      setCode(s.code);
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
    socket.emit("session:approve", allow);
    if (allow) setStatus("paired");
    else reset();
  };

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
