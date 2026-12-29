import { io } from "socket.io-client";

const s = io("http://localhost:3000");
s.emit("session:create", (data) => {
  console.log(data);
  s.close();
});
