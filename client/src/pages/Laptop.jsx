import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { createPeer } from "../peer";
import FileCard from "../components/FileCard";

const create = (done) => socket.emit("session:create", done);
const KEY = "toss-laptop";

export default function Laptop() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("waiting");
  const [deadline, setDeadline] = useState(0);
  const [items, setItems] = useState([]);
  const [incoming, setIncoming] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [copyError, setCopyError] = useState("");
  const nextId = useRef(0);
  const peer = useRef(null);

  const land = (item) => {
    const id = ++nextId.current;
    setItems((old) => [{ id, ...item }, ...old]);
  };

  const closePeer = () => {
    peer.current?.close();
    peer.current = null;
    setIncoming(null);
  };

  const reset = () => {
    closePeer();
    sessionStorage.removeItem(KEY);
    create((s) => {
      setCode(s.code);
      setDeadline(Date.now() + s.expiresIn);
      setStatus("waiting");
    });
  };

  const openPeer = async () => {
    closePeer();
    const { iceServers } = await socket.emitWithAck("ice:get");
    closePeer();
    peer.current = createPeer({
      iceServers,
      onText: (text) => land({ text }),
      onFile: (file) => land({ file, url: URL.createObjectURL(file) }),
      onIncoming: setIncoming,
      onOpen: () => setStatus("paired"),
      onClose: () => setStatus("reconnecting"),
    });
  };

  const connect = () => {
    const token = sessionStorage.getItem(KEY);
    if (!token) return reset();
    setCode("");
    setStatus("reconnecting");
    socket.emit("session:resume", token, (r) => {
      if (r.error) reset();
    });
  };

  useEffect(() => {
    socket.on("connect", connect);
    socket.on("session:request", () => setStatus("request"));
    socket.on("session:closed", reset);
    socket.on("phone:left", reset);
    socket.on("peer:away", () => {
      closePeer();
      setStatus("reconnecting");
    });
    socket.on("peer:ready", async () => {
      await openPeer();
      socket.emit("signal", { ready: true });
    });
    socket.on("disconnect", () => {
      closePeer();
      setCode("");
      setStatus("disconnected");
    });
    socket.connect();
    return () => {
      closePeer();
      socket.off();
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    if (items.length === 0) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [items.length]);

  const answer = async (allow) => {
    if (allow) {
      setStatus("approving");
      await openPeer();
    }
    socket.emit("session:approve", allow, (r) => {
      if (!r.ok) return reset();
      sessionStorage.setItem(KEY, r.token);
      setCode("");
      setStatus((s) => (s === "paired" ? s : "connecting"));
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
      {incoming && (
        <p>
          Receiving {incoming.name}: {incoming.percent}%
          <progress value={incoming.percent} max="100" />
        </p>
      )}
      <ul>
        {items.map((item) => (
          <li key={item.id} className="landed">
            {item.file ? (
              <FileCard file={item.file} url={item.url} />
            ) : (
              <>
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
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (item.url) URL.revokeObjectURL(item.url);
                setItems((old) => old.filter(({ id }) => id !== item.id));
              }}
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
