const ICE_SERVERS = {
  iceServers: [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
      ],
    },
  ],
};

class PeerService {
  public peer!: RTCPeerConnection;
  private candidateQueue: RTCIceCandidateInit[] = [];

  constructor() {
    this._createPeer();
  }

  private _createPeer() {
    this.peer = new RTCPeerConnection(ICE_SERVERS);
    this.candidateQueue = [];
  }

  async getOffer() {
    const offer = await this.peer.createOffer();
    await this.peer.setLocalDescription(offer);
    return offer;
  }

  async getAnswer(offer: RTCSessionDescriptionInit) {
    await this.peer.setRemoteDescription(new RTCSessionDescription(offer));
    await this._flushCandidates();
    const answer = await this.peer.createAnswer();
    await this.peer.setLocalDescription(answer);
    return answer;
  }

  async setRemoteDescription(answer: RTCSessionDescriptionInit) {
    await this.peer.setRemoteDescription(new RTCSessionDescription(answer));
    await this._flushCandidates();
  }

  async addIceCandidate(candidate: RTCIceCandidateInit) {
    if (this.peer.remoteDescription) {
      await this.peer.addIceCandidate(new RTCIceCandidate(candidate));
    } else {
      this.candidateQueue.push(candidate);
    }
  }

  private async _flushCandidates() {
    for (const candidate of this.candidateQueue) {
      await this.peer.addIceCandidate(new RTCIceCandidate(candidate));
    }
    this.candidateQueue = [];
  }

  reset() {
    if (this.peer) {
      this.peer.close();
    }
    this._createPeer();
  }
}

export default new PeerService();
