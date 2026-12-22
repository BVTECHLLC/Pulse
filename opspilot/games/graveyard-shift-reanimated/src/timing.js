// A background tab or cold shader compilation must never skip a boss warning.
export function frameSlices(delta) {
  const elapsed=Number.isFinite(delta)?Math.min(.16,Math.max(0,delta)):0;
  const steps=Math.max(1,Math.ceil(elapsed/.043));
  return {steps,dt:elapsed/steps};
}
export function pixelLimit(preset,w,h,dpr) {
  const pixels=preset==='low'?480000:preset==='high'?3500000:1450000;
  return Math.min(dpr,preset==='low'?1:preset==='high'?1.75:1.4,
    Math.sqrt(pixels/Math.max(1,w*h)));
}
