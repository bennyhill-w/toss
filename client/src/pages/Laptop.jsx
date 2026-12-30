import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { createPeer } from "../peer";

const create = (done) => socket.emit("session:create", done);

export default function Laptop() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("waiting");
  const [deadline, setDeadline] = useState(0);
  const [items, setItems] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [copyError, setCopyError] = useState("");
  const nextId = useRef(0);
  const peer = useRef(null);

  const land = (text) => {
    const id = ++nextId.current;
    setItems((old) => [{ id, text }, ...old]);
  };

  const reset = () => {
    peer.current?.close();
    peer.current = null;
    create((s) => {
      setCode(s.code);
      setDeadline(Date.now() + s.expiresIn);
      setStatus("waiting");
    });
  };

  useEffect(() => {
    socket.on("connect", reset);
    socket.on("session:request", () => setStatus("request"));
    socket.on("phone:left", reset);
    socket.on("disconnect", () => {
      peer.current?.close();
      peer.current = null;
      setCode("");
      setStatus("disconnected");
    });
    socket.connect();
    return () => {
      peer.current?.close();
      peer.current = null;
      socket.off();
      socket.disconnect();
    };
  }, []);

  const answer = async (allow) => {
    if (allow) {
      setStatus("approving");
      const { iceServers } = await socket.emitWithAck("ice:get");
      peer.current = createPeer({ iceServers, onText: land });
    }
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
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <span>{item.text}</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(item.text);
                  setCopyError("");
                  setCopiedId(item.id);
                  setTimeout(() => setCopiedId(null), 1500);
                } catch {
                  setCopiedId(null);
                  setCopyError("Copy failed.");
                }
              }}
            >
              {copiedId === item.id ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={() =>
                setItems((old) => old.filter(({ id }) => id !== item.id))
              }
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {copyError && <p>{copyError}</p>}
      {status === "request" && (
        <>
          <button onClick={() => answer(true)}>Allow</button>
          <button onClick={() => answer(false)}>Reject</button>
        </>
      )}
    </main>
  );
}
