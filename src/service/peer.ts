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

  constructor() {
    this._createPeer();
  }

  private _createPeer() {
    this.peer = new RTCPeerConnection(ICE_SERVERS);
  }

  async getOffer() {
    const offer = await this.peer.createOffer();
    await this.peer.setLocalDescription(offer);
    return offer;
  }

  async getAnswer(offer: RTCSessionDescriptionInit) {
    await this.peer.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await this.peer.createAnswer();
    await this.peer.setLocalDescription(answer);
    return answer;
  }

  async setRemoteDescription(answer: RTCSessionDescriptionInit) {
    await this.peer.setRemoteDescription(new RTCSessionDescription(answer));
  }

  reset() {
    if (this.peer) {
      this.peer.close();
    }
    this._createPeer();
  }
}

export default new PeerService();
