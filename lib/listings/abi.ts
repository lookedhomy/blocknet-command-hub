function hexBody(data: string): string | null {
  const body = data.startsWith("0x") || data.startsWith("0X") ? data.slice(2) : data;
  if (!/^[0-9a-fA-F]*$/.test(body) || body.length % 2 !== 0) return null;
  return body.toLowerCase();
}

export function decodeAbiUint(data: string): bigint | null {
  const body = hexBody(data);
  if (!body || body.length < 64) return null;
  return BigInt(`0x${body.slice(0, 64)}`);
}

export function decodeAbiText(data: string): string | null {
  const body = hexBody(data);
  if (!body) return null;
  if (body.length === 64) return ascii(body);
  if (body.length < 128) return null;
  const offset = Number(BigInt(`0x${body.slice(0, 64)}`));
  if (offset !== 32) return null;
  const length = Number(BigInt(`0x${body.slice(64, 128)}`));
  if (!Number.isInteger(length) || length < 1 || length > 128) return null;
  const chars = body.slice(128, 128 + length * 2);
  if (chars.length !== length * 2) return null;
  return ascii(chars);
}

function ascii(hex: string): string | null {
  const bytes: number[] = [];
  for (let index = 0; index < hex.length; index += 2) {
    const byte = Number.parseInt(hex.slice(index, index + 2), 16);
    if (byte === 0) continue;
    bytes.push(byte);
  }
  const text = new TextDecoder().decode(Uint8Array.from(bytes)).replace(/[\u0000-\u001f\u007f<>]/g, "").trim();
  return text || null;
}
