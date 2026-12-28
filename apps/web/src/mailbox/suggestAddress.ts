const CONSONANTS = 'bcdfgjlmnprstv'
const VOWELS = 'aeiou'

/** Endereço aleatório, fácil de ler e de ditar, como "tavomi38". Não vem do nome, para não dizer nada a quem o recebe. */
export function suggestAddress(taken: string[]): string {
  for (;;) {
    const n = [...crypto.getRandomValues(new Uint32Array(7))]
    const pick = (from: string, i: number) => from[n[i]! % from.length]!
    const address = [0, 2, 4].map(i => pick(CONSONANTS, i) + pick(VOWELS, i + 1)).join('') + (10 + n[6]! % 90)
    if (!taken.includes(address)) return address
  }
}
