import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { createPeer } from "../peer";

const KEY = "toss-phone";

export default function Phone() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("");
  const peer = useRef(null);

  const closePeer = () => {
    peer.current?.close();
    peer.current = null;
    setReady(false);
  };

  const openPeer = async () => {
    closePeer();
    const { iceServers } = await socket.emitWithAck("ice:get");
    closePeer();
    peer.current = createPeer({
      iceServers,
      onOpen: () => setReady(true),
      onClose: () => setReady(false),
    });
    peer.current.start();
  };

  useEffect(() => {
    socket.on("connect", () => {
      const token = sessionStorage.getItem(KEY);
      if (!token) return;
      socket.emit("session:resume", token, (reply) => {
        if (reply.error) {
          sessionStorage.removeItem(KEY);
          setStatus("idle");
          setError("Session ended. Join again with a current code.");
          return;
        }
        setStatus("paired");
      });
    });
    socket.on("session:approved", (token) => {
      sessionStorage.setItem(KEY, token);
      setStatus("paired");
      openPeer();
    });
    socket.on("session:rejected", () => {
      closePeer();
      setStatus("idle");
      setError("The laptop rejected the join request.");
    });
    socket.on("session:closed", () => {
      closePeer();
      sessionStorage.removeItem(KEY);
      setStatus("idle");
      setError("The laptop closed the session.");
    });
    socket.on("peer:away", closePeer);
    socket.on("signal", (data) => {
      if (data.ready) openPeer();
    });
    socket.on("disconnect", () => {
      closePeer();
      if (!sessionStorage.getItem(KEY)) {
        setStatus("idle");
        setError("Disconnected from the server.");
      }
    });
    socket.connect();
    return () => {
      closePeer();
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

  const toss = (event) => {
    event.preventDefault();
    if (!ready || text.length === 0) return;
    peer.current?.send(text);
    setText("");
  };

  return (
    <main>
      <h1>Join Session</h1>
      {status === "paired" ? (
        <>
          <p>{ready ? "Paired" : "Connecting"}</p>
          {ready && (
            <form onSubmit={toss}>
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Text to toss"
              />
              <button type="submit" disabled={text.length === 0}>
                Toss
              </button>
            </form>
          )}
        </>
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
