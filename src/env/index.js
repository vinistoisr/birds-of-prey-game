// Lazy loader for the four worlds.
const L = { eagle: () => import('./river.js'), hawk: () => import('./meadow.js'), owl: () => import('./snow.js'), harris: () => import('./desert.js') };
export async function createEnv(id, q, onProgress) { return (await L[id]()).createEnv(q, onProgress); }
