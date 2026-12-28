// No pacote da Lambda, __APP_VERSION__ é trocado no build; no servidor local vem de APP_VERSION; nos testes, 'dev'.
declare const __APP_VERSION__: string | undefined
export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : (process.env.APP_VERSION ?? 'dev')
