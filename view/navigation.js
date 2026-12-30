(() => {
  const portal = document.body.classList.contains('portal');
  const prefix = '';
  const nav = document.querySelector('.portal-nav') || document.createElement('nav');
  nav.className = 'portal-nav';
  nav.setAttribute('aria-label', '서비스 탐색');
  nav.innerHTML = `<details><summary>지하철 <span>⌄</span></summary><div class="nav-dropdown"><a class="nav-map-link" href="${prefix}station-map.html">서울 지하철 노선도 <span>↗</span></a><a href="${prefix}station.html?target=0">강남역 <small>2호선 · 신분당선</small></a><a href="${prefix}station.html?target=1">여의도역 <small>5호선 · 9호선</small></a></div></details><details><summary>주차장 <span>⌄</span></summary><div class="nav-dropdown"><a class="nav-map-link" href="${prefix}parking-map.html">여의도 한강공원 <span>↗</span></a><a href="${prefix}parking.html?target=0">여의도 한강공원 제1주차장</a><a href="${prefix}parking.html?target=1">여의도 한강공원 제3주차장</a></div></details>`;
  const screen = document.body.dataset.screen || '';
  const selected = screen.startsWith('station') ? 0 : screen.startsWith('parking') ? 1 : -1;
  if (selected >= 0) nav.querySelectorAll('summary')[selected].classList.add('current-service');
  const favoriteLink=document.createElement('a');
  favoriteLink.href='favorites.html';
  favoriteLink.className='favorites-nav-link'+(screen==='favorites'?' current-service':'');
  favoriteLink.setAttribute('aria-label','즐겨찾기');
  favoriteLink.title='즐겨찾기';
  if(screen==='favorites')favoriteLink.setAttribute('aria-current','page');
  favoriteLink.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9L12 3Z"/></svg><span class="favorite-nav-text">즐겨찾기</span><span class="favorite-count" hidden>0</span>';
  nav.append(favoriteLink);
  if (!portal) {
    document.body.classList.add('top-navigation');
    window.StationTheme?.sync();
    const top = document.querySelector('header .top');
    top?.append(nav);
    const brand = document.querySelector('.brand');
    if (brand) {
      brand.className = 'wordmark';
      brand.href = 'index.html';
      brand.setAttribute('aria-label', 'Station & Parking 첫 화면');
      brand.innerHTML = 'S<span>●</span>P <small>STATION & PARKING</small>';
    }
    document.querySelector('.layout > aside:first-child:not(.right-panel)')?.remove();
    const support = document.createElement('div');
    support.className = 'support-links';
    support.innerHTML = '<a href="contact.html">문의</a><a href="notices.html">공지사항</a><a href="bug-report.html">오류 신고</a>';
    top?.append(support);
    const main = document.querySelector('main');
    if (main) {
      const trail = document.createElement('div');
      trail.className = 'page-trail';
      trail.innerHTML = `<a href="index.html#seoul">서비스 선택</a><span>/</span>${selected >= 0 ? `<a href="${selected === 0 ? 'station-map.html' : 'parking-map.html'}">${selected === 0 ? '지하철' : '주차장'}</a><span>/</span>` : ''}<span>${document.title.split('|')[0].trim()}</span>`;
      main.prepend(trail);
      const hero = main.querySelector('.hero > div');
      if (hero && !hero.querySelector('.eyebrow')) {
        const eyebrow = document.createElement('div');
        eyebrow.className = 'eyebrow';
        eyebrow.textContent = selected === 0 ? 'SEOUL METRO / CITY IN MOTION' : selected === 1 ? 'HANGANG PARK / CITY IN MOTION' : 'STATION & PARKING / SUPPORT';
        hero.prepend(eyebrow);
      }
    }
    const footer = document.createElement('footer');
    footer.className = 'portal-footer';
    footer.innerHTML = '<a href="index.html#seoul">SEOUL IN MOTION ↗</a><div class="footer-support"><a href="contact.html">문의</a><a href="notices.html">공지사항</a><a href="bug-report.html">오류 신고</a></div><span><i></i> CONNECTED TO YOUR CITY</span>';
    document.body.append(footer);
  }
  const appearance = document.createElement('button');
  appearance.type = 'button';
  appearance.className = 'appearance-toggle';
  appearance.dataset.appearanceToggle = '';
  document.querySelector(portal ? '.portal-header' : 'header .top')?.append(appearance);
  window.StationTheme?.sync();
  const details = [...nav.querySelectorAll('details')];
  details.forEach(item => item.addEventListener('toggle', () => {
    if (item.open) details.forEach(other => { if (other !== item) other.open = false; });
  }));
  document.addEventListener('click', event => { if (!nav.contains(event.target)) details.forEach(item => item.open = false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') details.forEach(item => item.open = false); });
})();
