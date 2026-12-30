/** Text the card's fonts can draw: no emoji (they'd come out as empty boxes), one line, at most `max` characters. */
export function cardText(text: string | null | undefined, max: number): string {
  const clean = (text ?? '')
    .replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|[\u{1F1E6}-\u{1F1FF}]|\u{FE0E}|\u{FE0F}|\u{200D}|\u{20E3}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  const chars = Array.from(clean)
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : clean
}
