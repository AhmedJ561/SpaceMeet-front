import { useCallback, useEffect, useRef, useState } from "react";
import { useSocket } from "../context/SocketProvider.tsx";
import "../App.css";
import peer from "../service/peer";

const RoomScreen = () => {
  const socket = useSocket();
  const myVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const [myStream, setMyStream] = useState<MediaStream | null>(null);
  const [remoteSocketId, setRemoteSocketId] = useState<string>("");
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isVideoEnabled, setIsVideoEnabled] = useState<boolean>(false);
  const [isAudioEnabled, setIsAudioEnabled] = useState<boolean>(false);
  const [participants, setParticipants] = useState<{id: string, email: string}[]>([]);
  // Guard: prevent negotiationneeded from firing while we're already mid-negotiation
  const isNegotiating = useRef(false);

  // Attach streams to video elements whenever they change
  useEffect(() => {
    if (myVideoRef.current && myStream) {
      myVideoRef.current.srcObject = myStream;
    }
  }, [myStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // ─── Track & ICE listeners ──────────────────────────────────────────────────
  useEffect(() => {
    const handleTrack = (ev: RTCTrackEvent) => {
      if (ev.streams && ev.streams[0]) {
        setRemoteStream(ev.streams[0]);
      }
    };
    
    const handleConnectionStateChange = () => {
      if (
        peer.peer.iceConnectionState === "failed" ||
        peer.peer.iceConnectionState === "disconnected"
      ) {
        alert(
          "Video connection failed or disconnected. If you are using an Adblocker or strict VPN, it may be blocking the connection. Please try disabling it for this site."
        );
      }
    };

    peer.peer.addEventListener("track", handleTrack);
    peer.peer.addEventListener("iceconnectionstatechange", handleConnectionStateChange);
    return () => {
      peer.peer.removeEventListener("track", handleTrack);
      peer.peer.removeEventListener("iceconnectionstatechange", handleConnectionStateChange);
    };
  }, []);

  const remoteSocketIdRef = useRef(remoteSocketId);
  useEffect(() => {
    remoteSocketIdRef.current = remoteSocketId;
  }, [remoteSocketId]);

  useEffect(() => {
    const handleIceCandidate = (ev: RTCPeerConnectionIceEvent) => {
      if (ev.candidate && remoteSocketIdRef.current) {
        socket.emit("ice:candidate", {
          to: remoteSocketIdRef.current,
          candidate: ev.candidate,
        });
      }
    };
    peer.peer.addEventListener("icecandidate", handleIceCandidate);
    return () => {
      peer.peer.removeEventListener("icecandidate", handleIceCandidate);
    };
  }, [socket]);

  // ─── Negotiation needed ────────────────────────────────────────────────────


  useEffect(() => {
    const handleNegoNeeded = async () => {
      // Only renegotiate if the connection is stable and we have a remote peer
      if (
        peer.peer.signalingState !== "stable" ||
        !remoteSocketIdRef.current ||
        isNegotiating.current
      )
        return;

      isNegotiating.current = true;
      try {
        const offer = await peer.getOffer();
        socket.emit("peer:nego:needed", {
          offer,
          to: remoteSocketIdRef.current,
        });
      } catch (err) {
        console.error("negotiationneeded error:", err);
        isNegotiating.current = false;
      }
    };

    peer.peer.addEventListener("negotiationneeded", handleNegoNeeded);
    return () => {
      peer.peer.removeEventListener("negotiationneeded", handleNegoNeeded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket]); // socket is stable; remoteSocketId is accessed via ref

  // ─── Reset peer on unmount ─────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      peer.reset();
    };
  }, []);

  // ─── Socket handlers ───────────────────────────────────────────────────────

  // Caller: initiate a call to the remote peer
  const initiateCall = useCallback(async (targetSocketId: string) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      setMyStream(stream);
      setIsVideoEnabled(true);
      setIsAudioEnabled(true);

      // Add tracks first — this triggers negotiationneeded, but our guard prevents a double-offer.
      isNegotiating.current = true;
      for (const track of stream.getTracks()) {
        peer.peer.addTrack(track, stream);
      }

      const offer = await peer.getOffer();
      socket.emit("user:call", { to: targetSocketId, offer });
    } catch (err) {
      console.error("Camera access error:", err);
      alert("Could not access camera/microphone. Please ensure you have granted permissions and are not blocking scripts.");
    }
  }, [socket]);

  // Another user entered the same room
  const handleUserJoined = useCallback(
    ({ email, id }: { email: string; id: string }) => {
      console.log(`User joined room: ${email} (${id})`);
      setRemoteSocketId(id);
      // Automatically initiate the call when someone joins
      initiateCall(id);
    },
    [initiateCall],
  );

  // We (the callee) received an incoming call
  const handleIncomingCall = useCallback(
    async ({ from, offer }: { from: string; offer: RTCSessionDescriptionInit }) => {
      setRemoteSocketId(from);

      try {
        // Get local media
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        setMyStream(stream);
        setIsVideoEnabled(true);
        setIsAudioEnabled(true);

        // We are handling an incoming call, so we'll answer with our tracks
        isNegotiating.current = true;
        for (const track of stream.getTracks()) {
          peer.peer.addTrack(track, stream);
        }

        // Create answer and send back
        const answer = await peer.getAnswer(offer);
        socket.emit("call:accepted", { to: from, answer });
        isNegotiating.current = false;
      } catch (err) {
        console.error("Incoming call camera access error:", err);
        alert("Incoming call received, but could not access camera/microphone to reply. Please check permissions.");
      }
    },
    [socket],
  );

  // Caller: our call was accepted — set the remote description
  const handleCallAccepted = useCallback(
    async ({ answer }: { from: string; answer: RTCSessionDescriptionInit }) => {
      await peer.setRemoteDescription(answer);
      isNegotiating.current = false;
    },
    [],
  );

  // Callee: the caller started renegotiation (e.g. added tracks via sendStream)
  const handleNegoNeedIncoming = useCallback(
    async ({ from, offer }: { from: string; offer: RTCSessionDescriptionInit }) => {
      const answer = await peer.getAnswer(offer);
      socket.emit("peer:nego:done", { to: from, answer });
    },
    [socket],
  );

  // Caller: the callee sent back their renegotiation answer
  const handleNegoFinal = useCallback(
    async ({ answer }: { from: string; answer: RTCSessionDescriptionInit }) => {
      await peer.setRemoteDescription(answer);
      isNegotiating.current = false;
    },
    [],
  );

  // Receive ICE candidate from remote peer
  const handleIceCandidateIncoming = useCallback(
    async ({ candidate }: { from: string; candidate: RTCIceCandidateInit }) => {
      try {
        await peer.addIceCandidate(candidate);
      } catch (err) {
        console.error("Error adding received ICE candidate", err);
      }
    },
    [],
  );

  // Update participants list
  const handleRoomParticipants = useCallback((users: {id: string, email: string}[]) => {
    setParticipants(users);
  }, []);

  // Register / clean up all socket listeners
  useEffect(() => {
    socket.on("user:joined", handleUserJoined);
    socket.on("incomming:call", handleIncomingCall);
    socket.on("call:accepted", handleCallAccepted);
    socket.on("peer:nego:needed", handleNegoNeedIncoming);
    socket.on("peer:nego:final", handleNegoFinal);
    socket.on("ice:candidate", handleIceCandidateIncoming);
    socket.on("room:participants", handleRoomParticipants);
    return () => {
      socket.off("user:joined", handleUserJoined);
      socket.off("incomming:call", handleIncomingCall);
      socket.off("call:accepted", handleCallAccepted);
      socket.off("peer:nego:needed", handleNegoNeedIncoming);
      socket.off("peer:nego:final", handleNegoFinal);
      socket.off("ice:candidate", handleIceCandidateIncoming);
      socket.off("room:participants", handleRoomParticipants);
    };
  }, [
    socket,
    handleUserJoined,
    handleIncomingCall,
    handleCallAccepted,
    handleNegoNeedIncoming,
    handleNegoFinal,
    handleIceCandidateIncoming,
    handleRoomParticipants,
  ]);

  // ─── Actions ───────────────────────────────────────────────────────────────

  // ─── Actions ───────────────────────────────────────────────────────────────

  // Toggle video specifically
  const toggleVideo = useCallback(() => {
    if (!myStream) return;
    const nextEnabled = !isVideoEnabled;
    myStream.getVideoTracks().forEach((track) => {
      track.enabled = nextEnabled;
    });
    setIsVideoEnabled(nextEnabled);
  }, [myStream, isVideoEnabled]);

  // Toggle audio specifically
  const toggleAudio = useCallback(() => {
    if (!myStream) return;
    const nextEnabled = !isAudioEnabled;
    myStream.getAudioTracks().forEach((track) => {
      track.enabled = nextEnabled;
    });
    setIsAudioEnabled(nextEnabled);
  }, [myStream, isAudioEnabled]);

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="room-page">
      {/* Top Left Status Badge */}
      <div className="status-badge-container">
        <div
          className={`status-badge ${remoteSocketId ? "status-badge--connected" : "status-badge--waiting"}`}
        >
          <span
            className={`status-dot ${remoteSocketId ? "status-dot--connected" : "status-dot--waiting"}`}
          />
          {remoteSocketId
            ? "Live — Connected"
            : "Waiting for someone to join..."}
        </div>
      </div>

      {/* Top Right Participants List */}
      {participants.length > 0 && (
        <div className="absolute top-6 right-6 z-50 flex flex-col items-end gap-2">
          <div className="px-5 py-4 bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl min-w-[220px]">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-4 flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              Participants ({participants.length})
            </h3>
            <div className="flex flex-col gap-3">
              {participants.map((p, i) => (
                <div key={p.id} className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-xs font-bold border border-indigo-500/30">
                    {p.email.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm text-white/90 font-medium leading-none">
                      {p.email.split('@')[0]}
                      {p.id === socket.id ? " (You)" : ""}
                    </span>
                    {i === 0 && (
                      <span className="text-[10px] text-emerald-400 font-semibold uppercase tracking-wide mt-1 leading-none">
                        Host
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Background Remote Video */}
      <div className="remote-video-container">
        {remoteStream ? (
          <video ref={remoteVideoRef} autoPlay playsInline />
        ) : (
          <div className="video-placeholder">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9A2.25 2.25 0 0013.5 5.25h-9A2.25 2.25 0 002.25 9.75v9A2.25 2.25 0 004.5 18.75z" />
            </svg>
            <p>Remote Camera Off</p>
          </div>
        )}
      </div>

      {/* Floating Local Video */}
      <div className="local-video-pip">
        {myStream ? (
          <video ref={myVideoRef} autoPlay playsInline muted />
        ) : (
          <div className="video-placeholder">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9A2.25 2.25 0 0013.5 5.25h-9A2.25 2.25 0 002.25 9.75v9A2.25 2.25 0 004.5 18.75z" />
            </svg>
            <p>You (Camera Off)</p>
          </div>
        )}
      </div>

      {/* Floating Control Bar */}
      {myStream && remoteSocketId && (
        <div className="control-bar">
          <button
            className={`btn-control ${isAudioEnabled ? 'on' : 'off'}`}
            onClick={toggleAudio}
            title={isAudioEnabled ? "Mute Microphone" : "Unmute Microphone"}
          >
            {isAudioEnabled ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="1" y1="1" x2="23" y2="23"/>
                <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/>
                <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
            )}
          </button>
          <button
            className={`btn-control ${isVideoEnabled ? 'on' : 'off'}`}
            onClick={toggleVideo}
            title={isVideoEnabled ? "Turn Off Camera" : "Turn On Camera"}
          >
            {isVideoEnabled ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 7l-7 5 7 5V7z"/>
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 2l20 20"/>
                <path d="M15 15H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3"/>
                <path d="M23 7l-7 5 7 5V7z"/>
                <path d="M11 5h4a2 2 0 0 1 2 2v2"/>
              </svg>
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export default RoomScreen;
