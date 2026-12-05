/**
 * Content Security Policy for the renderer. Production allows only bundled content.
 * Development additionally allows Vite's inline React refresh preamble and HMR socket.
 */
export function buildCsp(isDev: boolean): string {
  const directives: Record<string, string> = {
    'default-src': "'none'",
    'script-src': isDev ? "'self' 'unsafe-inline'" : "'self'",
    'style-src': "'self' 'unsafe-inline'",
    'img-src': "'self' data:",
    'font-src': "'self'",
    'connect-src': isDev ? "'self' ws://127.0.0.1:5173" : "'none'",
    'object-src': "'none'",
    'base-uri': "'none'",
    'form-action': "'none'",
  };
  return Object.entries(directives)
    .map(([name, value]) => `${name} ${value}`)
    .join('; ');
}
