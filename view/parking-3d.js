/* The SVG remains available when WebGL is unavailable. */
(() => {
  const host = document.querySelector("#selection-map");
  const fallback = host.firstElementChild;
  const T = window.THREE;
  if (!T) return;
  let renderer;
  try {
    renderer = new T.WebGLRenderer({antialias:true, alpha:false});
  } catch {
    return;
  }
  const scene = new T.Scene();
  scene.background = new T.Color(0x071521);
  const camera = new T.OrthographicCamera(-660,660,384,-384,1,4000);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const sun = new T.DirectionalLight(0xfff3d9,2.9);
  sun.position.set(-480,850,350);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera,{left:-820,right:820,top:820,bottom:-820,near:10,far:2200});
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.55;
  scene.add(sun,new T.HemisphereLight(0xffffff,0x7899b7,1.15));

  // Batch repeated solids by geometry. Local coordinates follow each lot or street.
  const cube = new T.BoxGeometry();
  const pine = new T.ConeGeometry(1,1,6);
  const crown = new T.DodecahedronGeometry(1);
  const batches = new Map();
  let buildingName=null;
  const matrix = new T.Object3D();
  function solid(shape,x,y,z,w,h,d,color,angle=0) {
    matrix.position.set(x,y,z);
    matrix.scale.set(w,h,d);
    matrix.rotation.y = -angle;
    matrix.updateMatrix();
    if (!batches.has(shape)) batches.set(shape,[]);
    batches.get(shape).push([matrix.matrix.clone(),new T.Color(color),buildingName]);
  }
  function block(x,y,z,w,h,d,color,angle=0) {
    solid(cube,x,y,z,w,h,d,color,angle);
  }
  function local(x,z,a) {
    return (u,y,v,w,h,d,c)=>block(x+u*Math.cos(a)-v*Math.sin(a),y,
      z+u*Math.sin(a)+v*Math.cos(a),w,h,d,c,a);
  }
  function line(x,z,X,Z,y,width,height,color) {
    block((x+X)/2,y,(z+Z)/2,Math.hypot(X-x,Z-z),height,width,color,Math.atan2(Z-z,X-x));
  }
  function tree(x,z,r=10,y=0) {
    block(x,y+6,z,3,12,3,0x835843);
    if (Math.floor(Math.abs(x))%5<2) {
      solid(pine,x,y+r*1.55,z,r,r*2.25,r,0x18816c);
      solid(pine,x,y+r*2.35,z,r*.79,r*1.95,r*.79,0x41a66e);
      return;
    }
    solid(crown,x,y+1.55*r,z,r,r*1.32,r,[0x36986c,0x64b65e,0x89c85f][Math.abs(Math.round(x))%3]);
  }
  // OSM zoom 15 pixel offsets from tile 27936/12693. Rotate the entire
  // street plan to frame the waterfront without changing relative distances.
  function mapPoint(u,v,h=0) {
    return new T.Vector3(1.12*(u-335)+.88*(v-235),h,-.88*(u-335)+1.12*(v-235));
  }
  const mapPath=points=>points.map(([u,v])=>mapPoint(u,v));
  const bank=mapPath([[-370,-83],[0,17],[184,54],[288,87],[363,124],
    [421,160],[496,234],[557,306],[631,388],[675,471],[798,690]]);
  const riverside=mapPath([[-97,231],[-67,105],[-55,78],[-30,65],
    [0,62],[65,70],[180,106],[260,142],[320,171],[345,182],[366,193],
    [401,230],[475,297],[521,344],[552,373],[598,421],[620,457],
    [627,485],[624,504],[604,520],[480,552],[356,550],[231,522],[109,449],[65,429],[-21,350],[-80,308],[-97,231]]);
  const labels=[];
  function label(x,y,z,name,kind="place",target) {
    labels.push({point:new T.Vector3(x,y,z),name,kind,target});
  }
  function caption(u,v,h,name,kind) {
    const p=mapPoint(u,v);
    label(p.x,h,p.z,name,kind);
  }
  function ribbon(points,width,y,color) {
    const vertices=[],indices=[];
    points.forEach((p,i)=>{
      const tangent=points[Math.min(i+1,points.length-1)].clone()
        .sub(points[Math.max(0,i-1)]).normalize();
      for(const k of [-width/2,width/2])
        vertices.push(p.x-tangent.z*k,y,p.z+tangent.x*k);
      const j=i*2;
      if(i) indices.push(j-2,j-1,j,j,j-1,j+1);
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({color,side:T.DoubleSide}));
    mesh.receiveShadow=true;
    scene.add(mesh);
  }
  const streets=[];
  function avenue(points,width=17,y=1.2) {
    for(let i=1;i<points.length;i++) streets.push({segment:new T.Line3(points[i-1],points[i]),width});
    ribbon(points,width,y,0x7d90a2);
    if(width<15)return;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],n=Math.ceil(a.distanceTo(b)/23);
      for(let j=0;j<n;j++){
        const p=a.clone().lerp(b,(j+.5)/n);
        block(p.x,y+.2,p.z,Math.min(11,a.distanceTo(b)/n*.6),.3,1.2,0xfff9df,Math.atan2(b.z-a.z,b.x-a.x));
      }
    }
  }
  block(0,-14,0,3400,4,3400,0x154f68);
  const land=new T.Shape(bank.map(p=>new T.Vector2(p.x,-p.z)));
  land.lineTo(1700,-1550);
  land.lineTo(-1700,-1550);
  // One longitudinal profile drives the ground opening, ramps and vehicle path.
  const tunnelCenter=mapPoint(165,325);
  const axis=mapPoint(189,355).sub(mapPoint(141,295)).normalize();
  const tunnelAngle=Math.atan2(axis.z,axis.x);
  const tunnel=local(tunnelCenter.x,tunnelCenter.z,tunnelAngle);
  function tunnelPoint(distance,height=0,offset=0) {
    return new T.Vector3(tunnelCenter.x+axis.x*distance-axis.z*offset,
      height,tunnelCenter.z+axis.z*distance+axis.x*offset);
  }
  const portal=72,run=53,end=portal+run;
  const opening=[[-end,-11],[end,-11],[end,11],[-end,11]].map(([d,z])=>{
    const p=tunnelPoint(d,0,z);
    return new T.Vector2(p.x,-p.z);
  });
  land.holes.push(new T.Path(opening));
  const island=new T.Mesh(new T.ExtrudeGeometry(land,{depth:13,bevelEnabled:false}),
    new T.MeshLambertMaterial({color:0x516b78}));
  island.rotation.x=-Math.PI/2;
  island.position.y=-13;
  island.receiveShadow=true;
  scene.add(island);
  ribbon(bank.map(p=>p.clone().add(new T.Vector3(0,0,34))),72,.25,0x478a73);
  ribbon(bank,5,.5,0xfff1d3);
  ribbon(bank.map(p=>p.clone().add(new T.Vector3(0,0,14))),6,.6,0xffefcf);
  for(let i=1;i<bank.length;i++) {
    const a=bank[i-1],b=bank[i];
    for(let t=0;t<1;t+=26/a.distanceTo(b)){
      const p=a.clone().lerp(b,t);
      if(Math.min(...[-327,-3,363].map(x=>Math.abs(p.x-x)))>32)
        tree(p.x,p.z+7,5+Math.abs(Math.round(p.x)%4));
    }
  }
  for(let i=0;i<155;i++)
    block(i*197%1800-900,-11.6,-165-i*89%650,9+i%21,.35,1.8,0x62aac6,.08);
  const bam=mapPoint(314,-84);
  solid(crown,bam.x,-12,bam.z,208,17,55,0x83bd65,-.15);
  for(let i=0;i<39;i++) tree(bam.x-158+i*8,bam.z+Math.sin(i*8)*19+23-i*1.2,9+i%6,-3);
  const tributary=mapPath([[-141,25],[-140,220],[-130,326],[-40,411],
    [94,502],[224,586],[370,614],[505,611],[674,559],[704,509],[703,474]]);
  ribbon(tributary.slice(0,-1),83,.36,0x9dce85);
  ribbon(tributary,49,.48,0x215c74);
  avenue(riverside,22,1.6);
  const westApproach=[mapPoint(64,196),tunnelPoint(-end)];
  const eastApproach=[tunnelPoint(end),mapPoint(236,419),mapPoint(312,542)];
  avenue(westApproach,22);
  avenue(eastApproach,22);
  const tunnelLine=new T.Line3(tunnelPoint(-end),tunnelPoint(end));
  streets.push({segment:tunnelLine,width:32});
  tunnel(0,-1,0,portal*2,2.4,24,0xd9e3df);
  tunnel(0,-10.6,0,portal*2,1,22,0x243748);
  for(const sign of [-1,1]) {
    const ramp=new T.Group();
    const center=tunnelPoint(sign*(portal+run/2),-4.45);
    ramp.position.copy(center);
    ramp.rotation.order="YXZ";
    ramp.rotation.y=-tunnelAngle;
    ramp.rotation.z=sign*Math.atan2(11.3,run);
    function pavement(d,y,z,w,h,depth,color) {
      const mesh=new T.Mesh(cube,new T.MeshLambertMaterial({color}));
      mesh.scale.set(w,h,depth);
      mesh.position.set(d,y,z);
      mesh.receiveShadow=true;
      ramp.add(mesh);
    }
    const length=Math.hypot(run,11.3);
    pavement(0,-.5,0,length+.4,1,22,0x455970);
    pavement(0,.1,0,length,.2,.7,0xffd256);
    for(const side of [-1,1]) {
      pavement(0,.1,side*9,length,.2,.6,0xffffff);
      const mid=sign*(portal+run/2);
      tunnel(mid,-3.8,side*11,run,12,2.2,0x93a7b6);
      tunnel(mid,2.7,side*11,run,1.3,2.6,0xe7eff2);
      for(let j=0;j<6;j++)
        tunnel(sign*(portal+5+j*8),3.5,side*11,4,.6,2.5,0xffbb36);
      tunnel(sign*portal,-3,side*11,6,14,3,0x617688);
    }
    scene.add(ramp);
    tunnel(sign*portal,3,0,7,5,27,0x38546c);
    tunnel(sign*portal,5.8,0,8,1,28,0x344d61);
    for(const side of [-1,1]) {
      tunnel(sign*portal,6.45,side*11,7,0.4,4,0xffc343);
      tunnel(sign*portal,6.45,side*5,5,0.4,4,0x009879);
      tunnel(sign*portal,6.75,side*5,3,0.3,1.4,0xc1fff2);
    }
    tunnel(sign*(portal+3.6),2.8,0,.4,3.5,17,0x006c62);
    for(const lane of [-5,5])
      tunnel(sign*(portal+4),2.9,lane,.7,1.6,2.6,0x64ffb6);
  }
  avenue(mapPath([[166,128],[217,187],[241,220]]),12);
  const financial=mapPath([[308,234],[327,259],[411,363],[465,431],[547,535]]);
  avenue(financial,15);
  for(const street of [
    [[92,79],[219,237]],[[128,259],[222,185]],
    [[47,371],[138,301],[192,258],[309,167]],
    [[272,334],[355,270],[404,232]],[[165,480],[235,419],[335,338],[431,268]],
    [[258,527],[377,433],[474,360],[506,332]],
    [[367,550],[467,477],[560,407],[569,392]],
    [[397,226],[490,344],[578,457],[606,513]],
    [[456,284],[510,351],[557,441],[610,482]],
    [[250,284],[312,364],[402,475],[458,551]]
  ]) avenue(mapPath(street),10);
  // Yeouido Park boundary, © OpenStreetMap contributors, way 682334253.
  const park=mapPath([
    [76.61,409.15],[54.86,368.85],[54.85,368.37],[55,367.86],[56.69,366.13],
    [175.6,273.25],[192.14,260.12],[302.65,173.37],[303.92,172.75],[304.73,172.68],
    [305.58,172.75],[307.32,173.86],[340.7,193.95],[343.57,196.37],[344.89,198.11],
    [344.84,199.84],[341.84,202.54],[324.64,216.61],[314.52,224.69],[307.37,230.33],
    [291.78,242.55],[270.36,257.9],[267.37,260.97],[175.65,333.83],[134.27,366.06],
    [78.65,409.81],[78.1,409.92],[77.4,409.81]
  ]);
  const parkShape=new T.Shape(park.map(p=>new T.Vector2(p.x,-p.z)));
  const lawn=new T.Mesh(new T.ShapeGeometry(parkShape),new T.MeshLambertMaterial({color:0x407c66}));
  lawn.rotation.x=-Math.PI/2;
  lawn.position.y=2;
  lawn.receiveShadow=true;
  scene.add(lawn);
  // Distances along and across the park, from the southwest end.
  const parkAxis=mapPoint(325,185).sub(mapPoint(67,389)).normalize();
  const across=new T.Vector3(parkAxis.z,0,-parkAxis.x);
  const parkCenter=mapPoint(195,288);
  function inPark(p) {
    const delta=p.clone().sub(parkCenter);
    return Math.abs(delta.dot(parkAxis))<261 && Math.abs(delta.dot(across))<56;
  }
  function parkPoint(t,offset) {
    return parkCenter.clone().addScaledVector(parkAxis,t).addScaledVector(across,offset);
  }
  const walk=[];
  for(let i=0;i<=32;i++) {
    const t=-206+i*13;
    walk.push(parkPoint(t,7*Math.sin(i*.57)));
    for(const side of [-1,1]) {
      const p=parkPoint(t,side*(19+4*Math.cos(i*2+side)));
      tree(p.x,p.z,6+i%4,2);
    }
  }
  ribbon(walk,5,2.3,0xffedcc);
  const plaza=parkPoint(25,0);
  block(plaza.x,2.4,plaza.z,36,.2,51,0xeee4cc,Math.atan2(parkAxis.z,parkAxis.x));
  const bridges=[];
  function bridge(u,v,north,south,name) {
    const junction=mapPoint(u,v);
    const {x,z}=junction;
    const dir=mapPoint(...north).sub(junction);
    const a=Math.atan2(dir.x,-dir.z),length=980;
    const deck=local(x,z,a);
    const approach=[junction,...mapPath(south)];
    bridges.push({x,z,a,length,approach,name});
    avenue(approach,24,1.8);
    // Ramp descends from bridge deck to the riverside street.
    const ramp=new T.Mesh(new T.BoxGeometry(34,5,130),new T.MeshLambertMaterial({color:0x879aaa}));
    ramp.rotation.order="YXZ";
    ramp.rotation.y=-a;
    ramp.rotation.x=Math.atan(18/129);
    ramp.position.set(x+64*Math.sin(a),8,z-64*Math.cos(a));
    ramp.castShadow=ramp.receiveShadow=true;
    scene.add(ramp);
    const paint=new T.MeshLambertMaterial({color:0xffffff});
    const dash=new T.BoxGeometry(1.6,.4,11);
    for(let i=-54;i<64;i+=22) {
      const stripe=new T.Mesh(dash,paint);
      stripe.position.set(0,2.6,i);
      ramp.add(stripe);
    }
    deck(0,17,-(length+128)/2,34,5,length-128,0x748ba1);
    for(const side of [-15,15]) deck(side,21,-(length+128)/2,3,4,length-128,0xf5f3df);
    for(let i=140;i<length;i+=22) deck(0,20,-i,1.6,.5,11,0xffffff);
    for(let i=145;i<length;i+=69) {
      deck(0,0,-i,20,34,8,0xa3b4be);
      deck(0,12,-i,30,6,11,0xc9d4dc);
    }
    label(x+(z+301)*Math.tan(a),26,-301,name,"bridge");
  }
  bridge(180,106,[235,0],[[65,196],[-80,308],[-270,452]],"서강대교");
  bridge(366,193,[512,74],[[175,342],[65,429],[-150,598]],"마포대교");
  bridge(552,373,[740,246],[[429,459],[295,552],[20,743]],"원효대교");

  // Rectangles preserve the published area. Width follows the riverbank in scene units.
  const lots=[
    {n:1,area:17483,center:[596.45,379.09],width:76,angle:.21,exit:[587,410],target:0},
    {n:2,area:6630,center:[406.51,201.11],width:46,angle:.34,exit:[389,217]},
    {n:3,area:21630,center:[231.64,101.07],width:84,angle:-.28,exit:[225,126],target:1}
  ];
  const unitsPerMeter=Math.hypot(1.12,.88)*2**23/(40075016.686*Math.cos(37.53*Math.PI/180));
  const parkingMeshes=[];
  function parkingLot({n,area,center,width,angle,exit,target}) {
    const depth=area*unitsPerMeter**2/width;
    const group=new T.Group();
    group.position.copy(mapPoint(...center,2.2));
    group.rotation.y=-angle;
    scene.add(group);
    const surface=new T.Mesh(new T.BoxGeometry(width,1.4,depth),
      new T.MeshLambertMaterial({color:0x526777}));
    surface.position.y=-.7;
    surface.receiveShadow=true;
    group.add(surface);

    // Keep the original low-poly cars legible even in the smallest lot.
    const columns=Math.floor((width-2)/10);
    const rows=depth>=32?2:1;
    const pitch=(width-2)/columns;
    const slots=[];
    const markings=[];
    for(let row=0;row<rows;row++) {
      const z=(row===0?-1:1)*(depth/2-7.5);
      for(let i=0;i<=columns;i++) {
        const x=1-width/2+i*pitch;
        markings.push(x,.15,z-6.5,x,.15,z+6.5);
        if(i<columns)slots.push({x:x+pitch/2,z});
      }
      const edge=z+(row===0?-6.5:6.5);
      markings.push(1-width/2,.15,edge,width/2-1,.15,edge);
    }
    const lines=new T.BufferGeometry();
    lines.setAttribute("position",new T.Float32BufferAttribute(markings,3));
    group.add(new T.LineSegments(lines,new T.LineBasicMaterial({color:0xf4f7fe})));

    // Keep occupied spaces stable when the reported percentage changes.
    let seed=n;
    for(let i=slots.length-1;i>0;i--) {
      seed=seed*16807%2147483647;
      const j=seed%(i+1);
      [slots[i],slots[j]]=[slots[j],slots[i]];
    }
    const colors=[0xfdfdfd,0xf9ad47,0x4996db,0xec6d59,0xc0d3da];
    const cars=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),slots.length*3);
    slots.forEach(({x,z},i)=>{
      const color=colors[(i*3+n)%colors.length];
      const parts=[[7,3.5,11.16,1.8,color],[6,2.5,8.28,3.8,0x264964],[6,.8,5.4,5.2,color]];
      parts.forEach(([w,h,d,y,paint],j)=>{
        cars.setMatrixAt(i*3+j,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
        cars.setColorAt(i*3+j,new T.Color(paint));
      });
    });
    cars.computeBoundingSphere();
    cars.count=0;
    group.add(cars);
    avenue([group.position.clone().setY(0),mapPoint(...exit)],6);
    label(group.position.x,5,group.position.z,"제"+n+"주차장",target===undefined?"closed":"lot",target);
    const sign=labels[labels.length-1];
    sign.availability="주차 정보 확인 중";
    surface.userData.parking=cars.userData.parking=sign;
    parkingMeshes.push(surface,cars);
    sign.corners=[-1,1].flatMap(x=>[-1,1].map(z=>
      group.localToWorld(new T.Vector3(x*width/2,6,z*depth/2))));
    return reading=>{
      const {capacity,occupied,forecast}=reading||{};
      const available=reading?.available ?? (Number.isInteger(capacity) && Number.isInteger(occupied) ? capacity-occupied : null);
      if(!Number.isInteger(available) || available<0) {
        sign.availability="주차 정보 확인 불가";
        return false;
      }
      const count=available.toLocaleString("ko-KR");
      sign.availability=forecast ? "현재 예측 주차 가능 "+count+"대 (실측 미수신)" : "실시간 주차 가능 "+count+"대";
      // 공식 면수 범위에 맞는 값이 있을 때만 차량 배치를 갱신합니다.
      if(Number.isInteger(capacity) && capacity>0 && available<=capacity) {
        cars.count=Math.round((1-available/capacity)*slots.length)*3;
      }
      return true;
    };
  }
  const parked=lots.map(parkingLot);
  // 실시간 제공처에 특정 주차장이 누락되면 상세 화면과 동일한 현재 10분 예측을 조회합니다.
  let parkingRefresh=0;
  const pollParking=watchMapFeed("/parked-cars",60000,async readings=>{
    const revision=++parkingRefresh;
    const missing=lots.filter((lot,i)=>!parked[i](readings[lot.n]) && lot.target!==undefined);
    const refreshTooltip=()=>{
      if(activeLot)showTooltip(activeLot.name+" · "+activeLot.availability,lastX,lastY);
    };
    refreshTooltip();
    if(!missing.length)return;
    try {
      const now=new Date();
      const slot=Math.floor(Transit.minute(now)/10)*10;
      const predictions=await Transit.rows("parking_prediction",Transit.date(now));
      if(revision!==parkingRefresh)return;
      for(const lot of missing) {
        const row=predictions.filter(item=>item.parking_id==="parking-"+lot.n &&
          Transit.minute(item.target_at)===slot && !item.model_version.startsWith("parking-"))
          .sort((a,b)=>Date.parse(b.generated_at)-Date.parse(a.generated_at))[0];
        if(row)parked[lots.indexOf(lot)]({capacity:row.capacity,available:row.available,forecast:true});
      }
      refreshTooltip();
    } catch {
      // 실측과 해당 시간대 예측 모두 없을 때에는 확인 불가 상태를 유지합니다.
    }
  });
  // OSM footprint bearings measured clockwise from east in tile space.
  // Transform the direction just like mapPoint, without translating the origin.
  function footprintAngle(degrees) {
    const radians=T.MathUtils.degToRad(degrees);
    const u=Math.cos(radians),v=Math.sin(radians);
    return Math.atan2(1.12*v-.88*u,1.12*u+.88*v);
  }
  const districtAxis=footprintAngle(52);
  function tower(x,z,h,w=42,gold=false,depth=gold?21:34) {
    const put=local(x,z,gold?footprintAngle(-38):districtAxis);

    const facade=[0xffedcf,0xf5f7ff,0xc6e1e6,0xf9cfb5][Math.round(Math.abs(x))%4];
    put(0,h/2,0,w,h,depth,gold?0xd89332:facade);
    for(let i=7;i<h-3;i+=12) {
      put(0,i,0,w+.25,4,depth+.4,gold?0xffce66:0x719db6);
    }
    put(0,h+2,0,w*.56,4,depth*.56,gold?0xffdc8e:0xc6d5de);
  }
  // National Assembly, with a colonnade and a faceted copper dome.
  const assembly=mapPoint(0,114);
  const hall=local(assembly.x,assembly.z,footprintAngle(-38));
  hall(0,.5,0,118,1,100,0x98cf89);
  buildingName="국회의사당";
  hall(0,2,0,112,3,71,0xe8dfcf);
  hall(0,17,0,87,29,47,0x9cafb4);
  for(let i=-5;i<=5;i++) for(const side of [-1,1])
    hall(i*9,17,side*27,4,30,5,0xfff6df);
  for(let i=0;i<4;i++) hall(0,1+i,41-i*2,38,2,5,0xf8f1df);
  hall(0,33,0,104,5,65,0xfff9e9);
  const dome=new T.SphereGeometry(1,16,6,0,Math.PI*2,0,Math.PI/2);
  solid(dome,assembly.x,35,assembly.z,27,23,27,0x47af9a);
  hall(0,60,0,3,6,3,0xf6d595);

  // The Hyundai Seoul and Parc.1 share a block along Yeoui-daero.
  buildingName="더현대 서울";
  const mall=mapPoint(339,298);
  const store=local(mall.x,mall.z,footprintAngle(-37));
  store(0,14,0,63,28,70,0xf6eee2);
  store(0,23,0,64,6,71,0x83b9c9);
  store(0,30,0,66,5,73,0xffffff);
  store(-32,6,0,2,11,26,0x28506a);
  for(const x of [-29,29]) {
    store(x,34,0,3,9,73,0xe9533e);
    for(const z of [-32,32]) store(x,17,z,4,34,4,0xd74236);
  }
  for(let i=-1;i<=1;i++) store(0,34,i*16,36,3,10,0xa6dceb);
  function office(u,v,h,w,red=false,bearing=52) {
    const p=mapPoint(u,v),put=local(p.x,p.z,footprintAngle(bearing));
    put(0,h/2,0,w,h,w,0x518ca8);
    for(let i=6;i<h;i+=9)put(0,i,0,w+1,2,w+1,0xb4d6dc);
    if(red) for(const x of [-1,1]) for(const z of [-1,1])
      put(x*w/2,h/2,z*w/2,3,h+5,3,0xe33b2e);
    put(0,h,0,w+3,4,w+3,red?0xed4839:0xe8f2ed);
  }
  buildingName="파크원";
  office(308,259,129,24,true);
  office(330,245,107,23,true);
  buildingName="IFC 서울";
  office(268,321,94,27,false,51);
  office(290,345,82,26);
  office(252,355,74,23);
  buildingName="63빌딩";
  const gold=mapPoint(602,472);
  tower(gold.x,gold.z,145,33,true);
  // Rounded sanctuary and entrance tower beside the south end of Seogang Bridge.
  buildingName="여의도순복음교회";
  const gospel=mapPoint(215,144);
  const sanctuary=local(gospel.x,gospel.z,districtAxis);
  const drum=new T.CylinderGeometry(1,1,1,16);
  solid(drum,gospel.x,14,gospel.z,26,28,19,0xb86047,districtAxis);
  for(const y of [7,15,23]) solid(drum,gospel.x,y,gospel.z,26.4,3.5,19.5,0x325268,districtAxis);
  solid(drum,gospel.x,29,gospel.z,27,3,20,0xffefdb,districtAxis);
  solid(new T.CylinderGeometry(.64,1,1,16),gospel.x,34,gospel.z,27,8,20,0x388683,districtAxis);
  sanctuary(0,12,17,24,24,8,0xfff2dd);
  sanctuary(0,7,21,14,14,2,0x344b63);
  sanctuary(-17,23,14,9,46,9,0xfbf2de);
  function cross(put,x,y,z,color) {
    put(x,y,z,2,14,2,color);
    put(x,y+2,z,10,2,2,color);
  }
  cross(sanctuary,-17,53,14,0xbf362c);

  buildingName="천주교 여의도성당";
  const parish=mapPoint(580,423);
  const chapelAngle=footprintAngle(-128);
  const chapel=local(parish.x,parish.z,chapelAngle);
  chapel(0,12,0,32,24,25,0xbb7253);
  const gable=new T.Shape();
  gable.moveTo(-18,0);
  gable.lineTo(0,13);
  gable.lineTo(18,0);
  gable.closePath();
  const roof=new T.ExtrudeGeometry(gable,{depth:28,bevelEnabled:false});
  roof.translate(0,0,-14);
  solid(roof,parish.x,24,parish.z,1,1,1,0x446780,chapelAngle);
  for(const x of [-12,-6,0,6,12]) {
    chapel(x,14,12.6,3,14,1,0x96d9ed);
    chapel(x,14,-12.6,3,14,1,0x96d9ed);
  }
  chapel(0,5,13,7,10,2,0x513a36);
  chapel(13,21,8,8,42,9,0xf3d7b9);
  chapel(13,36,13,4,7,1,0x3a5166);
  cross(chapel,13,49,8,0x73362b);
  buildingName=null;
  const sites=[gospel,parish];
  for(const [u,v,h] of [[123,185,44],[153,161,56],[175,199,34],
    [160,267,36],[101,237,53],[170,339,41],[194,367,65],[301,397,49],
    [390,300,33],[420,349,57],[446,328,47],[500,406,49],[531,438,37],
    [497,490,58],[445,499,49],[388,477,38]]) {
    const p=mapPoint(u,v);
    const clear=!inPark(p) && streets.every(({segment,width})=>
      segment.closestPointToPoint(p,true,new T.Vector3()).distanceTo(p)>width/2+18);
    if(clear) { sites.push(p); tower(p.x,p.z,h,24); }
  }
  // Infill inside the riverside loop, keeping clearance around landmark models.
  const reserves=[[assembly,80],[mall,51],[gold,27],[gospel,30],[parish,24],
    [mapPoint(308,259),21],[mapPoint(330,245),21],[mapPoint(268,321),24],
    [mapPoint(290,345),23],[mapPoint(252,355),21]];
  function insideLoop(p) {
    let inside=false;
    for(let i=1;i<riverside.length;i++) {
      const a=riverside[i-1],b=riverside[i];
      if((a.z>p.z)!==(b.z>p.z) && p.x<a.x+(b.x-a.x)*(p.z-a.z)/(b.z-a.z))
        inside=!inside;
    }
    return inside;
  }
  const closest=new T.Vector3();
  for(const step of [36,25]) {
    for(let u=-60;u<625;u+=step/1.42) for(let v=88;v<548;v+=step/1.42) {
      const p=mapPoint(u,v);
      const small=step===25,radius=small?12:17;
      if(!insideLoop(p) || inPark(p))continue;
      if(reserves.some(([q,r])=>p.distanceTo(q)<radius+r))continue;
      if(sites.some(q=>q.distanceTo(p)<radius+(q.radius??22)+2))continue;
      if(streets.some(({segment,width})=>
        segment.closestPointToPoint(p,true,closest).distanceTo(p)<width/2+radius+2))continue;
      const seed=Math.abs(Math.round(u*31+v*13));
      const nearRamp=tunnelLine.closestPointToPoint(p,true,closest).distanceTo(p)<65;
      const height=nearRamp?12+seed%10:small?12+seed%18:23+seed%38;
      tower(p.x,p.z,height,small?14:21,false,small?16:24);
      p.radius=radius;
      sites.push(p);
    }
  }
  const dock=mapPoint(471,217);
  const dockAngle=.22;
  dock.z-=60;
  const pier=local(dock.x,dock.z,dockAngle);
  pier(0,-3,35,12,5,73,0xb38d65);
  pier(0,-3,0,74,9,25,0xfaf7df);
  pier(0,5,0,66,9,20,0x4984ab);
  pier(0,11,0,68,3,23,0xfff8ee);
  label(dock.x+79,22,dock.z-75,"여의도 선착장","place minor");
  label(bam.x,20,bam.z,"밤섬");
  label(parkCenter.x,16,parkCenter.z,"여의도공원");
  caption(438,274,8,"여의나루역","place minor");
  caption(138,370,6,"여의대로","place minor");
  caption(119,87,6,"여의서로","place minor");
  caption(531,354,6,"여의동로","place minor");
  label(190,6,-370,"한강","river");
  for(const [shape,items] of batches) {
    const mesh=new T.InstancedMesh(shape,new T.MeshLambertMaterial({flatShading:true}),items.length);
    items.forEach(([transform,color],i)=>{
      mesh.setMatrixAt(i,transform);
      mesh.setColorAt(i,color);
    });
    mesh.userData.buildings=items.map(item=>item[2]);
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
  }
  // Build lanes from the same shoreline and deck coordinates used by the road meshes.
  const vehicles=[];
  const lanes=[];
  function traffic(points,offset,name,boundary=0) {
    const path=new T.CurvePath();
    for(let i=1;i<points.length;i++)
      path.add(new T.LineCurve3(points[i-1],points[i]));
    const length=path.getLength();
    for(const direction of [-1,1])
      lanes.push({path,length,direction,offset,name,boundary,cars:[]});
  }
  // Parameterizing by travel time compresses the continuous loop in slower sections.
  function populate(readings={}) {

    vehicles.length=0;
    for(const lane of lanes) {
      const {length,direction,name,boundary,path,offset}=lane;
      const bridge=name.endsWith("대교");
      const index=bridge ? (direction===1?1:0) : (direction===1?0:1);
      const normal=bridge?41:30;
      function speed(road) {
        const kmh=readings[road]?.[index];
        if(!Number.isFinite(kmh) || kmh<=0)return normal;
        return normal*T.MathUtils.clamp(kmh/(bridge?50:35),.2,1.22);
      }
      const first=speed(name),second=boundary?speed("여의서로"):first;
      const split=boundary/first;
      const duration=split+(length-boundary)/second;
      // Display density is an estimate, not a live vehicle count.
      const baseline=length/(bridge?125:129);
      const count=Math.max(1,Math.min(Math.floor(length/37),
        Math.round(baseline*Math.pow(normal*duration/length,.65))));
      const old=lane.cars;
      lane.cars=[];
      for(let i=0;i<count;i++) {
        const fraction=(i+.35+.12*Math.sin(i*17+direction))/count;
        const phase=old.length===count ? old[i].time/old[i].duration : fraction;
        const car={length,direction,path,offset,boundary,first,second,split,duration,time:duration*phase};
        lane.cars.push(car);
        vehicles.push(car);
      }
    }
  }
  // Follow Yeouidong-ro from Mapo Bridge, then Yeouiseo-ro from Seoul Bridge.
  const mapo=riverside.findIndex(p=>p.equals(mapPoint(366,193)));
  const loop=[...riverside.slice(mapo,-1),...riverside.slice(0,mapo+1)].map(p=>p.clone().setY(2));
  const seoulBridge=loop.findIndex(p=>p.equals(mapPoint(65,429,2)));
  const eastLength=loop.slice(1,seoulBridge+1).reduce((sum,p,i)=>sum+p.distanceTo(loop[i]),0);
  traffic(loop,5.4,"여의동로",eastLength);
  for(const {x,z,a,length,approach,name} of bridges) {
    const point=(d,h)=>new T.Vector3(x+d*Math.sin(a),h,z-d*Math.cos(a));
    traffic([...approach.map(p=>p.clone().setY(2.1)).reverse(),
      point(129,19.8),point(length,19.8)],6,name);
  }
  traffic([...westApproach.map(p=>p.clone().setY(1.7)),
    tunnelPoint(-portal,-9.6),tunnelPoint(portal,-9.6),
    ...eastApproach.map(p=>p.clone().setY(1.7))],5,"의사당대로");
  // One instanced batch for the fleet. Local +X is the front of each car.
  const palette=[0xff674b,0xffc13d,0xfaffff,0x36c9bd,0x356ad8,0xfff8e9,0xed8052];
  const parts=[
    [0,.36,0,17,.42,8,0x405665],
    [-5,1.6,0,3.4,3.2,8.5,0x203348],[5,1.6,0,3.4,3.2,8.5,0x203348],
    [0,3,0,17,3.3,7.8],[-.8,5.4,0,10,2.8,7,0x21405a],
    [-1,7,0,8,.85,6.7],[0,5.4,0,.9,2.8,7.2],
    [8.5,3,0,.5,1.3,5,0xfff6b0],[-8.5,3,0,.5,1.2,6,0xdf363b]
  ];
  const capacity=lanes.reduce((sum,lane)=>sum+Math.floor(lane.length/37),0);
  const fleet=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),capacity*parts.length);
  const transforms=parts.map(([x,y,z,w,h,d])=>new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
  for(let i=0;i<capacity;i++) parts.forEach((part,j)=>{
    fleet.setColorAt(i*parts.length+j,new T.Color(part[6]??palette[i%palette.length]));
  });
  fleet.instanceMatrix.setUsage(T.DynamicDrawUsage);
  fleet.frustumCulled=false;
  fleet.receiveShadow=true;
  scene.add(fleet);
  const pose=new T.Matrix4(),world=new T.Matrix4(),up=new T.Vector3(0,1,0);
  const side=new T.Vector3(),normal=new T.Vector3();
  function updateTraffic(dt) {
    vehicles.forEach((v,index)=>{
      const {length,direction,path}=v;
      v.time=(v.time+dt*direction+v.duration)%v.duration;
      const distance=v.time<v.split?v.time*v.first:v.boundary+(v.time-v.split)*v.second;
      const t=distance/length;
      const position=path.getPoint(t);
      const forward=path.getPoint(Math.min(1,t+6/length))
        .sub(path.getPoint(Math.max(0,t-6/length))).normalize().multiplyScalar(direction);
      side.crossVectors(forward,up).normalize();
      normal.crossVectors(side,forward);
      position.addScaledVector(side,v.offset);
      pose.makeBasis(forward,normal,side).setPosition(position);
      const start=index*parts.length;
      for(let j=0;j<parts.length;j++)
        fleet.setMatrixAt(start+j,world.multiplyMatrices(pose,transforms[j]));
    });
    fleet.instanceMatrix.needsUpdate=true;
  }
  function refreshTraffic(readings) {
    populate(readings);
    fleet.count=vehicles.length*parts.length;
    updateTraffic(0);
  }
  refreshTraffic();
  const setPolling=watchMapFeed("/road-traffic",180000,refreshTraffic);
  // Catamaran: local +X points toward the open bow, Y=0 is the waterline.
  const ferry=new T.Group();
  ferry.name="한강버스";
  scene.add(ferry);
  const white=0xfafcff,blue=0x234baa,glass=0x163454;
  const pieces=[];
  function part(x,y,z,w,h,d,color,tilt=0) {
    matrix.position.set(x,y,z);
    matrix.scale.set(w,h,d);
    matrix.rotation.set(0,0,tilt);
    matrix.updateMatrix();
    pieces.push([matrix.matrix.clone(),new T.Color(color),buildingName]);
  }
  for(const side of [-1,1]) {
    part(-1,1,side*9,77,6,6,white);
    part(-1,.5,side*12,77,1,1,glass);
    part(-30,3,side*9,18,5,6.3,blue);
    part(-4,9,side*10,53,6,1.3,glass);
    for(let x=-27;x<=20;x+=6) part(x,9,side*10.7,.6,6,.5,0x416482);
    for(let x=24;x<=38;x+=4) part(x,7,side*11.5,.5,3,.5,white);
    part(31,8.5,side*11.5,15,.5,.5,white);
    part(-34,7,side*11,9,3,1,blue);
    part(15,15,side*6,12,3,.6,glass);
  }
  part(0,4.6,0,78,2,24,white);
  part(34,5.7,0,8,.4,18,0xb4c4d0);
  part(-35,5.7,0,10,.6,23,blue);
  part(-4,9,0,52,7,20,white);
  part(22,9,0,1,6,18,glass);
  part(38,7,0,.6,2,22,white);
  part(1,12.6,0,64,1.6,23,white);
  part(-21,13.6,0,18,.6,21,blue);
  part(14,15,0,17,4,12,white);
  part(22.5,15,0,1,3.2,11,glass,-.22);
  part(14,17.5,0,19,1.2,14,white);
  part(9,19,0,1,4,1,white);
  part(9,21,0,3,.6,1,white);
  part(1,15,0,4,4,7,0xe45138,-.35);
  const boatMesh=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),pieces.length);
  pieces.forEach(([m,c],i)=>{boatMesh.setMatrixAt(i,m);boatMesh.setColorAt(i,c);});
  boatMesh.receiveShadow=true;
  ferry.add(boatMesh);

  // Twin wakes fade out as the bus slows alongside the pontoon.
  const foam=new T.MeshBasicMaterial({color:0xe3ffff,transparent:true,depthWrite:false});
  const wakes=[];
  for(const side of [-1,1]) {
    for(let i=0;i<3;i++) {
      const wave=new T.Mesh(cube,foam);
      wave.rotation.y=side*(.18+i*.065);
      wave.scale.set(64-i*10,.24,2.3-i*.5);
      ferry.add(wave);
      wakes.push({wave,side,i});
    }
  }
  const berth=new T.Vector3(dock.x+27*Math.sin(dockAngle),0,dock.z-27*Math.cos(dockAngle));
  const along=new T.Vector3(Math.cos(dockAngle),0,Math.sin(dockAngle));
  const water=(x,z)=>new T.Vector3(x,0,z);
  // Pass through the open spans of Seogang, Mapo and Wonhyo bridges.
  const west=new T.CatmullRomCurve3([water(-1080,-254),water(-445,-253),
    water(-333,-252),water(-158,-261),water(38,-249),
    berth.clone().addScaledVector(along,-51),berth]);
  const east=new T.CatmullRomCurve3([berth,berth.clone().addScaledVector(along,51),
    water(291,-204),water(418,-207),water(554,-215),water(1080,-217)]);
  const cruise=35, slowTime=3, dwell=4;
  const westTime=west.getLength()/cruise+slowTime/2;
  const eastTime=east.getLength()/cruise+slowTime/2;
  const trip=westTime+dwell+eastTime;
  let sailingTime=westTime-10;
  function sail(dt) {
    sailingTime=(sailingTime+dt)%(2*trip);
    const inbound=sailingTime>trip;
    const t=inbound?2*trip-sailingTime:sailingTime;
    const before=t<westTime;
    const seconds=before?westTime-t:Math.max(0,t-westTime-dwell);
    const speed=Math.min(1,seconds/slowTime);
    const distance=cruise*(seconds<slowTime?seconds*speed/2:seconds-slowTime/2);
    const path=before?west:east;
    const progress=T.MathUtils.clamp(distance/path.getLength(),0,1);
    const u=before?1-progress:progress;
    const heading=path.getTangentAt(u);
    path.getPointAt(u,ferry.position);
    ferry.position.y=-12;
    ferry.rotation.y=-Math.atan2(heading.z,heading.x)+(inbound?Math.PI:0);
    foam.opacity=.72*speed;
    for(const {wave,side,i} of wakes) {
      const pulse=Math.sin(sailingTime*4+i);
      wave.position.set(-59+i*7+pulse*2,.65,side*(15+i*3+pulse));
    }
  }
  sail(0);
  const frame=document.createElement("div");
  frame.className="park-scene";
  const canvas=renderer.domElement;
  canvas.setAttribute("aria-label","여의도 한강공원 3D 지도");
  frame.append(canvas);
  const priority={lot:0,closed:1,bridge:3,place:4,river:5};
  labels.sort((a,b)=>(priority[a.kind]??6)-(priority[b.kind]??6));
  for(const item of labels) {
    const el=document.createElement(item.target===undefined?"span":"a");
    if(item.target!==undefined) {
      el.href="parking.html?target="+item.target;
      el.setAttribute("aria-label",item.name+" 예측 상세");
    }
    el.className="scene-label "+item.kind;
    el.textContent=(item.kind==="lot"?"P  ":"")+item.name+(item.kind==="lot"?" →":"");
    item.el=el;
    frame.append(el);
  }
  // Instance IDs identify the visible surface, including unnamed occluders.
  const picks=scene.children.filter(obj=>obj.userData.buildings).concat(parkingMeshes);
  const ray=new T.Raycaster();
  const pointer=new T.Vector2();
  const tooltip=document.createElement("span");
  tooltip.className="scene-label landmark";
  tooltip.hidden=true;
  frame.append(tooltip);
  let activeLot=null,lastX=0,lastY=0;
  function hideName() {
    activeLot=null;
    tooltip.hidden=true;
    canvas.style.cursor="";
  }
  function showTooltip(text,x,y) {
    tooltip.textContent=text;
    tooltip.hidden=false;
    const padding=tooltip.offsetWidth/2+4;
    tooltip.style.left=T.MathUtils.clamp(x,padding,frame.clientWidth-padding)+"px";
    tooltip.style.top=(y<40?y+30:y-30)+"px";
  }
  function showParking(lot,x,y) {
    activeLot=lot;
    lastX=x;
    lastY=y;
    showTooltip(lot.name+" · "+lot.availability,x,y);
  }
  for(const lot of labels.filter(item=>item.corners)) {
    const el=lot.el;
    el.style.pointerEvents="auto";
    function showSign() {
      const bounds=el.getBoundingClientRect(),rect=frame.getBoundingClientRect();
      showParking(lot,bounds.left-rect.left+bounds.width/2,bounds.top-rect.top);
    }
    el.onpointerenter=el.onfocus=showSign;
    el.onpointerleave=el.onblur=hideName;
  }
  function inspectModel(e) {
    const bounds=canvas.getBoundingClientRect();
    const x=e.clientX-bounds.left,y=e.clientY-bounds.top;
    pointer.set(2*x/bounds.width-1,1-2*y/bounds.height);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(picks,false)[0];
    const data=hit?.object.userData;
    const name=data?.buildings?.[hit.instanceId];
    if(!data?.parking && !name)return hideName();
    canvas.style.cursor="help";
    if(data.parking)return showParking(data.parking,x,y);
    activeLot=null;
    showTooltip(name,x,y);
  }
  canvas.onpointerleave=e=>{if(e.pointerType!=="touch")hideName();};
  canvas.onpointerup=e=>{
    if(drag?.id===e.pointerId && !drag.moved) inspectModel(e);
  };
  const controls=document.createElement("div");
  controls.className="scene-tools";
  frame.append(controls);
  let yaw=-.12,pitch=.73,zoom=1,drag;
  const center=new T.Vector3();
  function draw() {
    hideName();
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
      .multiplyScalar(1500).add(center);
    camera.lookAt(center);
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    // Layout runs on camera changes only. Keep parking links ahead of nearby names.
    const boxes=[];
    const width=frame.clientWidth,height=frame.clientHeight;
    for(const {el,point,kind,corners} of labels) {
      const p=point.clone().project(camera);
      el.hidden=Math.abs(p.x)>1 || Math.abs(p.y)>1;
      if(el.hidden)continue;
      const w=el.offsetWidth,h=el.offsetHeight;
      if(!w)continue;
      const x=T.MathUtils.clamp((p.x+1)*width/2,w/2+2,width-w/2-2);
      const sign=kind==="lot" || kind==="closed";
      const top=corners?Math.max(...corners.map(c=>c.clone().project(camera).y)):p.y;
      const y=sign?Math.max(h/2+3,(1-top)*height/2-.85*h):(1-p.y)*height/2;
      const offsets=sign?[0,-h-5,h+5]:[0];
      const shift=offsets.find(d=>y+d>h/2 && y+d<height-h/2 &&
        boxes.every(b=>Math.abs(b.x-x)>(b.w+w)/2+4 || Math.abs(b.y-y-d)>(b.h+h)/2+4));
      if(shift===undefined && kind!=="lot"){el.hidden=true;continue;}
      const cy=y+(shift??0);
      boxes.push({x,y:cy,w,h});
      el.style.left=x+"px";
      el.style.top=(cy+(sign ? .85*h : 0))+"px";
    }
  }
  function resize() {
    camera.top=660*frame.clientHeight/frame.clientWidth;
    camera.bottom=-camera.top;
    renderer.setSize(frame.clientWidth,frame.clientHeight,false);
    draw();
  }
  function magnify(factor,event) {
    const previous=zoom;
    zoom=T.MathUtils.clamp(zoom*factor,.8,16);
    if(!event)return;
    const rect=canvas.getBoundingClientRect();
    const delta=1320/rect.width*(1/previous-1/zoom);
    const dx=(event.clientX-rect.left-rect.width/2)*delta;
    const dz=(event.clientY-rect.top-rect.height/2)*delta/Math.sin(pitch);
    center.x=T.MathUtils.clamp(center.x+dx*Math.cos(yaw)+dz*Math.sin(yaw),-660,660);
    center.z=T.MathUtils.clamp(center.z+dz*Math.cos(yaw)-dx*Math.sin(yaw),-420,420);
  }
  function control(title,caption,action) {
    const button=document.createElement("button");
    button.type="button";
    button.title=title;
    button.setAttribute("aria-label",title);
    button.textContent=caption;
    button.onclick=()=>{action();draw();};
    controls.append(button);
  }
  control("왼쪽 회전","↶",()=>yaw-=.25);
  control("오른쪽 회전","↷",()=>yaw+=.25);
  control("확대","＋",()=>magnify(1.2));
  control("축소","−",()=>magnify(1/1.2));
  control("처음 시점","초기화",()=>{yaw=0;pitch=.88;zoom=1;center.set(0,0,0);});
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    hideName();
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey||zoom>1.1};
  };
  canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId) drag=null;};
  canvas.onpointermove=e=>{
    if(!drag && e.pointerType!=="touch") return inspectModel(e);
    if(drag?.id!==e.pointerId)return;
    if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
    drag.moved=true;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.x=e.clientX;
    drag.y=e.clientY;
    if(drag.pan) {
      const k=1320/frame.clientWidth/zoom;
      center.x=T.MathUtils.clamp(center.x-k*(dx*Math.cos(yaw)+dy*Math.sin(yaw)/Math.sin(pitch)),-660,660);
      center.z=T.MathUtils.clamp(center.z-k*(dy*Math.cos(yaw)/Math.sin(pitch)-dx*Math.sin(yaw)),-420,420);
    } else {
      yaw-=dx*.006;
      pitch=T.MathUtils.clamp(pitch+dy*.005,.4,1.4);
    }
    draw();
  };
  frame.addEventListener("wheel",e=>{
    e.preventDefault();
    magnify(Math.exp(-e.deltaY*.001),e);
    draw();
  },{passive:false});
  let running=true, visible=false, animation=0, lastTime=0;
  function tick(now) {
    if(now-lastTime>=1000/32) {
      const elapsed=Math.min((now-lastTime)/1000,.1);
      updateTraffic(elapsed);
      sail(elapsed);
      renderer.render(scene,camera);
      lastTime=now;
    }
    animation=requestAnimationFrame(tick);
  }
  function syncTraffic() {
    cancelAnimationFrame(animation);
    pollParking(running && visible && !document.hidden);
    setPolling(running && visible && !document.hidden);
    if(running && visible && !document.hidden) {
      lastTime=performance.now();
      animation=requestAnimationFrame(tick);
    }
  }
  const visibility=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    syncTraffic();
  });
  document.addEventListener("visibilitychange",syncTraffic);
  control("차량과 한강버스 일시정지","Ⅱ",()=>{
    running=!running;
    const name=running?"차량과 한강버스 일시정지":"차량과 한강버스 재생";
    pause.textContent=running?"Ⅱ":"▶";
    pause.title=name;
    pause.setAttribute("aria-label",name);
    syncTraffic();
  });
  const pause=controls.lastElementChild;
  controls.prepend(pause);
  const observer=new ResizeObserver(resize);
  canvas.addEventListener("webglcontextlost",()=>{
    running=false;
    syncTraffic();
    visibility.disconnect();
    document.removeEventListener("visibilitychange",syncTraffic);
    observer.disconnect();
    frame.replaceWith(fallback);
  });
  const hint=document.createElement("div");
  hint.className="scene-hint";
  hint.textContent="드래그로 회전 · 확대 후 드래그로 이동";
  frame.append(hint);
  fallback.replaceWith(frame);
  visibility.observe(frame);
  observer.observe(frame);
  resize();
  window.StationTheme?.bindScene(scene,renderer,camera,{0x154f68:0x48b9d5,0x516b78:0xd9e3df,0x478a73:0x9bd579,0x62aac6:0xa5e4f0,0x215c74:0x58b6ce,0x407c66:0x8dcc79});
})();
