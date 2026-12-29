function watchMapFeed(path, interval, apply) {
  const base = (window.TRANSIT_CONFIG?.modelApiUrl || "").replace(/\/$/, "");
  let timer,
    loading = false,
    active = false,
    next = 0;
  async function poll() {
    if (!active || loading) return;
    if (!base) { apply({}); return; }
    if (Date.now() >= next) {
      loading = true;
      let readings = {};
      try {
        const response = await fetch(base + path, {
          cache: "no-store",
          signal: AbortSignal.timeout(13000),
        });
        if (response.ok) readings = await response.json();
      } catch {
        // Missing speeds use the neutral animation parameters in parking-3d.js.
      } finally {
        loading = false;
      }
      if (!active) return;
      next = Date.now() + interval;
      apply(readings || {});
    }
    if (active) timer = setTimeout(poll, Math.max(100, next - Date.now()));
  }
  return (enabled) => {
    active = enabled;
    clearTimeout(timer);
    if (active) poll();
  };
}
