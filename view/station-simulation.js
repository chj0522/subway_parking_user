(() => {
  const host=document.querySelector('#station-simulation');if(!host)return;
  const $=selector=>document.querySelector(selector),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const presets={free:16,moderate:44,busy:88},CAPACITY=100;
  let latest=null,signature='',manual=null,playing=!reduced.matches,speed=1,target=44,level='moderate',engine=null;
  function presentation() {
    if(!latest)return;
    const total=(latest.boarding||0)+(latest.alighting||0);
    if(manual){target=presets[manual];level=manual;}
    else if(latest.hasPrediction){target=total===0?0:Math.round(12+76*Math.min(1,total/Math.max(total,latest.referenceTotal||1)));level=target>=65?'busy':target>=30?'moderate':'free';}
    else {const hour=latest.minute/60,rush=Math.max(0,1-Math.abs(hour-8)/3,1-Math.abs(hour-18)/3);target=Math.round(18+60*rush);level=target>=65?'busy':target>=30?'moderate':'free';}
    const label={free:'여유',moderate:'보통',busy:'혼잡'}[level],sample=manual!==null||!latest.hasPrediction;
    const time=String(Math.floor(latest.minute/60)).padStart(2,'0')+':'+String(latest.minute%60).padStart(2,'0');
    const source=manual?'혼잡도 미리보기 · 예시 동선':latest.hasPrediction?(latest.estimate?'관리자 게시 학습 모델 예측 · 과거 관측 패턴 기반 · 신규 실측 미입력':latest.partial?'일부 노선 예측 규모에 비례한 표현':'승하차 예측 규모에 비례한 표현'):latest.demo?'예시 이력 기반 · 예시 동선':'예측 데이터 미수집 · 시간대별 예시';
    $('#station-flow-source').textContent=`${latest.name} · ${latest.day} ${time} · ${source}`;
    $('#station-flow-level').textContent=label;$('#station-flow-level').dataset.level=level==='free'?'free':level==='moderate'?'moderate':'busy';
    document.querySelectorAll('[data-station-crowd]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.stationCrowd===manual)));
    $('#station-flow-play').setAttribute('aria-pressed',String(playing));$('#station-flow-play').textContent=playing?'Ⅱ 일시정지':'▷ 재생';
    host.dataset.target=String(target);host.dataset.source=sample?'example':latest.partial?'partial-prediction':'prediction';host.dataset.level=level;
    host.setAttribute('aria-label',`${latest.name} 역사 입체 흐름, ${label}, ${target}명으로 축약한 ${sample?'예시':'예측 규모'} 표현`);
    $('#station-flow-accessible').textContent=`${latest.name}, ${label} 단계, 장면 속 ${target}명. ${playing?'사람 흐름 재생 중':'일시정지'}.`;
  }
  function apply(){presentation();engine?.apply(target);}
  window.StationSimulation={update(data){
    const contextChanged=!latest||latest.index!==data.index||latest.day!==data.day||latest.minute!==data.minute;
    const key=[data.index,data.day,data.minute,data.boarding,data.alighting,data.referenceTotal,data.hasPrediction,data.partial,data.estimate,data.demo].join(':');
    latest={...data};if(signature===key)return;signature=key;
    if(contextChanged)manual=null;
    // Background forecast refreshes must not replace the user's crowd preview.
    if(manual&&!contextChanged){presentation();return;}
    apply();
  }};
  $('#station-flow-play').onclick=()=>{playing=!playing;presentation();engine?.wake?.();};
  $('#station-flow-speed').onclick=()=>{speed=speed===1?2:1;$('#station-flow-speed').textContent=speed+'×';$('#station-flow-speed').setAttribute('aria-label',`재생 속도 ${speed}배`);};
  document.querySelectorAll('[data-station-crowd]').forEach(button=>button.onclick=()=>{manual=button.dataset.stationCrowd;apply();});
  $('#station-flow-follow').onclick=()=>{manual=null;apply();};
  reduced.addEventListener('change',event=>{if(event.matches){playing=false;presentation();engine?.wake?.();}});
  function fallback(){
    host.dataset.renderer='fallback';playing=false;
    $('#station-flow-play').disabled=true;$('#station-flow-speed').disabled=true;
    $('#station-train-state').textContent='평면 흐름 안내';
    engine={apply(count){
      const people=Array.from({length:count},(_,i)=>{const upper=i%3===0,x=upper?30+(i*17%115):25+(i*19%135),y=upper?27+(i*7%21):85+(i*11%30);return `<g transform="translate(${x} ${y})"><circle cy="-2" r="1.7" fill="#e6b58d"/><path d="M-1.5 0h3l.5 5h-4Z" fill="${i%2?'#3d8fb8':'#d8a54f'}"/><path d="M-1 5v3m2 -3v3" stroke="#35556b" stroke-width="1.2"/></g>`;}).join('');
      host.innerHTML=`<svg class="station-simulation-fallback" viewBox="0 0 200 145" role="img" aria-label="개찰구와 에스컬레이터를 지나는 사람들"><rect width="200" height="145" fill="#d8e8f1"/><path d="M8 70h184v62H8Z" fill="#d2dbdd"/><path d="M8 10h184v50H8Z" fill="#f2f6f6" stroke="#9cb6c7"/><text x="14" y="21" font-size="6" fill="#2c526d">${latest?.name||'지하철'} · 대합실</text><path d="M140 55l25 43m-10 -43 25 43" stroke="#547a8f" stroke-width="9"/><path d="M140 55l25 43m-10 -43 25 43" stroke="#d9e7ed" stroke-width="5" stroke-dasharray="2 2"/>${[29,39,49,59].map(y=>`<rect x="62" y="${y}" width="13" height="4" rx="1" fill="#6d929e"/>`).join('')}<rect x="10" y="121" width="180" height="18" rx="3" fill="#3c86b4"/>${[24,65,106,147].map(x=>`<rect x="${x}" y="124" width="19" height="11" rx="1" fill="#b7d7e5"/>`).join('')}${people}<text x="15" y="77" font-size="5" fill="#315773">개찰구 → 내려가기 → 승차 / 하차 → 올라가기 → 출구</text></svg>`;
      $('#station-flow-people').textContent=String(count);$('#station-flow-gates').textContent=String(Math.round(count*.2));$('#station-flow-waiting').textContent=String(Math.round(count*.35));$('#station-flow-doors').textContent='—';host.dataset.people=String(count);presentation();
    }};if(latest)apply();
  }
  try {
    const T=window.THREE;if(!T)throw Error('Three unavailable');
    const renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.14;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    const scene=new T.Scene();scene.background=new T.Color(0x071521);
    const camera=new T.OrthographicCamera(-55,55,40,-40,.1,500);
    const sun=new T.DirectionalLight(0xfff2da,3);sun.position.set(-40,85,40);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-60,right:60,top:55,bottom:-55,near:1,far:180});sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.08;sun.shadow.bias=-.0001;
    scene.add(sun,new T.HemisphereLight(0xdbefff,0x607787,1.55));host.replaceChildren(renderer.domElement);host.dataset.renderer='webgl';
    const materials=new Map(),cube=new T.BoxGeometry(1,1,1);
    function mat(color,roughness=.75,metalness=0){const key=[color,roughness,metalness].join(':');if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,roughness,metalness}));return materials.get(key);}
    function box(x,y,z,w,h,d,color,parent=scene){const mesh=new T.Mesh(cube,mat(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
    function cylinder(x,y,z,r,h,color,parent=scene){const mesh=new T.Mesh(new T.CylinderGeometry(r,r,h,12),mat(color));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
    const platformMaterial=mat(0xa0b2bc),concourseMaterial=mat(0xb9c8d1),wallMaterial=mat(0xd1dce2),accentMaterial=new T.MeshStandardMaterial({color:0x21ab76,roughness:.6});
    const base=box(0,-1.5,-.5,78,2,59,0x314d62);const platform=box(0,-.55,3,74,1.1,30,0xa0b2bc);platform.material=platformMaterial;
    const concourse=box(0,9.35,-18,74,1.3,20,0xb9c8d1);concourse.material=concourseMaterial;
    const rearWall=box(0,12.8,-28,75,5.6,.65,0xd1dce2);rearWall.material=wallMaterial;
    const sideWall=box(37,12.3,-18,.6,4.6,20,0xd1dce2);sideWall.material=wallMaterial;
    box(0,15.1,-27.62,74,.3,.08,0x284f6d).material=accentMaterial;
    box(0,9.3,-7.9,74,.4,.12,0x284f6d).material=accentMaterial;
    for(const x of [-32,32])box(x,4.5,-24,1.2,9,1.2,0x728c9b);
    // Tile joints and a bright platform safety strip make the two levels readable.
    for(let x=-34;x<36;x+=4){box(x,.012,2,.025,.025,29,0x718b9a);box(x,10.012,-18,.025,.025,19,0x8ba2b1);box(x,12.6,-27.62,.025,4.7,.03,0xa4b9c7);}
    for(let z=-10;z<18;z+=4)box(0,.013,z,73,.025,.025,0x718b9a);
    for(let z=-26;z<-7;z+=4)box(0,10.013,z,73,.025,.025,0x8ba2b1);
    box(0,.04,16.7,74,.08,.75,0xecc753);
    const tactile=new T.InstancedMesh(new T.CylinderGeometry(.055,.055,.04,6),mat(0xa58b3a),212),tactileDummy=new T.Object3D();let tactileIndex=0;
    for(let x=-36;x<37;x+=.7)for(const z of [16.5,16.85]){tactileDummy.position.set(x,.105,z);tactileDummy.updateMatrix();tactile.setMatrixAt(tactileIndex++,tactileDummy.matrix);}tactile.count=tactileIndex;scene.add(tactile);
    box(0,-.65,22.8,78,.25,9,0x364653);
    for(const z of [21.1,24.5])box(0,-.22,z,78,.25,.2,0xb5c5ca);
    for(let x=-38;x<40;x+=1.8)box(x,-.39,22.8,.35,.18,5.5,0x5b696f);
    function labelTexture(text,color='#254c68',background='#eef7fb',size=64){const c=document.createElement('canvas');c.width=1024;c.height=192;const ctx=c.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,1024,192);ctx.font=`bold ${size}px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(text,512,100);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;}
    const stationSign=new T.Mesh(new T.PlaneGeometry(28,4.1),new T.MeshBasicMaterial({map:labelTexture('강남역  GANGNAM')}));stationSign.position.set(-4,13,-27.58);scene.add(stationSign);
    function wallSign(text,x,y,z,w,h,color='#e9f4fa',background='#22435a'){const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:labelTexture(text,color,background,54)}));mesh.position.set(x,y,z);scene.add(mesh);return mesh;}
    wallSign('나가는 곳  EXIT →',24,13.5,-27.57,15,2.3,'#ffe494','#17364d');
    wallSign('승차권 · 교통카드',-25,14,-27.56,14,1.8);
    for(const x of [-28,-22]){box(x,11.6,-25.5,3.8,3.1,2,0x326382);box(x,12,-24.43,2.7,1.4,.1,0x162f48);box(x,12.1,-24.36,2.1,.8,.05,0x76c8de);box(x,10.9,-24.4,2,.15,.1,0x9eb4c1);}
    // Three independent gate lanes: two entering, one leaving the paid area.
    const gates=[{z:-22.5,flow:'in',busy:null},{z:-17.5,flow:'in',busy:null},{z:-12.5,flow:'out',busy:null}];
    for(const z of [-25,-20,-15,-10]){box(-10,10.95,z,4.2,1.9,1.25,0xa8bdc5);box(-10,12.0,z,3.8,.18,1.05,0x4e7282);box(-10.5,12.13,z,.8,.08,.7,0x173b4a);}
    gates.forEach(gate=>{
      gate.flaps=[];
      for(const side of [-1,1]){const pivot=new T.Group();pivot.position.set(-9.7,11.3,gate.z+side*1.78);const mesh=box(0,0,-side*.6,.18,1.2,1.2,0x57a1ab,pivot);mesh.material=new T.MeshStandardMaterial({color:0x68bcc4,transparent:true,opacity:.72,roughness:.3});scene.add(pivot);gate.flaps.push({pivot,side});}
      gate.led=cylinder(-10.6,12.19,gate.z+(gate.flow==='in'?-1.64:1.64),.18,.07,0x4dcfa0);gate.led.material=gate.led.material.clone();
    });
    wallSign('개찰구  GATES',-10,14.5,-27.54,12,1.2,'#35637a','#e4f1f7');
    // Paired escalators connect the upper concourse to the platform.
    const escalators=[];
    for(const [x,direction] of [[14,'down'],[21,'up']]) {
      const length=Math.hypot(10,21),slope=Math.atan2(10,21);
      const deck=box(x,4.45,.5,4.7,1.2,length,0x5c7e8c);deck.rotation.x=slope;
      const stepMesh=new T.InstancedMesh(new T.BoxGeometry(3.35,.22,.62),mat(0x98b3bf,.48,.2),28);stepMesh.castShadow=stepMesh.receiveShadow=true;stepMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(stepMesh);
      for(const side of [-1,1]) {
        const edge=x+side*2.15;
        const railPoints=[new T.Vector3(edge,11.3,-12),new T.Vector3(edge,11.3,-10),new T.Vector3(edge,1.3,11),new T.Vector3(edge,1.3,13)];
        const railPath=new T.CatmullRomCurve3(railPoints,false,'centripetal');
        const rail=new T.Mesh(new T.TubeGeometry(railPath,32,.16,7,false),mat(0x284858));rail.castShadow=true;scene.add(rail);
        const sidePanel=box(edge,5.5,.5,.16,1.8,length,0x97b7c4);sidePanel.rotation.x=slope;sidePanel.material=new T.MeshStandardMaterial({color:0x9bcedc,transparent:true,opacity:.54,roughness:.3});
      }
      box(x,10.05,-11,4.3,.1,2.4,0x7c9ba9);box(x,.08,12,4.3,.15,2.4,0x7c9ba9);
      escalators.push({x,direction,steps:stepMesh});
    }
    // A few station fixtures keep the cutaway recognisable without blocking the routes.
    for(const x of [-34,32]){box(x,.5,9,3.4,1,5.5,0x9aaca7);box(x,1.02,9,2.9,.12,5,0x4d7651);for(const z of [7.7,10.3]){const crown=new T.Mesh(new T.IcosahedronGeometry(.95,1),mat(0x639047));crown.position.set(x,1.8,z);crown.scale.y=.8;crown.castShadow=true;scene.add(crown);}}
    for(const x of [-23,-15]){box(x,.9,-4,5,.18,1.5,0xb3c2c9);for(const dx of [-1.8,1.8])box(x+dx,.45,-4,.15,.9,1.2,0x577382);}
    box(-33,1.15,-3,1.1,2.3,1.1,0x4c7f9a);
    const train=new T.Group();scene.add(train);const doors=[],doorX=[-25.2,-8.4,8.4,25.2];
    for(const x of doorX){
      box(x,2.15,22.7,15.9,3.8,5.7,0xc3d5df,train);box(x,4.12,22.7,15.9,.35,5.8,0x8ba5b6,train);
      box(x,.9,19.79,15.7,.5,.1,0x3086b4,train);box(x,3.78,19.79,15.7,.22,.1,0x27688e,train);
      box(x,2,19.72,3.5,3.3,.1,0x122d42,train);
      for(const dx of [-5.4,5.4]){box(x+dx,2.8,19.72,4.5,1.45,.12,0x234c66,train);box(x+dx,2.72,19.63,4.05,.08,.03,0x6a9cba,train);}
      box(x,4.5,22.7,5.5,.65,3.2,0x91a8b5,train);
      const leaves=[];
      for(const side of [-1,1]){const leaf=new T.Group();leaf.position.set(x+side*.85,0,19.57);box(0,2.08,0,1.65,3.32,.12,0xafc5cf,leaf);box(0,2.72,-.08,1.25,1.35,.08,0x305c76,leaf);box(side*.53,1.65,-.1,.055,.3,.06,0x315568,leaf);train.add(leaf);leaves.push({leaf,side,x});}
      // The visible outer side mirrors the platform-side doors and windows.
      box(x,.9,25.61,15.7,.5,.1,0x3086b4,train);box(x,3.78,25.61,15.7,.22,.1,0x27688e,train);
      box(x,2,25.67,3.5,3.3,.1,0x122d42,train);
      for(const dx of [-5.4,5.4]){box(x+dx,2.8,25.67,4.5,1.45,.12,0x234c66,train);box(x+dx,2.72,25.75,4.05,.08,.03,0x6a9cba,train);}
      for(const side of [-1,1]){const leaf=new T.Group();leaf.position.set(x+side*.85,0,25.8);box(0,2.08,0,1.65,3.32,.12,0xafc5cf,leaf);box(0,2.72,.08,1.25,1.35,.08,0x305c76,leaf);box(side*.53,1.65,.1,.055,.3,.06,0x315568,leaf);train.add(leaf);leaves.push({leaf,side,x});}
      doors.push({x,leaves,lastBoard:-100,lastAlight:-100});
      for(const dx of [-5.6,5.6])for(const z of [21,24.5]){const wheel=new T.Mesh(new T.CylinderGeometry(.65,.65,.35,12),mat(0x243845));wheel.rotation.x=Math.PI/2;wheel.position.set(x+dx,.3,z);train.add(wheel);}
    }
    box(-33.4,2.1,22.7,.7,3.7,5.4,0x2d85b4,train);box(-33.8,2.9,22.7,.1,1.4,4.5,0x1c3f59,train);
    // Human figures use shared instanced body parts: clothes, skin, limbs and a tag card.
    const personColors=[0x397faf,0xd8a448,0x8f83bd,0x4e9b87,0xd67c68,0x52677e,0x6b96b2,0x76844e];
    const skinColors=[0xeac49e,0xc89772,0xf0d4b8,0xb28363];
    const personParts=[
      {name:'body',geo:new T.BoxGeometry(.65,.82,.38),x:0,y:1.35,z:0,color:'shirt'},
      {name:'hips',geo:new T.BoxGeometry(.57,.25,.34),x:0,y:.84,z:0,color:'pants'},
      {name:'head',geo:new T.SphereGeometry(.285,10,8),x:0,y:2.05,z:0,color:'skin'},
      {name:'hair',geo:new T.SphereGeometry(.292,10,6,0,Math.PI*2,0,Math.PI*.56),x:0,y:2.09,z:-.02,color:'hair'},
      {name:'legL',geo:new T.BoxGeometry(.2,.76,.23).translate(0,-.37,0),x:-.18,y:.82,z:0,color:'pants',limb:'leg',side:1},
      {name:'legR',geo:new T.BoxGeometry(.2,.76,.23).translate(0,-.37,0),x:.18,y:.82,z:0,color:'pants',limb:'leg',side:-1},
      {name:'armL',geo:new T.BoxGeometry(.17,.75,.2).translate(0,-.34,0),x:-.43,y:1.64,z:0,color:'shirt',limb:'arm',side:-1},
      {name:'armR',geo:new T.BoxGeometry(.17,.75,.2).translate(0,-.34,0),x:.43,y:1.64,z:0,color:'shirt',limb:'arm',side:1},
      {name:'shoeL',geo:new T.BoxGeometry(.23,.14,.42),x:-.18,y:.08,z:.07,color:'shoe'},
      {name:'shoeR',geo:new T.BoxGeometry(.23,.14,.42),x:.18,y:.08,z:.07,color:'shoe'},
      {name:'bag',geo:new T.BoxGeometry(.42,.58,.22),x:0,y:1.3,z:-.28,color:'bag'},
      {name:'card',geo:new T.BoxGeometry(.24,.025,.16),x:.5,y:1.7,z:.66,color:'card'}
    ];
    const personMeshes=personParts.map(part=>{const mesh=new T.InstancedMesh(part.geo,new T.MeshStandardMaterial({color:0xffffff,roughness:.85}),CAPACITY);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;scene.add(mesh);return mesh;});
    const hotspotData=[{text:'카드 태그',point:new T.Vector3(-10,14,-16),kind:'gate'},{text:'↓ 내려가기',point:new T.Vector3(12,10,-.5),kind:'down'},{text:'↑ 올라가기',point:new T.Vector3(24,9,.5),kind:'up'},{text:'승차 · 하차',point:new T.Vector3(-18,6,18),kind:'train'}];
    hotspotData.forEach(item=>{item.element=document.createElement('div');item.element.className='station-flow-label';item.element.dataset.kind=item.kind;item.element.textContent=item.text;host.append(item.element);});
    let seed=911,clock=8,serial=0,last=0,frameId=0,visible=true,lastHUD=0,trainState='';
    let people=[],completed={tagged:0,boarded:0,alighted:0,exited:0};
    const root=new T.Object3D(),partDummy=new T.Object3D(),matrix=new T.Matrix4(),stepDummy=new T.Object3D();
    function random(){seed=seed*16807%2147483647;return(seed-1)/2147483646;}
    function vector(p){return new T.Vector3(p[0],p[1],p[2]);}
    function path(points){
      const p=points.map(vector).filter((value,i,list)=>i===0||value.distanceTo(list[i-1])>.001),lengths=[0];
      for(let i=1;i<p.length;i++)lengths.push(lengths[i-1]+p[i].distanceTo(p[i-1]));
      const length=lengths[lengths.length-1]||.001;
      return {length,at(distance){const d=Math.max(0,Math.min(length-.00001,distance));let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;const a=p[i-1],b=p[i]||p[0],fraction=(d-lengths[i-1])/Math.max(.001,(lengths[i]||length)-lengths[i-1]);return {position:a.clone().lerp(b,fraction),tangent:b.clone().sub(a).normalize()};}};
    }
    function follow(a,phase,points,fraction=0){a.phase=phase;a.path=path(points);a.distance=a.path.length*fraction;a.elapsed=0;const p=a.path.at(a.distance);a.position.copy(p.position);a.angle=Math.atan2(p.tangent.x,p.tangent.z);}
    function chooseFlow(){if(!latest?.hasPrediction||manual)return random()<.6?'in':'out';const total=(latest.boarding||0)+(latest.alighting||0);return total>0&&random()<latest.boarding/total?'in':'out';}
    function spawn(a,flow=chooseFlow()){
      a.flow=flow;a.order=++serial;a.waitSlot=null;a.elapsed=0;a.door=a.id%4;a.gate=flow==='in'?a.id%2:2;
      if(flow==='in')follow(a,'approach',[[-36,10,gates[a.gate].z],[-28,10,gates[a.gate].z]]);
      else {a.phase='onboard';a.position.set(doorX[a.door],0,20.2);a.angle=Math.PI;}
    }
    function waitPoint(a){const side=a.waitSlot%2===0?-1:1,row=Math.floor(a.waitSlot/2);return [doorX[a.door]+side*2.35,0,14.3-row*1.45];}
    function reserveWait(a){if(a.waitSlot!==null)return;const used=new Set(people.filter(other=>other!==a&&other.door===a.door&&other.waitSlot!==null).map(other=>other.waitSlot));let slot=0;while(used.has(slot)&&slot<18)slot++;a.waitSlot=slot;}
    function paidRoute(a,fraction=0){const z=gates[a.gate].z;follow(a,'paidwalk',[[-7.2,10,z],[5,10,z],[10,10,-14],[14,10,-12],[14,10,-10]],fraction);}
    function downRoute(a,fraction=0){follow(a,'down',[[14,10,-10],[14,0,11]],fraction);}
    function platformRoute(a,fraction=0){reserveWait(a);const point=waitPoint(a);follow(a,'platformwalk',[[14,0,11],[point[0],0,9],point],fraction);}
    function alightRoute(a,fraction=0){a.waitSlot=null;const x=doorX[a.door];follow(a,'alight',[[x,0,20.2],[x,0,16],[x,0,4],[21,0,4],[21,0,11]],fraction);}
    function upRoute(a,fraction=0){follow(a,'up',[[21,0,11],[21,10,-10]],fraction);}
    function exitPaidRoute(a,fraction=0){a.gate=2;follow(a,'exitpaid',[[21,10,-10],[18,10,-12.5],[1,10,-12.5],[-4.5,10,-12.5]],fraction);}
    function finishPath(a){
      if(a.phase==='approach'||a.phase==='exitpaid'){a.phase='queue';a.order=++serial;a.elapsed=0;}
      else if(a.phase==='paidwalk')downRoute(a);
      else if(a.phase==='down')platformRoute(a);
      else if(a.phase==='platformwalk'){a.phase='wait';a.position.copy(vector(waitPoint(a)));a.order=++serial;}
      else if(a.phase==='board'){completed.boarded++;spawn(a);}
      else if(a.phase==='alight'){completed.alighted++;upRoute(a);}
      else if(a.phase==='up')exitPaidRoute(a);
      else if(a.phase==='exitwalk'){completed.exited++;spawn(a);}
    }
    function cycle(){const t=clock%45;return {t,alight:t>=5.2&&t<10.5,board:t>=10.5&&t<27.5,open:t<4?0:t<5.2?(t-4)/1.2:t<30?1:t<31.5?1-(t-30)/1.5:0};}
    function animateTrain(){
      const {t,open}=cycle();const ease=u=>u*u*(3-2*u);
      train.position.x=t<4?-100*(1-ease(t/4)):t<31.5?0:t<37?110*ease((t-31.5)/5.5):-110;
      train.visible=t<37;
      doors.forEach(door=>door.leaves.forEach(({leaf,side,x})=>leaf.position.x=x+side*(.85+open*1.5)));
      const state=t<4?'열차 진입':t<5.2?'출입문 열림':t<10.5?'하차 먼저':t<30?'승차 중':t<31.5?'출입문 닫힘':t<37?'열차 출발':'다음 열차 대기';
      if(state!==trainState){trainState=state;$('#station-train-state').textContent=state;host.dataset.train=state;}
    }
    function animateEscalators(){
      escalators.forEach(escalator=>{for(let i=0;i<28;i++){const u=((i/28+(escalator.direction==='down'?1:-1)*clock*.075)%1+1)%1;stepDummy.position.set(escalator.x,10*(1-u)+.12,-10+21*u);stepDummy.rotation.set(0,0,0);stepDummy.scale.set(1,1,1);stepDummy.updateMatrix();escalator.steps.setMatrixAt(i,stepDummy.matrix);}escalator.steps.instanceMatrix.needsUpdate=true;});
    }
    function moveToward(a,goal,amount){const delta=goal.clone().sub(a.position),distance=delta.length();if(distance>.015){a.position.addScaledVector(delta,Math.min(1,amount/distance));const desired=Math.atan2(delta.x,delta.z);a.angle+=Math.atan2(Math.sin(desired-a.angle),Math.cos(desired-a.angle))*.2;}return distance;}
    function queuePositions(dt,snapshot=false){
      gates.forEach((gate,index)=>{
        const queue=people.filter(a=>a.phase==='queue'&&a.gate===index).sort((a,b)=>a.order-b.order);
        queue.forEach((a,rank)=>{const goal=new T.Vector3(gate.flow==='in'?-13-rank*1.45:-6.8+rank*1.45,10,gate.z);if(snapshot)a.position.copy(goal);else{moveToward(a,goal,dt*3.4);if(rank===0&&!gate.busy&&a.position.distanceTo(goal)<.15){gate.busy=a;a.phase='tap';a.elapsed=0;}}});
      });
    }
    function advance(dt){
      clock+=dt;const trainCycle=cycle();queuePositions(dt);
      const snapshot=people.filter(a=>a.phase!=='onboard').map(a=>({agent:a,point:a.position.clone()}));
      for(const a of people){
        a.elapsed+=dt;
        if(a.phase==='queue'||a.phase==='wait'){
          if(a.phase==='wait'&&trainCycle.board&&clock-doors[a.door].lastBoard>.78&&!people.some(other=>other.phase==='alight'&&other.door===a.door&&other.distance<4.5)){
            const earlier=people.some(other=>other!==a&&other.phase==='wait'&&other.door===a.door&&other.order<a.order);
            if(!earlier){const start=[a.position.x,a.position.y,a.position.z];a.waitSlot=null;doors[a.door].lastBoard=clock;follow(a,'board',[start,[doorX[a.door],0,16.3],[doorX[a.door],0,20.2]]);}
          }
          continue;
        }
        if(a.phase==='onboard'){
          if(trainCycle.alight&&clock-doors[a.door].lastAlight>.85){doors[a.door].lastAlight=clock;alightRoute(a);}
          continue;
        }
        if(a.phase==='tap'){
          const gate=gates[a.gate],entry=a.flow==='in';
          const start=new T.Vector3(entry?-13:-6.8,10,gate.z),reader=new T.Vector3(entry?-10.4:-9.7,10,gate.z+(entry?-.55:.55)),end=new T.Vector3(entry?-7.2:-13.5,10,gate.z);
          if(a.elapsed<.55)a.position.copy(start).lerp(reader,a.elapsed/.55);else if(a.elapsed<1.15)a.position.copy(reader);else a.position.copy(reader).lerp(end,Math.min(1,(a.elapsed-1.15)/.75));
          a.angle=entry?Math.PI/2:-Math.PI/2;
          if(a.elapsed>=1.9){gate.busy=null;completed.tagged++;if(entry)paidRoute(a);else follow(a,'exitwalk',[[end.x,10,end.z],[-36,10,end.z]]);}
          continue;
        }
        const riding=a.phase==='down'||a.phase==='up',pace=riding?2.5:a.phase==='board'?3.7:a.walkSpeed;
        const sample=a.path.at(Math.min(a.path.length,a.distance+pace*dt));
        const blocked=snapshot.some(other=>{
          if(other.agent===a||Math.abs(other.point.y-a.position.y)>.65)return false;
          const delta=other.point.clone().sub(a.position),distance=delta.length();
          if(distance>.95||distance<.01||delta.dot(sample.tangent)<.1)return false;
          const lateral=Math.abs(delta.x*sample.tangent.z-delta.z*sample.tangent.x);
          return lateral<.58&&(other.agent.phase==='wait'||other.agent.phase==='queue'||other.agent.phase==='tap'||other.agent.order<a.order);
        });
        if(!blocked){a.distance=Math.min(a.path.length,a.distance+pace*dt);a.position.copy(a.path.at(a.distance).position);}
        const desired=Math.atan2(sample.tangent.x,sample.tangent.z);a.angle+=Math.atan2(Math.sin(desired-a.angle),Math.cos(desired-a.angle))*Math.min(1,dt*8);
        if(a.distance>=a.path.length-.001)finishPath(a);
      }
      gates.forEach(gate=>{const open=gate.busy&&gate.busy.elapsed>.8;gate.flaps.forEach(({pivot,side})=>pivot.rotation.y=T.MathUtils.lerp(pivot.rotation.y,open?side*1.1:0,Math.min(1,dt*8)));gate.led.material.emissive.setHex(open?0x2dcf90:0x123d30);gate.led.material.emissiveIntensity=open?1:.1;});
      animateTrain();animateEscalators();updatePeople();
    }
    function partColor(a,part){if(part.color==='shirt')return personColors[a.id%personColors.length];if(part.color==='skin')return skinColors[a.id%skinColors.length];if(part.color==='pants')return [0x31465b,0x45545c,0x565878][a.id%3];if(part.color==='hair')return [0x2b302f,0x51402d,0x343b42][a.id%3];if(part.color==='bag')return 0x3b5369;if(part.color==='card')return 0x6ee2d2;return 0x263744;}
    function updatePeople(){
      for(let i=0;i<people.length;i++){
        const a=people[i],hidden=a.phase==='onboard',riding=a.phase==='down'||a.phase==='up',standing=a.phase==='wait'||a.phase==='queue'||riding;
        const tapping=a.phase==='tap'&&a.elapsed>=.55&&a.elapsed<=1.3,walking=!standing&&!tapping;
        const gait=walking?Math.sin(clock*8+a.id*.9):0;
        root.position.copy(a.position);root.position.y+=walking?Math.abs(gait)*.035:0;root.rotation.set(0,a.angle,0);root.scale.setScalar(hidden?0:1.06);root.updateMatrix();
        personParts.forEach((part,j)=>{
          partDummy.position.set(part.x,part.y,part.z);partDummy.rotation.set(0,0,0);partDummy.scale.set(1,1,1);
          if(part.limb==='leg')partDummy.rotation.x=gait*part.side*.38;
          if(part.limb==='arm')partDummy.rotation.x=gait*part.side*.32;
          if(part.name==='armR'&&tapping)partDummy.rotation.x=-1.35;
          if(part.name==='card'&&!tapping)partDummy.scale.setScalar(0);
          if(part.name==='bag'&&a.id%3!==0)partDummy.scale.setScalar(0);
          partDummy.updateMatrix();matrix.multiplyMatrices(root.matrix,partDummy.matrix);personMeshes[j].setMatrixAt(i,matrix);
        });
      }
      personMeshes.forEach(mesh=>{mesh.count=people.length;mesh.instanceMatrix.needsUpdate=true;});
    }
    function updateStats(){
      const gateCount=people.filter(a=>a.phase==='queue'||a.phase==='tap').length,waiting=people.filter(a=>a.phase==='wait').length,doorCount=people.filter(a=>a.phase==='board'||a.phase==='alight'&&a.distance<5).length;
      $('#station-flow-people').textContent=String(people.length);$('#station-flow-gates').textContent=String(gateCount);$('#station-flow-waiting').textContent=String(waiting);$('#station-flow-doors').textContent=String(doorCount);
      host.dataset.people=String(people.length);host.dataset.gates=String(gateCount);host.dataset.waiting=String(waiting);host.dataset.doors=String(doorCount);
      host.dataset.tagged=String(completed.tagged);host.dataset.boarded=String(completed.boarded);host.dataset.alighted=String(completed.alighted);host.dataset.exited=String(completed.exited);
      host.dataset.down=String(people.filter(a=>a.phase==='down').length);host.dataset.up=String(people.filter(a=>a.phase==='up').length);
    }
    function synchronize(count){
      clock=8;serial=0;seed=911;completed={tagged:0,boarded:0,alighted:0,exited:0};gates.forEach(gate=>gate.busy=null);doors.forEach(door=>{door.lastBoard=-100;door.lastAlight=-100;});
      people=[];
      for(let i=0;i<count;i++){
        const a={id:i,flow:'in',phase:'queue',position:new T.Vector3(),angle:Math.PI/2,walkSpeed:3.3+(i%5)*.18,waitSlot:null,elapsed:0,order:++serial,gate:i%2,door:i%4};
        people.push(a);const flow=chooseFlow();spawn(a,flow);
        if(flow==='in'){
          if(i%5===0){a.phase='queue';a.angle=Math.PI/2;}
          else if(i%5===1)paidRoute(a,random()*.85);
          else if(i%5===2)downRoute(a,random()*.95);
          else if(i%5===3)platformRoute(a,random()*.9);
          else {reserveWait(a);a.phase='wait';a.position.copy(vector(waitPoint(a)));a.angle=0;}
        } else {
          if(i%4===0)alightRoute(a,.1+random()*.4);
          else if(i%4===1)upRoute(a,random()*.95);
          else if(i%4===2)exitPaidRoute(a,random()*.85);
          else {a.phase='queue';a.gate=2;a.angle=-Math.PI/2;}
        }
      }
      queuePositions(0,true);
      personMeshes.forEach((mesh,j)=>{people.forEach((a,i)=>mesh.setColorAt(i,new T.Color(partColor(a,personParts[j]))));if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;});
      const oldTexture=stationSign.material.map;stationSign.material.map=labelTexture(latest?.index===1?'여의도역  YEOUIDO':'강남역  GANGNAM');stationSign.material.needsUpdate=true;oldTexture?.dispose();accentMaterial.color.setHex(latest?.index===1?0x9c7bcb:0x25a17d);
      animateTrain();animateEscalators();updatePeople();updateStats();draw();wake();
    }
    function cameraView(){
      const yaw=-.65,pitch=.82,radius=150;camera.position.set(Math.sin(yaw)*Math.cos(pitch)*radius,Math.sin(pitch)*radius,Math.cos(yaw)*Math.cos(pitch)*radius);camera.lookAt(0,5,0);camera.updateMatrixWorld(true);
      const points=[];
      for(const x of [-40,40])for(const z of [-30,29])for(const y of [-2.6,0])points.push(new T.Vector3(x,y,z));
      for(const x of [-37.5,37.5])for(const z of [-28.5,-7.5])for(const y of [9,12.6])points.push(new T.Vector3(x,y,z));
      for(const x of [-37.5,37.5])for(const y of [10,15.8])points.push(new T.Vector3(x,y,-28.5));
      for(const z of [-28.5,-7.5])points.push(new T.Vector3(37.5,15,z));
      let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
      points.forEach(point=>{point.applyMatrix4(camera.matrixWorldInverse);left=Math.min(left,point.x);right=Math.max(right,point.x);top=Math.max(top,point.y);bottom=Math.min(bottom,point.y);});
      const width=right-left,height=top-bottom,centerX=(left+right)/2,centerY=(top+bottom)/2;host.style.aspectRatio=String(width/height);camera.left=centerX-width*.515;camera.right=centerX+width*.515;camera.top=centerY+height*.515;camera.bottom=centerY-height*.515;camera.updateProjectionMatrix();
    }
    function draw(){renderer.render(scene,camera);hotspotData.forEach(item=>{const p=item.point.clone().project(camera);item.element.hidden=Math.abs(p.x)>1||Math.abs(p.y)>1;item.element.style.left=(p.x+1)*50+'%';item.element.style.top=(1-p.y)*50+'%';});}
    function resize(){if(!host.clientWidth)return;cameraView();renderer.setSize(host.clientWidth,host.clientHeight,false);draw();}
    function tick(now){frameId=0;if(!visible||document.hidden)return;if(playing&&last&&now-last<1000/30){frameId=requestAnimationFrame(tick);return;}const dt=Math.min((now-(last||now))/1000,.075);last=now;if(playing){advance(dt*speed);draw();if(now-lastHUD>250){updateStats();lastHUD=now;}frameId=requestAnimationFrame(tick);}}
    function wake(){last=0;if(!frameId&&visible&&!document.hidden)frameId=requestAnimationFrame(tick);}
    const visibility=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)wake();else{cancelAnimationFrame(frameId);frameId=0;last=0;}},{rootMargin:'100px'});visibility.observe(host);
    document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frameId);frameId=0;last=0;}else wake();});
    new ResizeObserver(resize).observe(host);
    function theme(){const light=window.StationTheme?.current==='light';scene.background.setHex(light?0xe0edf3:0x071521);platformMaterial.color.setHex(light?0xdfe6e7:0xa0b2bc);concourseMaterial.color.setHex(light?0xe7edf0:0xb9c8d1);wallMaterial.color.setHex(light?0xe7eff2:0xd1dce2);base.material.color.setHex(light?0x829aab:0x314d62);draw();}
    window.addEventListener('appearance-change',theme);
    renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();cancelAnimationFrame(frameId);visibility.disconnect();fallback();});
    engine={apply:synchronize,wake};resize();theme();if(latest)apply();
  } catch(error){fallback();}
})();
