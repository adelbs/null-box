// Content-Security-Policy: fonte única. Usada pelo `vite preview` e repetida em infra/template.yaml (conferida por teste).
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // 'unsafe-inline' só em estilos: o Sonner (avisos) injeta um <style> ao carregar
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')
