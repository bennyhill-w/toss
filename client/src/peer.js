import { socket } from "./socket";

const CHUNK = 16 * 1024;
export const MAX_SIZE = 100 * 1024 * 1024;

const makeThumb = async (file) => {
  if (!file.type.startsWith("image/")) return null;
  try {
    const img = await createImageBitmap(file, { resizeWidth: 320 });
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext("2d").drawImage(img, 0, 0);
    const url = canvas.toDataURL("image/jpeg", 0.6);
    return url.length < 48000 ? url : null;
  } catch {
    return null;
  }
};

export function createPeer({
  iceServers,
  onOpen,
  onClose,
  onText,
  onFile,
  onIncoming,
}) {
  const pc = new RTCPeerConnection({ iceServers });
  const queue = [];
  let channel;
  let incoming = null;
  let fail,
    ack,
    busy = false;
  const lost = () => new Error("Connection lost");
  const wait = (setup) =>
    new Promise((resolve, reject) => {
      fail = reject;
      setup(resolve);
    });

  const receive = (data) => {
    if (typeof data !== "string") {
      if (!incoming) return;
      incoming.got += data.byteLength;
      if (incoming.got > incoming.size) {
        incoming = null;
        onIncoming?.(null);
        return;
      }
      incoming.parts.push(data);
      const percent = Math.floor((incoming.got / incoming.size) * 100);
      if (percent !== incoming.percent) {
        incoming.percent = percent;
        onIncoming?.({
          name: incoming.name,
          percent,
          thumb: incoming.thumb,
          aim: incoming.aim,
        });
      }
      return;
    }
    const m = JSON.parse(data);
    if (m.type === "text") onText?.(m.text);
    if (m.type === "received") ack?.();
    if (m.type === "file-start") {
      const thumb = m.thumb?.startsWith("data:image/jpeg;base64,")
        ? m.thumb
        : null;
      incoming = m.size <= MAX_SIZE ? { ...m, thumb, parts: [], got: 0 } : null;
      if (incoming)
        onIncoming?.({
          name: m.name,
          percent: 0,
          thumb,
          aim: m.aim,
        });
    }
    if (m.type === "file-end") {
      if (incoming && incoming.got === incoming.size) {
        onFile?.(
          new File(incoming.parts, incoming.name, { type: incoming.mime }),
        );
        channel.send(JSON.stringify({ type: "received" }));
      }
      incoming = null;
      onIncoming?.(null);
    }
  };

  const sendFile = async (file, aim) => {
    if (busy) throw new Error("A file is already sending");
    if (file.size > MAX_SIZE) throw new Error("File is over 100 MB");
    busy = true;
    try {
      const thumb = await makeThumb(file);
      channel.send(
        JSON.stringify({
          type: "file-start",
          name: file.name,
          mime: file.type,
          size: file.size,
          thumb,
          aim,
        }),
      );
      for (let at = 0; at < file.size; at += CHUNK) {
        if (channel.bufferedAmount > 4 * 1024 * 1024)
          await wait((done) => (channel.onbufferedamountlow = done));
        channel.send(await file.slice(at, at + CHUNK).arrayBuffer());
      }
      const confirmed = wait((done) => (ack = done));
      channel.send(JSON.stringify({ type: "file-end" }));
      await confirmed;
    } finally {
      busy = false;
    }
  };

  const wire = (c) => {
    channel = c;
    c.onopen = onOpen;
    c.binaryType = "arraybuffer";
    c.bufferedAmountLowThreshold = 1024 * 1024;
    c.onclose = () => {
      fail?.(lost());
      onClose?.();
    };
    c.onmessage = (e) => receive(e.data);
  };
  const sendLocal = async () => {
    await pc.setLocalDescription();
    socket.emit("signal", { description: pc.localDescription });
  };
  const handle = async ({ description, candidate }) => {
    if (!description && !candidate) return;
    if (candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(candidate);
      else queue.push(candidate);
      return;
    }
    await pc.setRemoteDescription(description);
    for (const c of queue.splice(0)) await pc.addIceCandidate(c);
    if (description.type === "offer") await sendLocal();
  };

  pc.onicecandidate = (e) => {
    if (!e.candidate) return;
    socket.emit("signal", { candidate: e.candidate });
  };
  pc.ondatachannel = (e) => wire(e.channel);
  socket.on("signal", handle);

  return {
    start: () => {
      wire(pc.createDataChannel("toss"));
      return sendLocal();
    },
    send: (text) => channel?.send(JSON.stringify({ type: "text", text })),
    sendFile,
    close: () => {
      fail?.(lost());
      socket.off("signal", handle);
      pc.close();
    },
  };
}
