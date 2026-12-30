(() => {
  const key = 'station-theme';
  let current = 'dark';
  try { const saved = localStorage.getItem(key); if (saved === 'light' || saved === 'dark') current = saved; } catch {}
  function sync() {
    document.documentElement.dataset.theme = current;
    document.documentElement.style.colorScheme = current;
    if (document.body) document.body.dataset.theme = current;
    document.querySelectorAll('[data-appearance-toggle]').forEach(button => {
      const dark = current === 'dark';
      button.setAttribute('aria-pressed', String(dark));
      button.setAttribute('aria-label', dark ? '라이트 모드로 전환' : '다크 모드로 전환');
      button.title = dark ? '라이트 모드로 전환' : '다크 모드로 전환';
      button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">${dark ? '<path d="M20.5 13.2A8.5 8.5 0 0 1 10.8 3.5a8.5 8.5 0 1 0 9.7 9.7Z"/>' : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'}</svg><span>${dark ? '다크' : '라이트'}</span>`;
    });
  }
  function set(value, persist = true) {
    current = value === 'light' ? 'light' : 'dark';
    if (persist) { try { localStorage.setItem(key, current); } catch {} }
    sync();
    window.dispatchEvent(new CustomEvent('appearance-change', {detail: current}));
  }
  // Match scene materials to their original colors so repeated toggles are reversible.
  function bindScene(scene, renderer, camera, palette) {
    const materials = new Map();
    const instances = [];
    scene.traverse(object => {
      if (object.isInstancedMesh && object.instanceColor) {
        const color = new window.THREE.Color();
        for (let i = 0; i < object.count; i++) {
          object.getColorAt(i, color);
          const original = color.getHex();
          if (Object.hasOwn(palette, original)) instances.push({object, index: i, original});
        }
      }
      const list = Array.isArray(object.material) ? object.material : [object.material];
      list.forEach(material => {
        if (material?.color && !materials.has(material)) {
          const original = material.color.getHex();
          if (Object.hasOwn(palette, original)) materials.set(material, original);
        }
      });
    });
    function update() {
      const light = current === 'light';
      scene.background?.setHex(light ? 0xe0edf3 : 0x071521);
      materials.forEach((original, material) => material.color.setHex(light ? palette[original] : original));
      const color = new window.THREE.Color();
      instances.forEach(({object, index, original}) => {
        object.setColorAt(index, color.setHex(light ? palette[original] : original));
        object.instanceColor.needsUpdate = true;
      });
      renderer.render(scene, camera);
    }
    window.addEventListener('appearance-change', update);
    update();
  }
  window.StationTheme = {set, sync, bindScene, get current() {return current;}};
  sync();
  document.addEventListener('DOMContentLoaded', sync);
  document.addEventListener('click', event => {
    if (event.target.closest('[data-appearance-toggle]')) set(current === 'dark' ? 'light' : 'dark');
  });
  window.addEventListener('storage', event => {
    if (event.key === key) set(event.newValue, false);
  });
})();
