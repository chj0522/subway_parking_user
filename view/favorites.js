(() => {
  const KEY='station-parking-favorites-v1';
  const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9L12 3Z"/></svg>';
  const places=[
    {id:'station-gangnam',kind:'station',target:0,name:'강남역',description:'2호선 · 신분당선',area:'서울 강남구',symbol:'역',label:'지하철',href:'station.html?target=0'},
    {id:'station-yeouido',kind:'station',target:1,name:'여의도역',description:'5호선 · 9호선',area:'서울 영등포구',symbol:'역',label:'지하철',href:'station.html?target=1'},
    {id:'parking-1',kind:'parking',target:0,name:'여의도 한강공원 제1주차장',description:'원효대교 남단 · 63빌딩 앞',area:'여의도 한강공원',symbol:'P',label:'주차장',href:'parking.html?target=0'},
    {id:'parking-3',kind:'parking',target:1,name:'여의도 한강공원 제3주차장',description:'서강대교 남단',area:'여의도 한강공원',symbol:'P',label:'주차장',href:'parking.html?target=1'}
  ];
  const byId=new Map(places.map(place=>[place.id,place]));
  let saved=[],filter='all',toastTimer;
  function read(){try{const value=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(value)?[...new Set(value.filter(id=>byId.has(id)))]:[];}catch{return [];}}
  saved=read();
  const toast=document.createElement('div');toast.className='favorites-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.hidden=true;document.body.append(toast);
  function announce(message,error=false){clearTimeout(toastTimer);toast.setAttribute('role',error?'alert':'status');toast.dataset.error=String(error);toast.textContent=message;toast.hidden=false;toastTimer=setTimeout(()=>toast.hidden=true,error?6500:3200);}
  function toggleButton(place,compact=false,explicit=false){return `<button type="button" class="favorite-toggle${compact?' favorite-toggle-compact':''}" data-favorite-id="${place.id}"${explicit?' data-favorite-explicit="true"':''} aria-pressed="false" aria-label="${place.name} 즐겨찾기 추가">${star}${compact?'':`<span data-favorite-button-text>${explicit?'즐겨찾기 추가':'즐겨찾기'}</span>`}</button>`;}
  function syncButtons(){document.querySelectorAll('[data-favorite-id]').forEach(button=>{const place=byId.get(button.dataset.favoriteId);if(!place)return;const active=saved.includes(place.id);button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',`${place.name} 즐겨찾기 ${active?'해제':'추가'}`);button.title=`${place.name} 즐겨찾기 ${active?'해제':'추가'}`;const text=button.querySelector('[data-favorite-button-text]');if(text)text.textContent=button.hasAttribute('data-favorite-explicit')?(active?'즐겨찾기 해제':'즐겨찾기 추가'):(active?'저장됨':'즐겨찾기');});}
  function syncNavigation(){document.querySelectorAll('.favorites-nav-link').forEach(link=>{link.setAttribute('aria-label',`즐겨찾기${saved.length?' ('+saved.length+'개)':''}`);const badge=link.querySelector('.favorite-count');if(badge){badge.textContent=String(saved.length);badge.hidden=saved.length===0;}});}
  function card(place,catalog=false){return `<article class="favorite-place-card${catalog?' favorite-catalog-card':''}" data-place-id="${place.id}"><a class="favorite-place-open" href="${place.href}" aria-label="${place.name} 예측 바로 보기"><div class="favorite-card-top"><span class="favorite-place-symbol" data-kind="${place.kind}">${place.symbol}</span><span class="favorite-kind">${place.label}</span></div><h3>${place.name}</h3><p>${place.description}</p><div class="favorite-card-bottom"><span>${catalog?place.area:'예측 화면 바로 보기'}</span><b aria-hidden="true">↗</b></div></a>${toggleButton(place,true)}</article>`;}
  function renderSaved(){
    const list=document.querySelector('#favorites-list');if(!list)return;
    const visible=saved.map(id=>byId.get(id)).filter(place=>filter==='all'||place.kind===filter);
    list.innerHTML=visible.map(place=>card(place)).join('');
    document.querySelector('#favorites-total').textContent=String(saved.length).padStart(2,'0');
    document.querySelectorAll('[data-favorite-filter]').forEach(button=>{const kind=button.dataset.favoriteFilter;button.setAttribute('aria-pressed',String(kind===filter));button.querySelector('span').textContent=String(saved.filter(id=>kind==='all'||byId.get(id).kind===kind).length);});
    const empty=document.querySelector('#favorites-empty');empty.hidden=visible.length>0;
    document.querySelector('#favorites-empty-title').textContent=saved.length===0?'자주 가는 곳을 저장해 보세요':filter==='station'?'저장한 지하철역이 없습니다':'저장한 주차장이 없습니다';
    document.querySelector('#favorites-empty-description').textContent=saved.length===0?'아래 장소의 별을 누르면 이곳에서 바로 열 수 있습니다.':'아래에서 자주 이용하는 장소를 추가해 보세요.';
  }
  function renderHome(){
    let section=document.querySelector('#home-favorites');
    if(!section){const collection=document.querySelector('.home-main .collection-top');if(!collection)return;section=document.createElement('section');section.id='home-favorites';section.className='home-favorites';section.setAttribute('aria-labelledby','home-favorites-title');section.innerHTML='<div class="home-favorites-heading"><h2 id="home-favorites-title">자주 가는 곳</h2><a href="favorites.html">즐겨찾기 전체 보기 ↗</a></div><div class="home-favorites-links"></div>';collection.before(section);}
    section.hidden=saved.length===0;
    section.querySelector('.home-favorites-links').innerHTML=saved.map(id=>{const place=byId.get(id);return `<a href="${place.href}"><span class="home-favorite-symbol" aria-hidden="true">${place.symbol}</span>${place.name}<span aria-hidden="true">↗</span></a>`;}).join('');
  }
  function syncDetail(){
    const screen=document.body.dataset.screen;if(screen!=='station'&&screen!=='parking')return;
    const selected=document.querySelector(`#${screen}-filter [aria-pressed="true"]`);
    const target=selected?selected.dataset[screen]:new URLSearchParams(location.search).get('target')==='1'?'1':'0';
    const place=places.find(item=>item.kind===screen&&item.target===Number(target));if(!place)return;
    const hero=document.querySelector('main .hero');if(!hero)return;
    const host=screen==='parking'?(document.querySelector('#parking-favorite-selection')||hero):hero;
    if(screen==='parking'){
      const title=host.querySelector('[data-parking-favorite-name]');if(title)title.textContent=place.name;
      if(host!==hero)hero.querySelector('.detail-favorite-action')?.remove();
    }
    let holder=host.querySelector('.detail-favorite-action');if(!holder){holder=document.createElement('div');holder.className='detail-favorite-action';host.append(holder);}
    const existing=holder.querySelector('[data-favorite-id]');if(existing?.dataset.favoriteId!==place.id)holder.innerHTML=toggleButton(place,false,screen==='parking');
  }
  function attachMapButtons(){document.querySelectorAll('.destination-list > .destination-card').forEach(link=>{
    const url=new URL(link.href),kind=url.pathname.endsWith('/station.html')?'station':url.pathname.endsWith('/parking.html')?'parking':null;if(!kind)return;
    const target=url.searchParams.get('target')==='1'?1:0,place=places.find(item=>item.kind===kind&&item.target===target);if(!place)return;
    const wrapper=document.createElement('div');wrapper.className='favorite-destination';wrapper.dataset.favoriteKind=kind;link.before(wrapper);wrapper.append(link);wrapper.insertAdjacentHTML('beforeend',toggleButton(place,true));
  });}
  function refresh(){renderSaved();renderHome();syncDetail();syncButtons();syncNavigation();}
  const catalog=document.querySelector('#favorites-catalog');if(catalog)catalog.innerHTML=places.map(place=>card(place,true)).join('');
  attachMapButtons();refresh();
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-favorite-id]');
    if(button){
      const place=byId.get(button.dataset.favoriteId);if(!place)return;
      const current=read(),removing=current.includes(place.id),next=removing?current.filter(id=>id!==place.id):[...current,place.id];
      try{localStorage.setItem(KEY,JSON.stringify(next));}catch{announce('저장하지 못했습니다. 브라우저의 사이트 저장소 설정을 확인해 주세요.',true);return;}
      const fromSaved=Boolean(button.closest('#favorites-list'));saved=next;refresh();
      if(fromSaved){const focus=document.querySelector('#favorites-list [data-favorite-id]')||document.querySelector('[data-favorite-filter][aria-pressed="true"]');focus?.focus({preventScroll:true});}
      announce(`${place.name}${removing?' 즐겨찾기를 해제했습니다.':'을 즐겨찾기에 저장했습니다.'}`);
      window.dispatchEvent(new CustomEvent('favorites-change',{detail:[...saved]}));return;
    }
    const tab=event.target.closest('[data-favorite-filter]');if(tab){filter=tab.dataset.favoriteFilter;renderSaved();syncButtons();return;}
    if(event.target.closest('#station-filter button, #parking-filter button')){syncDetail();syncButtons();}
  });
  window.addEventListener('storage',event=>{if(event.key===KEY||event.key===null){saved=read();refresh();}});
})();
