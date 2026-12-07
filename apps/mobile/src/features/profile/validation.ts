export function isValidDisplayName(value: string): boolean {
  const length = value.trim().length;
  return length >= 1 && length <= 40;
}

export function confirmsAccountDeletion(value: string, confirmationWord: string): boolean {
  return confirmationWord.length > 0 && value === confirmationWord;
}

export function isJpeg(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer);
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
