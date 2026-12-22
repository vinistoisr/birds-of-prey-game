// Lazy loader for the three worlds.
const L = { eagle: () => import('./river.js'), hawk: () => import('./meadow.js'), owl: () => import('./snow.js') };
export async function createEnv(id, q, onProgress) { return (await L[id]()).createEnv(q, onProgress); }
