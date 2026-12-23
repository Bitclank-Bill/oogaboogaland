// Loopback preview only. Mono at 24 kHz. Each socket packet holds 85 ms.
// At most three buffers in flight from the publisher. The listener drops
// stale audio instead of letting the room drift farther behind.
class BedroomPCM extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.sender = options.processorOptions.sender;
    this.free = [];
    this.queue = [];
    this.index = 0;
    if (this.sender) for (let i = 0; i < 3; i++) this.free.push(new Int16Array(2050));
    this.port.onmessage = ({ data }) => {
      if (this.sender) this.free.push(new Int16Array(data));
      else {
        if (this.queue.length === 3) { this.queue.shift(); this.index = 0; }
        this.queue.push(new Int16Array(data, 4));
      }
    };
  }
  process(inputs, outputs) {
    const out = outputs[0][0];
    if (this.sender) {
      const input = inputs[0][0], packet = this.free[0];
      if (!input || !packet) return true;
      for (let i = 0; i < input.length; i++) {
        out[i] = input[i];
        packet[2 + this.index++] = Math.round(Math.min(1, Math.max(-1, input[i])) * 32767);
      }
      if (this.index === 2048) {
        this.index = 0;
        this.free.shift();
        new DataView(packet.buffer).setUint32(0, 0x31414c42, true);
        this.port.postMessage(packet.buffer, [packet.buffer]);
      }
    } else if (this.queue.length) {
      const packet = this.queue[0];
      for (let i = 0; i < out.length; i++) out[i] = packet[this.index++] / 32768;
      if (this.index === packet.length) { this.index = 0; this.queue.shift(); }
    }
    return true;
  }
}
registerProcessor("bedroom-pcm", BedroomPCM);
