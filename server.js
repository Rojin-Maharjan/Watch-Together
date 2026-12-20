const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

// room -> { source, playing, time, at }
const rooms = {};
const size = (room) => io.sockets.adapter.rooms.get(room)?.size || 0;

io.on("connection", (socket) => {
  // Lets each browser measure its clock offset against the server.
  socket.on("timesync", (_, cb) => cb(Date.now()));

  socket.on("join", (room, cb) => {
    room = String(room).slice(0, 32);
    socket.join(room);
    socket.data.room = room;
    const r = (rooms[room] ||= { source: null, playing: false, time: 0, at: Date.now() });
    cb({ state: r });
    io.to(room).emit("peers", size(room));
  });

  socket.on("source", (src) => {
    const r = rooms[socket.data.room];
    if (!r) return;
    Object.assign(r, { source: src, playing: false, time: 0, at: Date.now() });
    socket.to(socket.data.room).emit("source", { source: src, state: r });
  });

  socket.on("state", (st) => {
    const r = rooms[socket.data.room];
    if (!r) return;
    Object.assign(r, { playing: !!st.playing, time: +st.time || 0, at: Date.now() });
    socket.to(socket.data.room).emit("state", r);
  });

  socket.on("chat", (msg) => {
    if (socket.data.room) socket.to(socket.data.room).emit("chat", String(msg).slice(0, 500));
  });

  socket.on("disconnect", () => {
    const room = socket.data.room;
    if (!room) return;
    io.to(room).emit("peers", size(room));
    if (size(room) === 0) setTimeout(() => size(room) === 0 && delete rooms[room], 60000);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Watch Together running on http://localhost:${PORT}`));
