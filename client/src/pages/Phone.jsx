import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { createPeer } from "../peer";
import SwipeCard from "../components/SwipeCard";
import Stack from "../components/Stack";
import { MAX_SIZE } from "../peer";

const KEY = "toss-phone";
const LIMIT = 50;

export default function Phone() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [held, setHeld] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const [flick, setFlick] = useState(false);
  const peer = useRef(null);
  const nextId = useRef(0);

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
      const secret = new URLSearchParams(location.hash.slice(1)).get("s");
      if (secret) {
        sessionStorage.removeItem(KEY);
        history.replaceState(null, "", "/join");
        setStatus("pending");
        setError("");
        socket.emit("session:join", { secret }, (reply) => {
          if (reply.error) {
            setStatus("idle");
            setError(reply.error);
          }
        });
        return;
      }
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

  const chooseFiles = (event) => {
    const input = event.target;
    const picked = Array.from(input.files ?? []);
    input.value = "";
    if (!picked.length) return;
    const fits = picked.filter((file) => file.size <= MAX_SIZE);
    const added = fits
      .slice(0, LIMIT - held.length)
      .map((file) => ({ id: ++nextId.current, file }));
    setHeld((old) => [...old, ...added]);
    const skipped = picked.length - added.length;
    setFileMessage(
      skipped ? `${skipped} skipped. Limit: ${LIMIT} files, 100 MB each.` : "",
    );
  };

  const tossHeld = async (aim = { x: 0, power: 0.5 }) => {
    const batch = held;
    if (!batch.length) return;
    if (!ready || !peer.current) {
      setFileMessage("Reconnecting. Swipe again in a moment.");
      setAttempt((n) => n + 1);
      return;
    }
    setSending(true);
    let landed = 0;
    try {
      for (const item of batch) {
        setFileMessage(`Tossed… ${landed} of ${batch.length} landed`);
        await peer.current.sendFile(item.file, aim);
        landed++;
        setHeld((old) => old.filter(({ id }) => id !== item.id));
      }
      setFileMessage(landed === 1 ? "Landed" : `All ${landed} landed`);
    } catch (err) {
      setFileMessage(
        `${err.message}. ${batch.length - landed} still on your phone.`,
      );
      setAttempt((n) => n + 1);
    } finally {
      setSending(false);
    }
  };

  const enableFlick = async () => {
    if (typeof DeviceMotionEvent === "undefined")
      return setError("Flick isn't supported here.");
    if (DeviceMotionEvent.requestPermission) {
      const answer = await DeviceMotionEvent.requestPermission();
      if (answer !== "granted") return setError("Motion access was denied.");
    }
    setFlick(true);
  };

  return (
    <main className="phone">
      <h1>{status === "paired" ? "Throw it." : "Join your laptop"}</h1>
      {status === "paired" ? (
        <>
          <p>{ready ? "Connected" : "Connecting…"}</p>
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
          <button
            type="button"
            className="ghost"
            onClick={flick ? () => setFlick(false) : enableFlick}
          >
            {flick ? "Turn flick off" : "Turn flick on"}
          </button>
          <label className={sending ? "pick off" : "pick"}>
            {held.length ? "Add more" : "Choose files"}
            <input
              type="file"
              multiple
              hidden
              onChange={chooseFiles}
              disabled={sending}
            />
          </label>
          {held.length > 0 && (
            <>
              <SwipeCard
                key={attempt}
                onToss={tossHeld}
                disabled={!ready || sending}
                flick={flick}
              >
                <Stack items={held} />
                <p>
                  {held.length === 1
                    ? held[0].file.name
                    : `${held.length} files`}
                </p>
                <p>{ready ? "Swipe up to toss" : "Reconnecting…"}</p>
              </SwipeCard>
              <button
                type="button"
                onClick={() => tossHeld()}
                disabled={!ready || sending}
              >
                Toss
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => setHeld([])}
                disabled={sending}
              >
                Clear
              </button>
            </>
          )}
          {fileMessage && <p>{fileMessage}</p>}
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
