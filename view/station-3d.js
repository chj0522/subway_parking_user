(() => {
  const host=document.querySelector("#selection-map"),T=window.THREE;
  const status=document.querySelector(".map-status");
  if(!T){status.textContent="3D 지도를 불러오지 못했습니다.";return;}
  let renderer;
  try{renderer=new T.WebGLRenderer({antialias:true});}catch{status.textContent="WebGL을 지원하는 브라우저가 필요합니다.";return;}
  const scene=new T.Scene();
  scene.background=new T.Color(0x071521);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  scene.add(new T.HemisphereLight(0xffffff,0x354964,1.45));
  const sun=new T.DirectionalLight(0xffeed7,2.8);sun.position.set(-300,700,300);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-650,right:650,top:650,bottom:-650,near:1,far:1800});sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.6;scene.add(sun);
  const camera=new T.OrthographicCamera(-650,650,390,-390,1,2000);
  camera.position.set(380,540,720);camera.lookAt(0,0,0);
  const frame=document.createElement("div");frame.className="park-scene";host.replaceChildren(frame);
  frame.append(renderer.domElement);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const panel=document.createElement("div");host.append(panel);

  function box(parent,x,y,z,w,h,d,color){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color}));
    m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  box(scene,0,-14,0,1200,19,850,0x263e4a);
  box(scene,0,-25,0,1220,7,870,0x102431);
  const toWorld=([x,y])=>new T.Vector3(x-500,0,y-300);
  function routePath(points,color,width=7) {
    const vertices=points.map(toWorld);
    const closed=vertices[0].distanceTo(vertices[vertices.length-1])<.01;
    if(closed)vertices.pop();
    const corners=vertices.map((p,i)=>{
      if(!closed&&(i===0||i===vertices.length-1))return {entry:p,exit:p};
      const prev=vertices[(i+vertices.length-1)%vertices.length];
      const next=vertices[(i+1)%vertices.length];
      const cut=Math.min(32,p.distanceTo(prev)*.28,p.distanceTo(next)*.28);
      return {entry:p.clone().lerp(prev,cut/p.distanceTo(prev)),
        exit:p.clone().lerp(next,cut/p.distanceTo(next)),pivot:p};
    });
    const rounded=new T.CurvePath();
    for(let i=0;i<corners.length;i++){
      const {entry,exit,pivot}=corners[i];
      if(pivot)rounded.add(new T.QuadraticBezierCurve3(entry,pivot,exit));
      if(i<corners.length-1||closed)
        rounded.add(new T.LineCurve3(exit,corners[(i+1)%corners.length].entry));
    }
    // The render mesh and train movement share these same arc-length samples.
    const samples=rounded.getSpacedPoints(Math.ceil(rounded.getLength()/3));
    const path=new T.CurvePath();
    samples.slice(1).forEach((p,i)=>path.add(new T.LineCurve3(samples[i],p)));
    function ribbon(offset,width,y,color){
      const positions=[],indices=[];
      samples.forEach((p,i)=>{
        const tangent=samples[Math.min(i+1,samples.length-1)].clone()
          .sub(samples[Math.max(0,i-1)]).normalize();
        for(const side of [-1,1]){
          const d=offset+side*width/2;
          positions.push(p.x-tangent.z*d,y,p.z+tangent.x*d);
        }
        const j=i*2;
        if(i)indices.push(j-2,j,j-1,j,j+1,j-1);
      });
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
      geo.setIndex(indices);geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({color,side:T.DoubleSide}));
      mesh.receiveShadow=true;scene.add(mesh);
    }
    ribbon(0,width===3?5:29,-.5,width===3?0x687e8a:0x78838b);
    if(width!==3){
      for(const z of [-14,14])ribbon(z,1.5,.4,color);
      for(const z of [-9,-3,3,9]){
        ribbon(z,1.2,2.6,0xe1e6e8);
        ribbon(z,.65,1.6,0x8396a5);
      }
      const length=path.getLength();
      for(let d=0;d<length;d+=8){
        const u=d/length,p=path.getPoint(u),t=path.getTangent(u);
        const sleeper=box(scene,p.x,1,p.z,2,2,24,0x745d4b);
        sleeper.rotation.y=-Math.atan2(t.z,t.x);
      }
    }
    return path;
  }
  grayLines.forEach(([,d])=>{

    // Preserve the original SVG's move, horizontal, vertical and line commands.
    const commands=d.match(/[MLHV][^MLHV]*/g),points=[];
    let x=0,y=0;
    for(const command of commands){
      const v=command.slice(1).trim().split(/[ ,]+/).map(Number);
      if(command[0]==="H")x=v[0];
      else if(command[0]==="V")y=v[0];
      else [x,y]=v;
      points.push([x,y]);
    }
    routePath(points,0x425469,3);
  });
  const layouts=[
    {station:"강남",id:"1002",name:"2호선",color:0x21ab76,
      points:routes[0].points,target:[690,445]},
    {station:"강남",id:"1077",name:"신분당선",color:0xc73758,
      points:[[690,145],[690,205],[690,275],[690,445],[690,550],[690,635],[735,690]],target:[690,445]},
    {station:"여의도",id:"1005",name:"5호선",color:0x9f73d9,
      points:[[-65,110],[75,110],[165,110],[290,235],[390,235],[470,160],[540,100],[605,30]],target:[290,235]},
    {station:"여의도",id:"1009",name:"9호선",color:0xc6a666,
      points:[[-65,355],[45,355],[145,300],[225,300],[290,235],[390,335],[520,365],[595,320],[690,275],[805,275],[920,330],[1005,330]],target:[290,235]}
  ];
  const names=[];
  // Screen-facing signs stay anchored beside the corresponding track.
  for(const [point,text,color] of [
    [[650,46],"2호선","#008653"],
    [[738,515],"신분당선","#a82443"],
    [[161,76],"5호선","#7950b5"],
    [[770,403],"9호선","#806629"]
  ]){
    const el=document.createElement("span");
    el.className="station-route-sign";
    el.textContent=text;
    el.style.backgroundColor=color;
    frame.append(el);
    const anchor=toWorld(point);anchor.y=12;
    names.push({point:anchor,el});
  }
  function stationLabel(point,name,target){
    const p=toWorld(point);
    const major=target!==undefined;
    if(major) {
    const palette=target===0?{wall:0xdbeafa,roof:0x286ac5,trim:0x17467f}:{wall:0xffe8bc,roof:0xd67a27,trim:0x88461d};
    // Stations sit alongside the tracks, leaving a clear view of moving trains.
    const building=new T.Group();
    building.position.copy(p);
    let nearest=Infinity,angle=0;
    layouts.forEach(route=>route.points.slice(1).forEach((end,i)=>{
      const a=toWorld(route.points[i]),b=toWorld(end);
      const q=new T.Line3(a,b).closestPointToPoint(p,true,new T.Vector3());
      if(q.distanceTo(p)<nearest){nearest=q.distanceTo(p);angle=Math.atan2(b.z-a.z,b.x-a.x);}
    }));
    building.rotation.y=-angle;scene.add(building);
    const w=72;
    for(const side of [-1,1]){
      box(building,0,4,side*21,w,7,12,0xe0d7ba);
      box(building,0,8,side*16,w,1,1.8,0xffcf54);
      for(const x of [-w*.38,0,w*.38]){
        box(building,x,16,side*24,2,17,2,0x567787);
        box(building,x,10,side*26,9,1,3,0xa27b50);
      }
      const roof=box(building,0,26,side*23,w+6,3,18,palette.roof);
      roof.rotation.x=side*.1;
    }
    box(building,w*.25,16,40,major?38:24,27,22,palette.wall);
    box(building,w*.25,21,51.2,major?30:18,10,.8,0x3b6479);
    box(building,w*.25,32,40,major?43:29,5,27,palette.roof);
    box(building,w*.25,5,55,major?38:24,5,10,0xc2bda9);
    if(major){
      box(building,0,32,0,12,4,65,0xc9dce2);
      box(building,0,37,0,14,5,65,palette.trim);
    }
    p.y=48;
    } else {
      box(scene,p.x,2,p.z,5,3,5,0xe5edf3);
      p.y=13;
    }
    const el=document.createElement(target===undefined?"span":"a");
    el.className="scene-label "+(target===undefined?"place":"lot");
    if(major)el.style.background=target===0?"#286ac5":"#a65b1f";
    el.textContent=name+(target===undefined?"":" →");
    if(target!==undefined)el.href="station.html?target="+target;
    frame.append(el);names.push({point:p,el});
  }
  const trains=[];
  let hoveredTrain=null;
  layouts.forEach(({station,id,name,color,points,target})=>{
    const path=routePath(points,color);
    // Locate the target on its polyline, including the middle of a segment.
    const destination=toWorld(target);
    let distance=0,targetDistance=0,best=Infinity;
    for(const segment of path.curves){
      const line=new T.Line3(segment.v1,segment.v2);
      const closest=line.closestPointToPoint(destination,true,new T.Vector3());
      if(closest.distanceTo(destination)<best){
        best=closest.distanceTo(destination);
        targetDistance=distance+segment.v1.distanceTo(closest);
      }
      distance+=segment.getLength();
    }
    for(const direction of [1,-1]){
      const train=new T.Group();scene.add(train);train.visible=false;
      const doors=[],coaches=[];
      for(let c=0;c<3;c++){
        const coach=new T.Group();train.add(coach);coaches.push(coach);
        const x=0;
        box(coach,x,7,0,16.8,8,8,0xe1e7ec);
        box(coach,x,3.4,0,15,2,7,0x2c3d4c);
        box(coach,x,11.3,0,16,1.4,7.6,0xc6d2dc);
        box(coach,x-2,12.4,0,5,1,5,0x8ca1b0);
        for(const side of [-1,1]){
          box(coach,x,5,side*4.05,16.8,1.4,.3,color);
          for(const k of [-5.8,0,5.8])
            box(coach,x+k,8.6,side*4.15,2.9,3,.25,0x16384c);
          for(const k of [-3,3]){
            const door=box(coach,x+k,7.6,side*4.2,2,6,.3,0xaabdc9);
            box(coach,x+k,9,side*4.4,1.3,2,.2,0x254e65);
            doors.push({door,x:door.position.x,side,k});
          }
          for(const wheel of [-5,5]){
            const mesh=new T.Mesh(new T.CylinderGeometry(1.4,1.4,1,8),new T.MeshLambertMaterial({color:0x263440}));
            mesh.rotation.x=Math.PI/2;mesh.position.set(x+wheel,2.7,side*3.3);coach.add(mesh);
          }
        }
        
      }
      const cab=coaches[0];
      const nose=box(cab,8.5,7.7,0,2,7,7.7,color);
      nose.rotation.z=-.1;
      box(cab,9.55,9,0,.3,3.3,6,0x112e42);
      for(const side of [-1,1])box(cab,9.8,5.3,side*2.5,.4,1,1.3,0xfff3bd);
      const badge=document.createElement("span");
      badge.className="train-status";badge.hidden=true;frame.append(badge);
      const card=document.createElement("p");card.className="station-train-state";panel.append(card);
      const title=station+" · "+name+" · "+(direction===1?"상행/내선":"하행/외선");
      card.textContent=title+" — 조회 중";
      trains.push({station,id,train,coaches,doors,badge,path,targetDistance,length:distance,direction,card,title,row:null});
    }
  });
  for(const [x,y,name] of [[220,165,"영등포시장"],[390,235,"여의나루"],[225,300,"국회의사당"],
    [390,335,"샛강"],[520,365,"노량진"],[145,300,"당산"],[45,355,"선유도"],[595,320,"동작"],[805,275,"사평"],[920,330,"고속터미널"],[75,110,"영등포구청"],[470,160,"마포"],[540,100,"공덕"],[690,145,"신사"],[690,205,"논현"],[690,635,"양재시민의숲"],[550,445,"교대"],[790,445,"역삼"],[690,275,"신논현"],[690,550,"양재"]])
    stationLabel([x,y],name);
  stationLabel([290,235],"여의도역",1);
  stationLabel([690,445],"강남역",0);
  let received=0,requesting=false;
  async function refresh(){
    if(requesting||document.hidden)return;
    requesting=true;
    try{
      const response=await window.fetchMapData("/subway-arrivals",{signal:AbortSignal.timeout(13000)});
      if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(error.detail||"도착 정보 조회 실패");}
      const rows=await response.json();received=Date.now();
      trains.forEach(t=>{
        const candidates=rows.filter(r=>r.statnNm===t.station&&String(r.subwayId)===t.id&&
          (t.direction===1?/상행|내선/:/하행|외선/).test(r.updnLine));
        candidates.sort((a,b)=>Number(a.barvlDt)-Number(b.barvlDt));
        t.row=candidates[0]||null;
        t.card.textContent=t.title+" — "+(t.row?((t.row.arvlMsg2||"도착 정보 수신")+" · "+(t.row.trainLineNm||"")):"운행 정보 없음");
      });
      status.textContent="실시간 도착 정보 · 20초 갱신";
    }catch(e){
      status.textContent=e.message;
      trains.forEach(t=>{t.row=null;t.card.textContent=t.title+" — 도착 정보 연결 대기";});
    }finally{requesting=false;}
  }
  function animate(){
    inspectTrain();
    const age=(Date.now()-received)/1000;
    trains.forEach(t=>{
      t.train.visible=!!t.row&&age<60;
      t.badge.hidden=t!==hoveredTrain||!t.train.visible;
      if(!t.row)return;
      const code=String(t.row.arvlCd),seconds=Math.max(0,Number(t.row.barvlDt)||0);
      let x;
      if(code==="1")x=0;
      else if(code==="2")x=Math.min(330,age*12);
      else x=-Math.min(330,Math.max(0,seconds-age)*1.4);
      const raw=t.targetDistance+t.direction*x;
      const closed=t.id==="1002";
      function sample(distance){
        const d=closed?((distance%t.length)+t.length)%t.length:T.MathUtils.clamp(distance,0,t.length);
        const u=d/t.length,p=t.path.getPoint(u),heading=t.path.getTangent(u).multiplyScalar(t.direction);
        p.x-=heading.z*6;p.z+=heading.x*6;
        return p;
      }
      t.coaches.forEach((coach,i)=>{
        const distance=raw-t.direction*i*18;
        const front=sample(distance+t.direction*5),back=sample(distance-t.direction*5);
        const heading=front.clone().sub(back);
        coach.position.copy(front.add(back).multiplyScalar(.5));
        coach.rotation.y=-Math.atan2(heading.z,heading.x);
      });
      const remaining=Math.max(0,seconds-age);
      const label=code==="1"?"도착 · 정차 중":code==="2"?"출발":
        remaining>0?Math.ceil(remaining/60)+"분 뒤 도착 예정":"도착 정보 확인 중";
      t.badge.textContent=label;
      t.badge.dataset.state=code==="1"?"arrived":code==="2"?"departed":"approaching";
      const anchor=t.coaches[0].position.clone();anchor.y=25;
      const projected=anchor.project(camera);
      t.badge.style.left=(projected.x+1)*50+"%";
      t.badge.style.top=(1-projected.y)*50+"%";
      t.badge.hidden=t!==hoveredTrain||!t.train.visible||Math.abs(projected.x)>1||Math.abs(projected.y)>1;
      for(const {door,x,k} of t.doors)
        door.position.x=x+(code==="1"?(k<0?-1.1:1.1):0);
      // Arrival and departure are reported only when confirmed by the provider.
      if(age>=60)t.card.textContent=t.title+" — 정보 갱신 지연";
    });
    for(const {point,el} of names){
      const p=point.clone().project(camera);
      el.hidden=Math.abs(p.x)>1 || Math.abs(p.y)>1 || Math.abs(p.z)>1;
      el.style.left=(p.x+1)*50+"%";el.style.top=(1-p.y)*50+"%";
    }
    renderer.render(scene,camera);
    requestAnimationFrame(animate);
  }
  new ResizeObserver(()=>{
    renderer.setSize(frame.clientWidth,frame.clientHeight,false);
    camera.top=650*frame.clientHeight/frame.clientWidth;camera.bottom=-camera.top;camera.updateProjectionMatrix();
  }).observe(frame);
  const legend=document.querySelector("#map-legend");
  legend.textContent="기존 개략 노선도 기준 · 2호선 순환선 / 신분당선 / 여의도 5·9호선";
  let yaw=.48,zoom=1,drag;
  function view(){
    camera.position.set(Math.sin(yaw)*1000,540,Math.cos(yaw)*1000);
    camera.lookAt(0,0,0);camera.zoom=zoom;camera.updateProjectionMatrix();
  }
  const tools=document.createElement("div");tools.className="scene-tools";frame.append(tools);
  for(const [text,name,action] of [
    ["↶","왼쪽 회전",()=>yaw-=.25],["↷","오른쪽 회전",()=>yaw+=.25],
    ["＋","확대",()=>zoom=Math.min(3,zoom*1.2)],["−","축소",()=>zoom=Math.max(.8,zoom/1.2)],
    ["초기화","처음 시점",()=>{yaw=.48;zoom=1;}]]){
    const button=document.createElement("button");button.textContent=text;button.type="button";
    button.setAttribute("aria-label",name);button.onclick=()=>{action();view();};tools.append(button);
  }
  const raycaster=new T.Raycaster(),pointer=new T.Vector2();
  let pointerX=0,pointerY=0,pointerInside=false,dragMoved=false;
  function inspectTrain(){
    if(!pointerInside||drag!==undefined)return;
    const bounds=renderer.domElement.getBoundingClientRect();
    pointer.set((pointerX-bounds.left)/bounds.width*2-1,1-(pointerY-bounds.top)/bounds.height*2);
    raycaster.setFromCamera(pointer,camera);
    const hit=raycaster.intersectObjects(trains.filter(t=>t.train.visible).map(t=>t.train),true)[0];
    hoveredTrain=hit?trains.find(t=>{
      let obj=hit.object;
      while(obj){if(obj===t.train)return true;obj=obj.parent;}
      return false;
    }):null;
    renderer.domElement.style.cursor=hoveredTrain?"help":"grab";
  }
  renderer.domElement.onpointerdown=e=>{
    pointerX=e.clientX;pointerY=e.clientY;pointerInside=true;dragMoved=false;
    drag=e.clientX;hoveredTrain=null;renderer.domElement.setPointerCapture(e.pointerId);
  };
  renderer.domElement.onpointermove=e=>{
    pointerX=e.clientX;pointerY=e.clientY;pointerInside=true;
    if(drag===undefined){inspectTrain();return;}
    const dx=e.clientX-drag;
    if(Math.abs(dx)>1)dragMoved=true;
    yaw-=dx*.006;drag=e.clientX;view();
  };
  renderer.domElement.onpointerup=()=>{
    drag=undefined;
    if(!dragMoved)inspectTrain();
  };
  renderer.domElement.onlostpointercapture=()=>{drag=undefined;};
  renderer.domElement.onpointerleave=()=>{pointerInside=false;hoveredTrain=null;};
  frame.addEventListener("wheel",e=>{
    e.preventDefault();
    zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.0015),.8,4);
    hoveredTrain=null;view();
  },{passive:false});
  view();
  refresh();setInterval(refresh,20000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  animate();
  window.StationTheme?.bindScene(scene,renderer,camera,{0x263e4a:0xa9bdb0,0x102431:0x647e7e});
})();
