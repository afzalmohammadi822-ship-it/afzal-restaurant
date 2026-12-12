// Remplace `server.ts` dans le build normal : aucune base de démonstration n'y est embarquée.
const off = () => { throw new Error('Démonstration non disponible dans ce build.') }
export const initDemoDb = off
export const demoSession = off
export const demoFetch = off
export const setDemoRole = off
export const setDemoUser = off
