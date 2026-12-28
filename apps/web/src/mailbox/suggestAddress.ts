const CONSONANTS = 'bcdfgjlmnprstv'
const VOWELS = 'aeiou'
const SMALL_WORDS = new Set(['a', 'o', 'e', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no'])
const MAX_NAME = 24

export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!

/** Só letras e números do nome, sem acentos e sem as palavras de ligação */
function fromName(name: string): string {
  const words = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  const main = words.filter(w => !SMALL_WORDS.has(w))
  return (main.length ? main : words).join('').slice(0, MAX_NAME)
}

/** Para nome sem nenhuma letra que sirva: três sílabas, sempre as mesmas para a mesma semente */
function invented(seed: number): string {
  let rest = seed
  const pick = (from: string) => { const c = from[rest % from.length]!; rest = Math.floor(rest / from.length); return c }
  return Array.from({ length: 3 }, () => pick(CONSONANTS) + pick(VOWELS)).join('')
}

/**
 * Endereço que lembra o nome e termina em um número: "Loja de tênis" → lojatenis38. O número vem da semente, para não mudar
 * enquanto a pessoa digita; ele evita que o endereço seja adivinhado só pelo nome do serviço.
 */
export function suggestAddress(name: string, seed: number, taken: string[]): string {
  const base = fromName(name) || invented(seed)
  for (let i = 0; ; i++) {
    // Os 90 números de dois dígitos e, se todos já existirem, os seguintes
    const address = base + (i < 90 ? 10 + (seed + i) % 90 : 10 + i)
    if (!taken.includes(address)) return address
  }
}
