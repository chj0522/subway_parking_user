(() => {
  const host = document.querySelector('#parking-simulation');
  if (!host) return;
  const $ = selector => document.querySelector(selector);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const TOTAL = 140;
  let latest = null, signature = '', manualDensity = null, engine = null;
  let playing = !reduced.matches, speed = 1, ratio = .5;
  let stats = {parked:0, incoming:0, outgoing:0};
  const slots = [];
  for (let strip=0;strip<5;strip++) for (let row=0;row<14;row++) for (const side of [-1,1]) {
    const id=slots.length;
    slots.push({id, strip, row, side, x:(strip-2)*20+side*4.2, z:(row-6.5)*3.25,
      aisle:(strip-2)*20+side*10, yaw:side<0?Math.PI/2:-Math.PI/2,
      occupied:false, reserved:false, departing:false, scale:1, color:id*7%15});
  }
  function updateStats(next) {
    stats=next;
    $('#simulation-parked').textContent=String(next.parked);
    $('#simulation-incoming').textContent=String(next.incoming);
    $('#simulation-outgoing').textContent=String(next.outgoing);
    host.dataset.parked=String(next.parked);
    host.dataset.incoming=String(next.incoming);
    host.dataset.outgoing=String(next.outgoing);
  }
  function updateUI() {
    if (!latest?.hasPrediction) return;
    const sample=!latest.hasPrediction || manualDensity!==null;
    const percent=Math.round(ratio*100);
    const time=String(Math.floor(latest.minute/60)).padStart(2,'0')+':'+String(latest.minute%60).padStart(2,'0');
    $('#simulation-source').textContent=`${latest.name} · ${time} · ${sample ? manualDensity===null?'예측 데이터 미수집 · 시간대별 예시':'혼잡도 미리보기 · 예시 배치':'선택 시간대 예측 기반'}`;
    $('#simulation-ratio-label').textContent=sample?'예시 점유율':'예측 점유율';
    $('#simulation-ratio').textContent=percent+'%';
    // 예측 상태가 있으면 화면 위쪽의 여유·만차 가능성·만차와 같은 말을 씁니다. (신현진, 2026-12-30)
    const level={'만차':'busy','만차 가능성':'moderate','여유':'free'}[latest.status] ?? (ratio>=.8?'busy':ratio>=.5?'moderate':'free');
    const levelText=latest.status ?? (level==='busy'?'혼잡':level==='moderate'?'보통':'여유');
    $('#simulation-congestion').dataset.level=level;
    $('#simulation-congestion').textContent=levelText;
    $('#simulation-demo').hidden=true; // 예시 혼잡도는 실제 값으로 오해할 수 있어 감춥니다. (신현진, 2026-12-30)
    $('#simulation-demo').querySelectorAll('[data-simulation-density]').forEach(button=>button.setAttribute('aria-pressed',String(manualDensity===Number(button.dataset.simulationDensity))));
    $('#simulation-play').setAttribute('aria-pressed',String(playing));
    $('#simulation-play').textContent=playing?'Ⅱ 일시정지':'▷ 재생';
    host.dataset.source=sample?'example':'prediction';
    host.dataset.target=String(Math.round(ratio*TOTAL));
    host.setAttribute('aria-label',`${latest.name}, ${sample?'예시':'예측'} 점유율 ${percent}%, ${TOTAL}면으로 축약한 입체 주차장`);
    $('#simulation-accessible-status').textContent=`${sample?'예시':'예측'} 점유율 ${percent}%, ${levelText}. ${playing?'차량 흐름 재생 중':'일시정지'}.`;
  }
  function apply() {
    if (!latest?.hasPrediction) return;
    ratio=manualDensity ?? Math.max(0,Math.min(1,1-latest.available/latest.capacity));
    updateUI();
    engine?.apply(Math.round(ratio*TOTAL));
  }
  // 작업자 : 신현진 / 작업일 : 2026-12-30
  // 예측이 없으면 예시나 직전 시각의 그림이 남지 않도록 장면과 숫자를 감추고 "예측 준비 중"만 표시합니다.
  function setPending(data) {
    const pending=!data.hasPrediction;
    for(const element of [host,$('#simulation-congestion'),document.querySelector('.simulation-metrics'),document.querySelector('.simulation-toolbar'),document.querySelector('.simulation-caption')])element.hidden=pending;
    if(!pending)return;
    latest={...data};signature='';manualDensity=null;
    $('#simulation-source').textContent=`${data.name} · 예측 준비 중`;
    $('#simulation-accessible-status').textContent='예측 준비 중';
  }
  window.ParkingSimulation={update(data) {
    setPending(data);
    if (!Number.isFinite(data.capacity)||data.capacity<=0||!Number.isFinite(data.available)) return;
    const key=[data.index,data.day,data.minute,data.available,data.capacity,data.hasPrediction,data.status].join(':');
    latest={...data};
    if(signature===key)return;
    signature=key;manualDensity=null;apply();
  }};
  $('#simulation-play').onclick=()=>{playing=!playing;updateUI();engine?.wake?.();};
  $('#simulation-speed').onclick=()=>{speed=speed===1?2:1;$('#simulation-speed').textContent=speed+'×';$('#simulation-speed').setAttribute('aria-label','재생 속도 '+speed+'배');};
  document.querySelectorAll('[data-simulation-density]').forEach(button=>button.onclick=()=>{if(latest?.hasPrediction)return;manualDensity=Number(button.dataset.simulationDensity);apply();});
  $('#simulation-follow-time').onclick=()=>{manualDensity=null;apply();};
  reduced.addEventListener('change',event=>{if(event.matches){playing=false;updateUI();engine?.wake?.();}});
  function fallback() {
    host.dataset.renderer='fallback';
    host.style.aspectRatio='152 / 90';
    const controls=document.querySelector('.simulation-view-controls');
    controls.querySelectorAll('button').forEach(button=>button.disabled=true);
    $('.simulation-gesture').textContent='3D를 사용할 수 없어 평면 배치를 표시합니다.';
    playing=false;
    engine={apply(target) {
      const spaces=slots.map(s=>`<g transform="translate(${s.x+76} ${s.z+40})"><rect x="-3.2" y="-1.55" width="6.4" height="3.1" fill="none" stroke="#cbd4d2" stroke-width=".12"/>${s.id*53%TOTAL<target?`<rect x="-2.2" y="-1.1" width="4.4" height="2.2" rx=".5" fill="${s.id%3?'#dce5e7':'#19364a'}"/><rect x="-.8" y="-.9" width="1.8" height="1.8" rx=".2" fill="#527184"/>`:''}</g>`).join('');
      host.innerHTML=`<svg class="simulation-fallback" viewBox="0 0 152 90" role="img" aria-label="점유율을 반영한 평면 주차장"><rect width="152" height="90" fill="#536568"/>${[-40,-20,0,20,40].map(x=>`<rect x="${x+75}" y="16" width="2" height="48" rx="1" fill="#507b55"/>${[-19,-9,1,11,21].map(z=>`<circle cx="${x+76}" cy="${z+40}" r="2.4" fill="#68a354"/>`).join('')}`).join('')}${spaces}<text x="9" y="76" font-size="3" fill="#fff">IN →</text><text x="126" y="76" font-size="3" fill="#fff">→ OUT</text></svg>`;
      updateStats({parked:target,incoming:0,outgoing:0});updateUI();
    }};
    if(latest)apply();
  }
  try {
    const T=window.THREE;if(!T)throw Error('Three unavailable');
    const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    const scene=new T.Scene();scene.background=new T.Color(0x071521);
    const camera=new T.OrthographicCamera(-90,90,60,-60,.1,600);
    const sun=new T.DirectionalLight(0xffeed5,3);sun.position.set(-50,100,42);sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-85,right:85,top:65,bottom:-65,near:1,far:220});sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.12;sun.shadow.bias=-.00015;sun.shadow.radius=3;
    scene.add(sun,new T.HemisphereLight(0xdaf2ff,0x354b50,1.35));
    host.replaceChildren(renderer.domElement);host.dataset.renderer='webgl';
    const tooltip=document.createElement('div');tooltip.className='simulation-tooltip';tooltip.hidden=true;host.append(tooltip);
    const cube=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
    const materialCache=new Map();
    function mat(color,roughness=.78,metalness=0){const key=[color,roughness,metalness].join(':');if(!materialCache.has(key))materialCache.set(key,new T.MeshStandardMaterial({color,roughness,metalness}));return materialCache.get(key);}
    function box(x,y,z,w,h,d,color,parent=scene){const mesh=new T.Mesh(cube,mat(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
    // A local asphalt texture gives the paving grain without downloading imagery.
    const asphaltCanvas=document.createElement('canvas');asphaltCanvas.width=asphaltCanvas.height=256;
    const ctx=asphaltCanvas.getContext('2d'),pixels=ctx.createImageData(256,256);let seed=183;
    function random(){seed=seed*16807%2147483647;return(seed-1)/2147483646;}
    for(let i=0;i<pixels.data.length;i+=4){const grey=125+Math.floor(random()*35);pixels.data[i]=grey;pixels.data[i+1]=grey+3;pixels.data[i+2]=grey+3;pixels.data[i+3]=255;}ctx.putImageData(pixels,0,0);
    const asphaltTexture=new T.CanvasTexture(asphaltCanvas);asphaltTexture.wrapS=asphaltTexture.wrapT=T.RepeatWrapping;asphaltTexture.repeat.set(9,6);asphaltTexture.colorSpace=T.SRGBColorSpace;
    const asphalt=new T.MeshStandardMaterial({color:0x536167,map:asphaltTexture,roughness:1});
    const slab=new T.Mesh(new T.BoxGeometry(148,1.4,87),mat(0x223b42));slab.position.y=-.85;slab.receiveShadow=true;scene.add(slab);
    const ground=new T.Mesh(new T.PlaneGeometry(148,87),asphalt);ground.rotation.x=-Math.PI/2;ground.position.y=-.1;ground.receiveShadow=true;scene.add(ground);
    // Raised medians, white perpendicular bays and a one-way circulation loop.
    const paint=0xd9e4df;
    for(let strip=0;strip<5;strip++) {
      const x=(strip-2)*20;
      box(x,.12,0,2.2,.42,48,0xa2b8ab);box(x,.35,0,1.65,.12,47.3,0x598451);
      for(const side of [-1,1])for(let row=0;row<=14;row++)box(x+side*4.35,.005,(row-7)*3.25,6.6,.045,.085,paint);
      for(const side of [-1,1])box(x+side*7.65,.005,0,.085,.045,45.5,paint);
    }
    for(const z of [-37.5,37.5])box(0,.17,z,119,.42,1.1,0xadc0b9);
    for(const x of [-60,60])box(x,.17,-5,.9,.42,64,0xadc0b9);
    box(0,.06,-40,122,.22,4,0x6d8879);box(0,.21,-41.8,124,.35,.6,0xbdcbbf);
    for(let x=-55;x<58;x+=6)box(x,.005,31,2.7,.035,.12,0xf3dfaa);
    for(let x=-52;x<56;x+=6)box(x,.005,-31,2.7,.035,.12,paint);
    const arrowShape=new T.Shape();arrowShape.moveTo(-.6,1.1);arrowShape.lineTo(-.6,-.4);arrowShape.lineTo(-1.2,-.4);arrowShape.lineTo(0,-2);arrowShape.lineTo(1.2,-.4);arrowShape.lineTo(.6,-.4);arrowShape.lineTo(.6,1.1);arrowShape.closePath();
    const arrowGeo=new T.ShapeGeometry(arrowShape);arrowGeo.rotateX(-Math.PI/2);
    function arrow(x,z,angle=0){const mesh=new T.Mesh(arrowGeo,mat(0xe8ede7));mesh.position.set(x,.03,z);mesh.rotation.y=angle;mesh.receiveShadow=true;scene.add(mesh);}
    for(const aisle of [-50,-30,-10,10,30,50])for(const z of [-14,12])arrow(aisle,z,Math.PI);
    for(const x of [-35,5,40]){arrow(x,33,Math.PI/2);arrow(x,-33,-Math.PI/2);}
    function textOnGround(text,x,z,w=7,h=3,color='#eef4e9') {
      const c=document.createElement('canvas');c.width=256;c.height=96;const cctx=c.getContext('2d');cctx.fillStyle=color;cctx.font='bold 54px Arial';cctx.textAlign='center';cctx.textBaseline='middle';cctx.fillText(text,128,48);
      const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.04,z);scene.add(mesh);
    }
    for(let strip=0;strip<5;strip++)textOnGround(String.fromCharCode(65+strip),(strip-2)*20,26,5,3);
    textOnGround('ENTRY',-65,36,10,3,'#9ff2cf');textOnGround('EXIT',65,36,10,3,'#ffe0a5');
    // Low polygon tree crowns and trunks are instanced to keep the scene light.
    const treePositions=[];for(const x of [-40,-20,0,20,40])for(const z of [-19,-9,1,11,21])treePositions.push([x,z]);
    for(let i=0;i<13;i++)treePositions.push([-56+i*9,-40]);
    const trunkGeo=new T.CylinderGeometry(.22,.3,3.4,7),crownGeo=new T.IcosahedronGeometry(1,1);
    const trunks=new T.InstancedMesh(trunkGeo,mat(0x68583d),treePositions.length),crowns=new T.InstancedMesh(crownGeo,mat(0xffffff),treePositions.length*3);
    treePositions.forEach(([x,z],i)=>{dummy.position.set(x,1.9,z);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);for(let k=0;k<3;k++){dummy.position.set(x+(k-1)*.8,4.8+(k===1?.8:0),z+(k%2?.1:-.5));dummy.scale.set(1.9,2.05,1.7);dummy.rotation.y=i*.9+k;dummy.updateMatrix();crowns.setMatrixAt(i*3+k,dummy.matrix);crowns.setColorAt(i*3+k,new T.Color([0x54863f,0x76a853,0x3e713e][(i+k)%3]));}});
    trunks.castShadow=crowns.castShadow=true;trunks.receiveShadow=crowns.receiveShadow=true;scene.add(trunks,crowns);
    for(const x of [-40,0,40])for(const z of [-13,16]){box(x,3.3,z,.13,6.2,.13,0x839b9c);box(x,6.5,z,5,.15,.25,0xadc2c7);for(const side of [-1,1])box(x+side*2.3,6.37,z,.7,.1,.45,0xffedc0);}
    // Entrance booth and gates have real height and cast contact shadows.
    box(-64,1.3,23,5,2.8,4.5,0xd2dedb);box(-64,2.2,25.3,4,1.1,.08,0x305262);box(-64,2.9,23,5.7,.25,5.2,0x375c6b);
    const gates=[];
    for(const x of [-62,62]){box(x,.9,27,1.2,1.8,1,0xf0bc52);const pivot=new T.Group();pivot.position.set(x,1.8,27);scene.add(pivot);box(0,0,2.2,.24,.22,4.4,0xede8d4,pivot);for(let j=0;j<4;j++)box(0,0,.5+j,.27,.25,.38,0xb95e4e,pivot);gates.push({pivot,x});}
    const palette=[0xe9ece9,0xf3f1e8,0x24323b,0x3a444b,0xbac3c4,0xeeeeec,0x6c858f,0x1a2531,0xcbd2d3,0xf4f4ef,0x315f7b,0x9ca7aa,0xb8463d,0xe2e5df,0x4a565e];
    function roundedBox(w,h,d,r) {
      const shape=new T.Shape(),x=-w/2,y=-d/2;
      shape.moveTo(x+r,y);shape.lineTo(x+w-r,y);shape.quadraticCurveTo(x+w,y,x+w,y+r);shape.lineTo(x+w,y+d-r);shape.quadraticCurveTo(x+w,y+d,x+w-r,y+d);shape.lineTo(x+r,y+d);shape.quadraticCurveTo(x,y+d,x,y+d-r);shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);
      const geo=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelThickness:.06,bevelSize:.06,bevelSegments:1,steps:1,curveSegments:3});geo.rotateX(-Math.PI/2);return geo;
    }
    function combined(geometry,positions) {
      const attributes={position:[],normal:[],uv:[]};
      positions.forEach(([x,y,z,rz=0])=>{const g=geometry.clone().toNonIndexed();g.rotateZ(rz);g.translate(x,y,z);for(const name of Object.keys(attributes))attributes[name].push(...g.attributes[name].array);g.dispose();});
      const g=new T.BufferGeometry();for(const [name,values] of Object.entries(attributes))g.setAttribute(name,new T.Float32BufferAttribute(values,name==='uv'?2:3));return g;
    }
    const wheels=combined(new T.CylinderGeometry(.36,.36,.24,10),[-1,1].flatMap(x=>[-1.35,1.35].map(z=>[x,.38,z,Math.PI/2])));
    const frontLights=combined(new T.BoxGeometry(.48,.16,.08),[-.59,.59].map(x=>[x,.75,2.22]));
    const rearLights=combined(new T.BoxGeometry(.45,.14,.08),[-.59,.59].map(x=>[x,.75,-2.22]));
    const parts=[
      {geo:roundedBox(1.9,.58,4.35,.32),y:.38,paint:true},
      {geo:roundedBox(1.58,.65,2.36,.25),y:.92,z:-.14,material:mat(0x233f4d,.22,.2)},
      {geo:roundedBox(1.48,.12,1.42,.18),y:1.52,z:-.25,paint:true},
      {geo:wheels,material:mat(0x172127)},
      {geo:frontLights,material:mat(0xece9cc,.35)},
      {geo:rearLights,material:mat(0xc45343,.38)}
    ];
    const parkedMeshes=parts.map(part=>{
      const geo=part.geo.clone();geo.translate(0,part.y||0,part.z||0);
      const mesh=new T.InstancedMesh(geo,part.paint?new T.MeshStandardMaterial({color:0xffffff,roughness:.36,metalness:.24}):part.material,TOTAL);
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;scene.add(mesh);return mesh;
    });
    const agents=[];let serial=0,target=70,clock=0,lastEntry=-4,lastTurnover=0,dirty=true,animateScale=false,visible=true;
    const ranked=[...slots].sort((a,b)=>(a.id*53%TOTAL)-(b.id*53%TOTAL));
    function paintParked(dt=0) {
      animateScale=false;
      for(const slot of slots){if(slot.occupied&&slot.scale<1){slot.scale=Math.min(1,slot.scale+dt*1.8);animateScale=true;}dummy.position.set(slot.x,.02,slot.z);dummy.rotation.set(0,slot.yaw,0);dummy.scale.setScalar(slot.occupied?Math.max(.001,slot.scale):0);dummy.updateMatrix();parkedMeshes.forEach((mesh,i)=>{mesh.setMatrixAt(slot.id,dummy.matrix);if(parts[i].paint)mesh.setColorAt(slot.id,new T.Color(palette[slot.color]));});}
      parkedMeshes.forEach((mesh,i)=>{mesh.instanceMatrix.needsUpdate=true;if(parts[i].paint)mesh.instanceColor.needsUpdate=true;});dirty=false;
    }
    const v=(x,z)=>new T.Vector3(x,.02,z);
    function route(points) {
      const p=points.map(([x,z])=>v(x,z)),samples=[p[0]];
      for(let i=1;i<p.length-1;i++){
        const prev=p[i-1],at=p[i],next=p[i+1],cut=Math.min(2.7,prev.distanceTo(at)*.35,at.distanceTo(next)*.35);
        const a=at.clone().lerp(prev,cut/Math.max(.001,at.distanceTo(prev))),b=at.clone().lerp(next,cut/Math.max(.001,at.distanceTo(next)));
        samples.push(a,...new T.QuadraticBezierCurve3(a,at,b).getPoints(9).slice(1));
      }
      samples.push(p[p.length-1]);const lengths=[0];for(let i=1;i<samples.length;i++)lengths.push(lengths[i-1]+samples[i].distanceTo(samples[i-1]));
      const length=lengths[lengths.length-1];
      return {length,at(distance){const d=Math.max(0,Math.min(length-.00001,distance));let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;const tangent=samples[i].clone().sub(samples[i-1]).normalize(),position=samples[i-1].clone().lerp(samples[i],(d-lengths[i-1])/Math.max(.00001,lengths[i]-lengths[i-1]));return {position,tangent};}};
    }
    function incomingRoute(s){return route([[-74,31],[-57,31],[s.aisle,31],[s.aisle,s.z+5],[s.aisle,s.z],[s.x,s.z]]);}
    function reversingRoute(s){return route([[s.x,s.z],[s.aisle-s.side*2,s.z],[s.aisle,s.z+2],[s.aisle,s.z+4.2]]);}
    function outgoingRoute(s){return route([[s.aisle,s.z+4.2],[s.aisle,-31],[-56,-31],[-57,-27],[-57,31],[64,31],[74,31]]);}
    function makeCar(slot,phase,path) {
      const group=new T.Group(),paintMaterial=new T.MeshStandardMaterial({color:palette[slot.color],roughness:.36,metalness:.24});
      parts.forEach(part=>{const mesh=new T.Mesh(part.geo,part.paint?paintMaterial:part.material);mesh.position.set(0,part.y||0,part.z||0);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);});scene.add(group);
      const tag=document.createElement('div');tag.className='simulation-car-tag';host.append(tag);
      const agent={id:++serial,slot,phase,path,distance:0,group,paintMaterial,tag,angle:phase==='reverse'?slot.yaw:Math.PI,wait:0};
      const initial=path.at(0);group.position.copy(initial.position);if(phase!=='reverse')agent.angle=Math.atan2(initial.tangent.x,initial.tangent.z);group.rotation.y=agent.angle;agents.push(agent);return agent;
    }
    function remove(agent){scene.remove(agent.group);agent.paintMaterial.dispose();agent.tag.remove();agents.splice(agents.indexOf(agent),1);}
    function incomingCount(){return agents.filter(a=>a.phase==='in').length;}
    function occupiedCount(){return slots.filter(s=>s.occupied).length;}
    function spawnIncoming(force=false) {
      if(!playing||incomingCount()>=3||agents.length>=8||(!force&&clock-lastEntry<3.5))return false;
      if(occupiedCount()+incomingCount()>=target)return false;
      if(agents.some(a=>a.group.position.distanceTo(v(-74,31))<9))return false;
      const slot=ranked.find(s=>!s.occupied&&!s.reserved&&!s.departing&&!agents.some(a=>a.phase==='reverse'&&a.slot.aisle===s.aisle));
      if(!slot)return false;slot.reserved=true;makeCar(slot,'in',incomingRoute(slot));lastEntry=clock;return true;
    }
    function spawnOutgoing(slot) {
      if(!slot||agents.length>=8)return false;
      if(agents.some(a=>Math.abs(a.group.position.x-slot.aisle)<4&&Math.abs(a.group.position.z-slot.z)<12))return false;
      slot.occupied=false;slot.departing=true;makeCar(slot,'reverse',reversingRoute(slot));dirty=true;return true;
    }
    function synchronize(nextTarget) {
      const oldCount=occupiedCount();agents.slice().forEach(remove);
      target=nextTarget;clock=0;lastEntry=-4;lastTurnover=0;
      slots.forEach(s=>{s.occupied=false;s.reserved=false;s.departing=false;s.scale=1;});
      // A new forecast time is a new occupancy snapshot; a few cars animate the change.
      const arrivals=playing?Math.min(2,target,TOTAL-target+2):0;
      ranked.slice(0,Math.max(0,target-arrivals)).forEach(s=>{s.occupied=true;s.scale=reduced.matches||!playing?1:.3+random()*.5;});
      if(playing&&oldCount>target){ranked.slice(target,Math.min(TOTAL,target+2)).forEach(s=>{s.occupied=true;spawnOutgoing(s);});}
      dirty=true;paintParked(0);spawnIncoming(true);updateStatsNow();draw();wake();
    }
    function updateStatsNow(){updateStats({parked:occupiedCount(),incoming:incomingCount(),outgoing:agents.filter(a=>a.phase!=='in').length});}
    function advance(dt) {
      clock+=dt;
      spawnIncoming();
      const parked=occupiedCount(),cadence=ratio>.8?4.6:ratio>.5?6.5:10;
      if(clock-lastTurnover>cadence&&parked>0&&agents.filter(a=>a.phase!=='in').length<3){
        const choices=ranked.filter(s=>s.occupied);
        const slot=choices[Math.floor(random()*choices.length)];
        if(spawnOutgoing(slot))lastTurnover=clock;
      }
      const snapshot=agents.map(a=>({agent:a,position:a.group.position.clone(),heading:new T.Vector3(Math.sin(a.angle),0,Math.cos(a.angle))}));
      for(const a of [...agents]) {
        const pace=a.phase==='reverse'?2.7:a.phase==='in'&&a.path.length-a.distance<10?3:ratio>.8?6:9;
        const ahead=a.path.at(a.distance+pace*dt),travel=ahead.tangent;
        const blocked=snapshot.some(other=>{
          if(other.agent===a)return false;
          const delta=other.position.clone().sub(a.group.position),distance=delta.length();
          if(distance>7.2||delta.dot(travel)<.5)return false;
          const parallel=Math.abs(travel.dot(other.heading))>.7;
          const lateral=Math.abs(delta.x*travel.z-delta.z*travel.x);
          return parallel?lateral<2.7:distance<5.7&&other.agent.id<a.id;
        });
        a.wait=blocked?a.wait+dt:0;
        if(!blocked)a.distance=Math.min(a.path.length,a.distance+pace*dt);
        const {position,tangent}=a.path.at(a.distance);a.group.position.copy(position);
        const desired=Math.atan2(tangent.x,tangent.z)+(a.phase==='reverse'?Math.PI:0);
        const delta=Math.atan2(Math.sin(desired-a.angle),Math.cos(desired-a.angle));a.angle+=delta*Math.min(1,dt*10);a.group.rotation.y=a.angle;
        const nearing=a.phase==='in'&&a.path.length-a.distance<11;
        a.tag.dataset.phase=a.phase==='in'?(nearing?'park':'in'):'out';a.tag.textContent=a.phase==='in'?(nearing?'주차 중':'입차 →'):'출차 →';
        if(a.distance>=a.path.length-.001){
          if(a.phase==='in'){a.slot.occupied=true;a.slot.reserved=false;a.slot.scale=1;dirty=true;remove(a);}
          else if(a.phase==='reverse'){a.slot.departing=false;a.phase='out';a.path=outgoingRoute(a.slot);a.distance=0;}
          else remove(a);
        }
      }
      if(dirty||animateScale)paintParked(dt);
      for(const gate of gates){const near=agents.some(a=>Math.abs(a.group.position.x-gate.x)<11&&a.group.position.z>25);gate.pivot.rotation.x=T.MathUtils.lerp(gate.pivot.rotation.x,near?-1.35:0,Math.min(1,dt*4));}
    }
    let last=0,frameId=0,lastHUD=0;
    function cameraView() {
      // Keep the parking rows square to the frame, with one fixed oblique view.
      const yaw=host.clientWidth<600?Math.PI/2:0, pitch=1.15, radius=180;
      camera.position.set(Math.sin(yaw)*Math.cos(pitch)*radius,Math.sin(pitch)*radius,Math.cos(yaw)*Math.cos(pitch)*radius);
      camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
      const bounds={left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
      for(const x of [-76,76])for(const z of [-44,44])for(const y of [-1.6,7.8]) {
        const point=new T.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);
        bounds.left=Math.min(bounds.left,point.x);bounds.right=Math.max(bounds.right,point.x);
        bounds.bottom=Math.min(bounds.bottom,point.y);bounds.top=Math.max(bounds.top,point.y);
      }
      const width=bounds.right-bounds.left,height=bounds.top-bounds.bottom;
      const centerX=(bounds.right+bounds.left)/2,centerY=(bounds.top+bounds.bottom)/2;
      // Let the frame follow the projected lot instead of leaving letterbox space.
      host.style.aspectRatio=String(width/height);
      camera.left=centerX-width*.505;camera.right=centerX+width*.505;
      camera.top=centerY+height*.505;camera.bottom=centerY-height*.505;
      camera.zoom=1;camera.updateProjectionMatrix();
    }
    function resize(){
      if(!host.clientWidth)return;
      cameraView();
      renderer.setSize(host.clientWidth,host.clientHeight,false);
      draw();
    }
    function draw(){
      renderer.render(scene,camera);
      for(const a of agents){const point=a.group.position.clone();point.y=3.4;point.project(camera);a.tag.hidden=Math.abs(point.x)>1||Math.abs(point.y)>1;a.tag.style.left=(point.x+1)*50+'%';a.tag.style.top=(1-point.y)*50+'%';}
    }
    function tick(now){
      frameId=0;if(!visible||document.hidden)return;
      if(playing&&last&&now-last<1000/30){frameId=requestAnimationFrame(tick);return;}
      const elapsed=Math.min((now-(last||now))/1000,.07);last=now;
      if(playing){advance(elapsed*speed);draw();if(now-lastHUD>250){updateStatsNow();lastHUD=now;}}
      else if(dirty){paintParked(0);draw();updateStatsNow();}
      if(playing)frameId=requestAnimationFrame(tick);
    }
    function wake(){last=0;if(!frameId&&visible&&!document.hidden)frameId=requestAnimationFrame(tick);}
    const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)wake();else{cancelAnimationFrame(frameId);frameId=0;last=0;}},{rootMargin:'100px'});observer.observe(host);
    document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frameId);frameId=0;last=0;}else wake();});
    renderer.domElement.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch')return;
      const rect=renderer.domElement.getBoundingClientRect();const pointer=new T.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);const ray=new T.Raycaster();ray.setFromCamera(pointer,camera);const hit=ray.intersectObject(parkedMeshes[0])[0];
      tooltip.hidden=!hit;if(hit){const s=slots[hit.instanceId];tooltip.textContent=String.fromCharCode(65+s.strip)+'-'+String(s.row*2+(s.side<0?1:2)).padStart(2,'0')+' · 주차 중';tooltip.style.left=Math.min(rect.width-110,event.clientX-rect.left+12)+'px';tooltip.style.top=Math.max(8,event.clientY-rect.top-35)+'px';}
    });
    renderer.domElement.addEventListener('pointerleave',()=>tooltip.hidden=true);
    new ResizeObserver(resize).observe(host);
    engine={apply:synchronize,wake};
    function theme(){const light=window.StationTheme?.current==='light';scene.background.setHex(light?0xdce7e8:0x071521);asphalt.color.setHex(light?0x8b9190:0x536167);slab.material.color.setHex(light?0x9ba9a3:0x223b42);draw();}
    window.addEventListener('appearance-change',theme);
    renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();cancelAnimationFrame(frameId);observer.disconnect();fallback();});
    resize();theme();if(latest)apply();
  } catch(error){fallback();}
})();
