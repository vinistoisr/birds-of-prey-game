// Picks a starting quality tier, then the game lowers render scale if frames run long.
const TIERS = {
  ultra: { tier: 'ultra', dpr: 2, msaa: 4, shadow: 4096, vol: 28, volScale: 0.5, dof: 28, density: 1, tex: 2048, reflect: 0.5, bloom: 6 },
  high: { tier: 'high', dpr: 1.5, msaa: 4, shadow: 2048, vol: 20, volScale: 0.5, dof: 22, density: 0.75, tex: 2048, reflect: 0.4, bloom: 6 },
  medium: { tier: 'medium', dpr: 1.3, msaa: 2, shadow: 2048, vol: 14, volScale: 0.34, dof: 16, density: 0.45, tex: 1024, reflect: 0.3, bloom: 5 },
  low: { tier: 'low', dpr: 1.05, msaa: 0, shadow: 1024, vol: 9, volScale: 0.25, dof: 12, density: 0.25, tex: 1024, reflect: 0, bloom: 5 },
};
export function pickQuality() {
  const p = new URLSearchParams(location.search).get('q') || localStorage.getItem('bop.q');
  if (p && TIERS[p]) return { ...TIERS[p], scale: 1 };
  const mobile = matchMedia('(pointer:coarse)').matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* keep default */ }
  let t = 'high';
  if (mobile) t = /iPhone|iPad/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 4) >= 6 ? 'medium' : 'low';
  else if (/SwiftShader|llvmpipe|Basic Render/i.test(gpu)) t = 'low';
  else if (/RTX (30[789]|40[789]|50[789])|RX (69|7[89]|90)|M[2-9] (Max|Ultra)/i.test(gpu)) t = 'ultra';
  else if (/Intel|UHD|Iris|Radeon\(TM\) Graphics/i.test(gpu) && !/Arc/i.test(gpu)) t = 'medium';
  return { ...TIERS[t], scale: 1, gpu, mobile };
}
