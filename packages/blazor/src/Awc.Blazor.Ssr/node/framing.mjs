const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export async function* readFrames(stream, limit) {
  const header = Buffer.alloc(4);
  let headerBytes = 0;
  let payload;
  let payloadBytes = 0;
  for await (const chunk of stream) {
    let offset = 0;
    while (offset < chunk.length) {
      if (!payload) {
        const count = Math.min(4 - headerBytes, chunk.length - offset);
        chunk.copy(header, headerBytes, offset, offset + count);
        offset += count;
        headerBytes += count;
        if (headerBytes < 4) continue;
        const length = header.readUInt32BE();
        if (length === 0 || length > limit) throw new Error('Invalid frame length');
        payload = Buffer.allocUnsafe(length);
        payloadBytes = 0;
      }
      const count = Math.min(payload.length - payloadBytes, chunk.length - offset);
      chunk.copy(payload, payloadBytes, offset, offset + count);
      offset += count;
      payloadBytes += count;
      if (payloadBytes === payload.length) {
        const frame = payload;
        payload = undefined;
        headerBytes = 0;
        yield decoder.decode(frame);
      }
    }
  }
  if (headerBytes || payload) throw new Error('Truncated frame');
}

export async function writeFrame(stream, json) {
  const payload = Buffer.from(json);
  const frame = Buffer.allocUnsafe(payload.length + 4);
  frame.writeUInt32BE(payload.length);
  payload.copy(frame, 4);
  await new Promise((resolve, reject) => {
    stream.write(frame, error => error ? reject(error) : resolve());
  });
}
