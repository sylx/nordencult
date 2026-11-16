import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate'

/**
 * Text packed for the storage: gzip, then base64 (the storage holds strings). Packed text starts with PACKED;
 * anything else is taken as it is, so plain JSON can be unpacked too (a save written by hand, or by an older build)
 */
const PACKED = 'z1:'

const CHUNK = 0x8000

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += CHUNK) binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK))
  return btoa(binary)
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export const pack = (text: string): string => PACKED + toBase64(gzipSync(strToU8(text), { level: 6, mtime: 0 }))

/** Throws when the text is packed but broken */
export const unpack = (packed: string): string => (packed.startsWith(PACKED) ? strFromU8(gunzipSync(fromBase64(packed.slice(PACKED.length)))) : packed)
