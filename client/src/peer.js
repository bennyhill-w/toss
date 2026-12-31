import { socket } from "./socket";

export function createPeer({ iceServers, onOpen, onClose, onText }) {
  const pc = new RTCPeerConnection({ iceServers });
  const queue = [];
  let channel;

  const wire = (c) => {
    channel = c;
    c.onopen = onOpen;
    c.onclose = onClose;
    c.onmessage = (e) => onText?.(e.data);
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
    send: (text) => channel?.send(text),
    close: () => {
      socket.off("signal", handle);
      pc.close();
    },
  };
}
