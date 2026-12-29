import { io } from "socket.io-client";
const s = io("http://localhost:3000");

for (let i = 1; i <= 6; i++) {
  s.emit("session:join", { code: "000000" }, (r) => {
    console.log(i, r.error);
    if (i === 6) s.close();
  });
}
