/** A reversible text transform; its output is never certified evidence. */
export function decodeCaesar(text: string, shift: number): string {
  if (!Number.isInteger(shift) || shift < 0 || shift > 25)
    throw new Error("Choose a rotation from 0 to 25.");
  return text.replace(/[a-z]/gi, (c) => {
    const base = c >= "a" && c <= "z" ? 97 : 65;
    return String.fromCharCode(
      base + ((c.charCodeAt(0) - base - shift + 26) % 26),
    );
  });
}
