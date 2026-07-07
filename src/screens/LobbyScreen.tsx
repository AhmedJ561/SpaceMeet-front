import { useCallback, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../context/SocketProvider.tsx";
import "../App.css";

const LobbyScreen = () => {
  const [email, setEmail] = useState<string>("");
  const [room, setRoom] = useState<string>("");
  const navigate = useNavigate();
  const socket = useSocket();

  const handleSubmitForm = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      socket.emit("room:join", { email, room });
    },
    [email, room, socket],
  );

  const handleJoinRoom = useCallback(
    (data: { email: string; room: string }) => {
      const { room } = data;
      navigate(`/room/${room}`);
    },
    [navigate],
  );

  useEffect(() => {
    socket.on("room:join", handleJoinRoom);
    return () => {
      socket.off("room:join", handleJoinRoom);
    };
  }, [socket, handleJoinRoom]);

  const generateRoomId = () => {
    setRoom(Math.random().toString(36).substring(2, 9));
  };

  return (
    <div className="lobby-page relative overflow-hidden">
      {/* Animated Background Orbs */}
      <div className="orb orb-1"></div>
      <div className="orb orb-2"></div>
      <div className="orb orb-3"></div>

      <div className="glass-card z-10">
        <div className="flex flex-col items-center mb-2">
          {/* Animated Logo */}
          <div className="logo-container mb-4">
            <svg
              className="w-12 h-12 text-indigo-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2l9 4.5v7c0 5.25-3.5 10-9 10.5C6.5 23.5 3 18.75 3 13.5v-7L12 2z" />
              <path className="animate-pulse" d="M12 8v4l3 3" />
            </svg>
          </div>
          <h1 className="lobby-title">Space Meet</h1>
          <p className="text-sm text-indigo-200/60 font-medium tracking-wide">
            Next generation video calls
          </p>
        </div>

        <form
          className="flex flex-col gap-6 w-full mt-2"
          onSubmit={handleSubmitForm}
        >
          <div className="form-group">
            <label className="form-label" htmlFor="email">
              Email Address
            </label>
            <div className="input-wrapper group">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-indigo-400 transition-colors">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
              </div>
              <input
                className="input pl-12 ml-12"
                type="email"
                id="email"
                required
                value={email}
                placeholder="you@example.com"
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="room">
              Room Code
            </label>
            <div className="input-wrapper group">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-indigo-400 transition-colors">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <input
                className="input pl-12 pr-24 ml-12"
                type="text"
                id="room"
                required
                value={room}
                placeholder="Enter or generate"
                onChange={(e) => setRoom(e.target.value)}
              />
              <button
                type="button"
                className="btn-generate"
                onClick={generateRoomId}
              >
                Generate
              </button>
            </div>
          </div>

          <button
            className="btn-join mt-4 group relative overflow-hidden"
            type="submit"
          >
            <span className="relative z-10 flex items-center justify-center gap-2">
              Join Meeting
              <svg
                className="w-4 h-4 group-hover:translate-x-1 transition-transform"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </span>
            <div className="absolute inset-0 bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity z-0"></div>
          </button>
        </form>
      </div>
    </div>
  );
};

export default LobbyScreen;
