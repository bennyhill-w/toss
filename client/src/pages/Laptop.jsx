import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { createPeer } from "../peer";
import FileCard from "../components/FileCard";
import { QRCodeSVG } from "qrcode.react";

const create = (done) => socket.emit("session:create", done);
const KEY = "toss-laptop";
const LABELS = {
  waiting: "Scan the code, or type it on your phone",
  request: "A phone wants to connect",
  approving: "Approving…",
  connecting: "Connecting…",
  paired: "Connected. Toss something.",
  reconnecting: "Phone away. Holding your spot…",
  disconnected: "Lost the server. Retrying…",
  failed: "Couldn't connect. Refresh both devices and try again.",
};

export default function Laptop() {
  const [started, setStarted] = useState(() =>
    Boolean(sessionStorage.getItem(KEY)),
  );
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [status, setStatus] = useState("waiting");
  const [deadline, setDeadline] = useState(0);
  const [items, setItems] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [copyError, setCopyError] = useState("");
  const nextId = useRef(0);
  const pending = useRef(null);
  const peer = useRef(null);

  const land = (item) => {
    const id = ++nextId.current;
    setItems((old) => [{ id, ...item }, ...old]);
  };

  const onIncoming = (info) => {
    if (!info) {
      const id = pending.current;
      pending.current = null;
      setItems((old) => old.filter((item) => item.id !== id));
      return;
    }
    pending.current ??= ++nextId.current;
    const id = pending.current;
    setItems((old) =>
      old.some((item) => item.id === id)
        ? old.map((item) => (item.id === id ? { ...item, ...info } : item))
        : [{ id, ...info }, ...old],
    );
  };

  const onFile = (file) => {
    const id = pending.current;
    pending.current = null;
    const url = URL.createObjectURL(file);
    setItems((old) =>
      old.map((item) =>
        item.id === id ? { id, file, url, aim: item.aim } : item,
      ),
    );
  };

  const closePeer = () => {
    peer.current?.close();
    peer.current = null;
    onIncoming(null);
  };

  const reset = () => {
    closePeer();
    sessionStorage.removeItem(KEY);
    create((s) => {
      setCode(s.code);
      setSecret(s.secret);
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
      onFile,
      onIncoming,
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
    if (!started) return;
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
  }, [started]);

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

  useEffect(() => {
    if (status !== "connecting") return;
    const timer = setTimeout(() => setStatus("failed"), 20000);
    return () => clearTimeout(timer);
  }, [status]);

  if (!started) {
    return (
      <main className="intro">
        <h1>Toss</h1>
        <p>Throw files from your phone to this computer. No app, no cable.</p>
        <button onClick={() => setStarted(true)}>Connect</button>
      </main>
    );
  }

  return (
    <main className={`laptop ${status}`}>
      <header>
        <h1 className="code">{code}</h1>
        <p className="status">{LABELS[status]}</p>
        {status === "waiting" && code && (
          <QRCodeSVG
            value={`${location.origin}/join#s=${secret}`}
            size={220}
            marginSize={4}
            className="qr"
          />
        )}
      </header>
      {status === "request" && (
        <>
          <button onClick={() => answer(true)}>Allow</button>
          <button className="ghost" onClick={() => answer(false)}>
            Reject
          </button>
        </>
      )}
      <ul className="table">
        {items.map((item) => (
          <li
            key={item.id}
            className="landed"
            style={{
              "--from": `${(Number(item.aim?.x) || 0) * 60}vw`,
              "--spin": `${(Number(item.aim?.x) || 0) * 25 - 9}deg`,
              "--time": `${0.65 - (Number(item.aim?.power) || 0.5) * 0.3}s`,
            }}
          >
            {item.file ? (
              <FileCard file={item.file} url={item.url} />
            ) : item.name ? (
              <>
                {item.thumb && <img src={item.thumb} width="200" alt="" />}
                <p>{item.name}</p>
                <progress
                  className="slow-only"
                  value={item.percent}
                  max="100"
                />
              </>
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
            {(item.file || !item.name) && (
              <button
                type="button"
                onClick={() => {
                  if (item.url) URL.revokeObjectURL(item.url);
                  setItems((old) => old.filter(({ id }) => id !== item.id));
                }}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {copyError && <p>{copyError}</p>}
    </main>
  );
}
