import { useEffect, useState } from "react";
import { socket } from "../socket";

export default function Phone() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    socket.on("session:approved", () => setStatus("paired"));
    socket.on("session:rejected", () => {
      setStatus("idle");
      setError("The laptop rejected the join request.");
    });
    socket.on("session:closed", () => {
      setStatus("idle");
      setError("The laptop closed the session.");
    });
    socket.on("disconnect", () => {
      setStatus("idle");
      setError("Disconnected from the server.");
    });
    socket.connect();
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, []);

  const join = (event) => {
    event.preventDefault();
    setError("");
    setStatus("pending");
    socket.emit("session:join", { code }, (reply) => {
      if (reply.error) {
        setStatus("idle");
        setError(reply.error);
      }
    });
  };

  return (
    <main>
      <h1>Join Session</h1>
      {status === "paired" ? (
        <p>Paired</p>
      ) : (
        <form onSubmit={join}>
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="Pairing code"
            maxLength={6}
            disabled={status === "pending"}
          />
          <button
            type="submit"
            disabled={status === "pending" || code.length === 0}
          >
            Join
          </button>
        </form>
      )}
      {status === "pending" && <p>Waiting for approval</p>}
      {error && <p>{error}</p>}
    </main>
  );
}
