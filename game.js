(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const canvas = $('#gameCanvas');
  const ctx = canvas.getContext('2d');
  const W = 960, H = 540;
  const fishImage = new Image(); fishImage.src = '/puzzle-iwashin/iwashin-happy.webp';
  const sadImage = new Image(); sadImage.src = '/puzzle-iwashin/iwashin-cry.png';
  const areaSceneFiles=['area-01-sunlit-shallows.webp','area-02-kelp-corridor.webp','area-03-rocky-reef.webp','area-04-sloping-shelf.webp','area-05-toyama-bay-midwater.webp','area-06-submarine-canyon.webp','area-07-cold-deep-layer.webp','area-08-deep-basin.webp'];
  const gameArt={scene:new Image(),defenders:new Image(),litter:new Image(),areas:areaSceneFiles.map(()=>new Image())};
  for(const [key,file] of [['scene','underwater-scene.webp'],['defenders','defenders-atlas.webp'],['litter','litter-atlas.webp']]){
    gameArt[key].decoding='async';
    gameArt[key].onload=()=>draw();
    gameArt[key].src=new URL(file,document.baseURI).href;
  }
  gameArt.areas.forEach((image)=>{image.decoding='async';image.onload=()=>draw()});
  gameArt.areas.forEach((image,i)=>{image.src=new URL(areaSceneFiles[i],document.baseURI).href});
  const defenderCells={sardine:[0,0],mackerel:[1,0],tuna:[2,0],yellowtail:[0,1],jelly:[1,1],squid:[2,1],octopus:[0,2]};
  const litterCells={can:[0,0],bottle:[1,0],bag:[2,0],net:[0,1],driftwood:[1,1],glass:[2,1],tire:[0,2],oil:[1,2],boss:[2,2]};
  function gameArtReady(image){return image.complete&&image.naturalWidth>0}
  function drawAtlasCell(image,col,row,x,y,w,h,cols=3,rows=3){
    const sw=image.naturalWidth/cols,sh=image.naturalHeight/rows;
    ctx.drawImage(image,col*sw,row*sh,sw,sh,x-w/2,y-h/2,w,h);
  }
  let started = false, paused = false, selectedKind = 'sardine', wave = 0;
  let hp = 5, pearls = 120, weaponLevel = 0, netLevel = 0, score = 0;
  let enemies = [], towers = [], shots = [], particles = [], bonusCoins = [], spawnLeft = 0, spawnTimer = 0;
  let waveLive = false, waveDone = false, waveStartTimer = 0, specialReady = true, specialTimer = 0;
  let auraEnergy = 100, auraActive = false;
  const auraRadius = 158, auraDrain = 12, auraRecover = 8;
  let lastTime = 0, toastTimer = 0, activeTower = null, hudAccumulator = 0;
  let muted = true, audioCtx = null;
  const player = {x: 88, y: 345, blink: 0};
  const kindData = {
    sardine: {name:'イワシ隊',cost:35,range:144,damage:1,rate:.48,color:'#58cedd',speed:'高速連射',upgrade:40},
    mackerel:{name:'アジ支援隊',cost:55,range:192,damage:2,rate:1.0,color:'#64e3bd',speed:'広範囲',upgrade:55},
    tuna:{name:'マグロ隊長',cost:100,range:190,damage:8,rate:2.35,color:'#fb6c9a',speed:'重い一撃',upgrade:90},
    yellowtail:{name:'ブリ大将',cost:85,range:172,damage:5,rate:1.7,color:'#ffad69',speed:'高火力',upgrade:75}, jelly:{name:'クラゲ先生',cost:65,range:150,damage:0,rate:.2,color:'#b89cff',speed:'近くの敵を35%遅くする',upgrade:60,support:true}, squid:{name:'イカ忍者',cost:75,range:178,damage:0,rate:4.2,color:'#74e6f1',speed:'墨で群れを55%遅くする',upgrade:70,support:true}, octopus:{name:'タコ番長',cost:90,range:164,damage:0,rate:4.8,color:'#ff8c9f',speed:'敵1体を約1秒止める',upgrade:80,support:true}
  };
  const layoutTemplates = [
    {name:'定置網の海',shape:[[125,114],[795,114],[795,430],[125,430]],slots:[[240,143],[410,143],[580,143],[750,143],[240,414],[410,414],[580,414],[750,414]],route:[[-18,240],[104,240],[188,204],[291,218],[384,278],[504,302],[620,280],[716,324],[819,300],[978,250]]},
    {name:'三角瀬の入り江',shape:[[125,270],[235,120],[690,120],[820,270],[690,425],[235,425]],slots:[[260,155],[430,145],[600,155],[735,220],[260,390],[430,405],[600,390],[735,320]],route:[[-18,180],[105,180],[205,220],[310,300],[410,235],[520,180],[645,230],[755,315],[860,340],[978,340]]},
    {name:'潮流の坂道',shape:[[135,120],[815,155],[770,430],[115,385]],slots:[[230,150],[410,160],[610,175],[760,195],[190,365],[390,380],[590,395],[750,375]],route:[[-18,330],[100,330],[205,275],[320,225],[435,270],[545,330],[650,300],[750,235],[865,205],[978,210]]},
    {name:'まるい岩礁',shape:[[175,125],[320,100],[650,110],[790,155],[835,270],[790,385],[650,435],[310,430],[165,380],[115,270]],slots:[[290,145],[460,135],[630,145],[760,195],[250,385],[430,400],[610,395],[760,345]],route:[[-18,270],[110,270],[205,210],[310,190],[405,245],[500,325],[600,340],[700,285],[805,220],[978,220]]},
    {name:'細長い沖の網',shape:[[115,145],[830,105],[850,380],[145,435]],slots:[[230,160],[410,150],[600,140],[785,135],[205,395],[400,405],[600,395],[790,385]],route:[[-18,255],[100,255],[210,300],[320,340],[435,300],[550,240],[660,205],[770,245],[870,295],[978,295]]},
    {name:'二つの潮だまり',shape:[[120,125],[315,125],[390,205],[560,205],[635,125],[825,125],[825,420],[635,420],[560,340],[390,340],[315,420],[120,420]],slots:[[220,155],[340,175],[610,175],[730,155],[220,385],[340,365],[610,365],[730,385]],route:[[-18,270],[105,270],[205,215],[300,245],[400,275],[505,275],[610,245],[710,215],[830,270],[978,270]]},
    {name:'かくれ岩の迷路',shape:[[125,115],[830,115],[710,235],[830,430],[125,430],[245,235]],slots:[[190,145],[380,145],[580,145],[760,155],[190,395],[380,395],[580,395],[760,395]],route:[[-18,270],[105,270],[205,205],[300,180],[400,250],[500,330],[600,350],[700,305],[820,270],[978,270]]},
    {name:'北風の大網',shape:[[165,125],[755,105],[845,205],[805,355],[700,430],[255,430],[145,355],[105,205]],slots:[[245,145],[425,135],[620,135],[760,205],[220,390],[420,400],[620,390],[760,335]],route:[[-18,205],[105,205],[200,265],[295,335],[400,300],[500,225],[600,190],[710,240],[825,300],[978,335]]},
    {name:'入り組む岩場',shape:[[125,110],[825,110],[825,220],[700,220],[700,330],[825,330],[825,435],[125,435],[125,330],[250,330],[250,220],[125,220]],slots:[[180,145],[410,145],[650,145],[765,185],[180,395],[410,395],[650,395],[765,365]],route:[[-18,270],[110,270],[205,195],[315,195],[410,270],[520,345],[630,345],[735,270],[850,270],[978,270]]},
    {name:'氷見の大定置網',shape:[[125,270],[275,105],[475,150],[665,105],[830,270],[665,435],[475,390],[275,435]],slots:[[270,145],[435,175],[650,145],[760,230],[270,395],[435,365],[650,395],[760,310]],route:[[-18,270],[105,270],[205,330],[300,280],[395,205],[490,230],[590,330],[690,350],[800,285],[978,270]]}
  ];
  const areaData=[
    {name:'陽光の浅瀬',background:areaSceneFiles[0],terrain:'kelp',risk:0.02,memo:'水面に近い海では光が届き、海藻のあいだに小さな生きものが身をかくす。'},
    {name:'海藻の回廊',background:areaSceneFiles[1],terrain:'kelp',risk:0.12,memo:'海藻のしげみは、魚が休んだり、えさを探したりする場所になる。'},
    {name:'岩礁の棚',background:areaSceneFiles[2],terrain:'reef',risk:0.24,memo:'岩のすきまには、流れをさける場所や、かくれ場所ができる。'},
    {name:'潮流の坂',background:areaSceneFiles[3],terrain:'current',risk:0.34,memo:'海底の坂や潮の向きによって、ごみや魚の進む道は変わっていく。'},
    {name:'富山湾の青い中層',background:areaSceneFiles[4],terrain:'current',risk:0.46,memo:'海の中ほどでは、光や水温が場所によって少しずつ変わる。'},
    {name:'海底峡谷',background:areaSceneFiles[5],terrain:'current',risk:0.58,memo:'深い谷のような海底では、流れが集まり、進む道を見きわめるのが大切。'},
    {name:'氷見沖の冷水層',background:areaSceneFiles[6],terrain:'cold',risk:0.70,memo:'深い海には冷たい水の層があり、浅い場所とはちがう環境が広がる。'},
    {name:'氷見沖の深海底',background:areaSceneFiles[7],terrain:'cold',risk:0.82,memo:'光の少ない深海にも、それぞれの環境に合った生きものがくらしている。'}
  ];
  const localStageNames=['網の入口','二枚潮の曲がり','枝分かれ岩礁','うず潮棚','沈み根の通り道','海底回廊','深みの門','最深部の網'];
  function varyPoint(point,areaIndex,localStage){
    let [x,y]=point;
    const sx=[.97,1.025,.95,1.04][areaIndex%4],sy=[.95,1.045,.985,1.015][Math.floor(areaIndex/2)%4];
    x=480+(x-480)*sx;y=270+(y-270)*sy;
    if(areaIndex&1)x=960-x;
    if(areaIndex&2)y=540-y;
    const phase=areaIndex*.71+localStage*.29,amp=1.5+(areaIndex%4)*1.15;
    x+=Math.sin((y+areaIndex*43+localStage*17)/93+phase)*amp;
    y+=Math.sin((x+areaIndex*37+localStage*23)/117-phase)*amp;
    return [Math.max(-28,Math.min(988,x)),Math.max(-12,Math.min(552,y))];
  }
  const stageMaps=areaData.flatMap((area,areaIndex)=>layoutTemplates.slice(0,8).map((_,localStage)=>{
    const layout=layoutTemplates[(localStage+areaIndex*3)%layoutTemplates.length];
    const routeLength=layout.route.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-layout.route[i][0],p[1]-layout.route[i][1]),0);
    const threatLevel=areaIndex*.85+localStage;
    const unlockedThreats=(threatLevel>=1.5?1:0)+(threatLevel>=3?1:0)+(threatLevel>=5?1:0)+(threatLevel>=7?1:0)+(threatLevel>=9?1:0)+(threatLevel>=11?1:0);
    const routeRisk=Math.min(.2,routeLength/8000),netRisk=layout.shape.length>=11?.2:layout.shape.length>=9?.14:layout.shape.length>=7?.08:0;
    const risk=area.risk+localStage*.085+routeRisk+netRisk+unlockedThreats*.105;
    const measuredRisk=areaIndex*.22+localStage*.13+unlockedThreats*.10+area.risk*.2+routeRisk*.5+netRisk*.4+[0,0,.05,.12,.12,.16,.08,.08][areaIndex];
    const calculatedStars=measuredRisk<.45?1:measuredRisk<.85?2:measuredRisk<1.55?3:measuredRisk<2.7?4:5;
    const stars=Math.max([1,2,3,3,3,4,4,4][areaIndex],calculatedStars);
    return {name:localStageNames[localStage],areaName:area.name,areaIndex,areaNumber:areaIndex+1,localStage,background:area.background,terrain:area.terrain,risk,stars,difficulty:measuredRisk*1.35,threatLevel,
      shape:layout.shape.map(p=>varyPoint(p,areaIndex,localStage)),
      slots:layout.slots.map(p=>varyPoint(p,areaIndex,localStage)),
      route:layout.route.map(p=>varyPoint(p,areaIndex,localStage))};
  }));
  const totalStages = stageMaps.length;
  let stageIndex = 0, stage = stageMaps[0], pendingStage = 0;
  let unlockedStage = totalStages;
  let hardUnlocked=localStorage.getItem('iwashinDefenseHardUnlocked')==='1',hardMode=false,pendingHard=false;
  let slots = stage.slots.map(([x,y])=>({x,y}));
  let route = stage.route.map(([x,y])=>({x,y}));
  let routes=[route];
  let netShape = stage.shape.map(([x,y])=>({x,y}));
  const trashTypes = ['can','bottle','bag','net','driftwood'];
  const loadSavedList=key=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}};
  let leakCount=0,waveAttackBoost=1,waveAttackAt=-1,nextWaveSlowAt=-1,waveChoiceTaken=false;
  let seaLoreUnlocked=loadSavedList('iwashinDefenseSeaLore'),seaVisitStamps=loadSavedList('iwashinDefenseSeaStamps');
  let stageStars=(()=>{try{return JSON.parse(localStorage.getItem('iwashinDefenseStars')||'{}')}catch{return {}}})();
  const memoTopics=[
    ['網の入口','網の目は、魚を受けとめながら水を通す形。海の流れを想像してみよう。'],
    ['二枚潮の曲がり','水の流れがちがう場所では、ごみの進む向きや速さも変わる。'],
    ['枝分かれ岩礁','岩のまわりには流れの強い所と、かげになる所ができる。'],
    ['うず潮棚','渦のような流れは、軽いごみを運ぶ向きを変えることがある。'],
    ['沈み根の通り道','魚は岩や海藻をかくれ場所にする。ごみを見つけたら早く取りのぞこう。'],
    ['海底回廊','海底の高低差は、魚やごみの通り道に影響する。'],
    ['深みの門','深くなるにつれて光が弱くなり、水温などの環境も変わる。'],
    ['最深部の網','海のごみを減らすことは、浅い海から深い海まで生きものを守ることにつながる。']
  ];
  const seaStories=areaData.flatMap((area,areaIndex)=>memoTopics.map(([topic,fact],localStage)=>({areaIndex,localStage,title:`${area.name}：${topic}`,fact:`${area.memo} ${fact}`,visit:`この場所の海底や流れを想像しながら、氷見の展示で網と魚のことを探してみよう。`,url:'https://himigyogyou.com/'})));

  function resize(){
    const box=canvas.getBoundingClientRect();
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.round(box.width*dpr)); canvas.height=Math.max(1,Math.round(box.height*dpr));
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    draw();
  }
  function line(x1,y1,x2,y2,color,width=1){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
  function rounded(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}}
  function bubble(x,y,r,a=1){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=`rgba(190,249,245,${a})`;ctx.fill();ctx.beginPath();ctx.arc(x-r*.25,y-r*.25,Math.max(1,r*.18),0,Math.PI*2);ctx.fillStyle=`rgba(255,255,255,${a*.8})`;ctx.fill()}
  function drawBg(t){
    const areaScene=gameArt.areas[stage?.areaIndex||0];
    if(gameArtReady(areaScene)){
      const depth=stage?.areaIndex||0;ctx.save();ctx.filter=`brightness(${(.9-depth*.035).toFixed(3)}) saturate(${(1.02-depth*.025).toFixed(3)})`;ctx.drawImage(areaScene,0,0,W,H);ctx.restore();
      return;
    }
    if(gameArtReady(gameArt.scene)){
      ctx.save();ctx.filter='brightness(.84) saturate(.92)';ctx.drawImage(gameArt.scene,0,0,W,H);ctx.restore();
      return;
    }
    // Layered Himi-blue water, soft sun shafts, distant reef and animated caustics.
    const sea=ctx.createLinearGradient(0,0,0,H);sea.addColorStop(0,'#72d8dc');sea.addColorStop(.18,'#258da8');sea.addColorStop(.58,'#0c5d79');sea.addColorStop(1,'#07364e');ctx.fillStyle=sea;ctx.fillRect(0,0,W,H);
    const light=ctx.createRadialGradient(485,-35,12,485,10,500);light.addColorStop(0,'rgba(224,255,228,.42)');light.addColorStop(.4,'rgba(140,237,221,.13)');light.addColorStop(1,'rgba(95,208,222,0)');ctx.fillStyle=light;ctx.fillRect(0,0,W,H);
    ctx.save();ctx.globalAlpha=.13;for(let i=0;i<7;i++){const x=95+i*135;ctx.beginPath();ctx.moveTo(x-20,0);ctx.lineTo(x+42,0);ctx.lineTo(x+125+Math.sin(t/900+i)*24,H);ctx.lineTo(x+15+Math.sin(t/1100+i)*18,H);ctx.closePath();ctx.fillStyle=i%2?'#d7fff0':'#a5f8ec';ctx.fill()}ctx.restore();
    // Distant blue rock silhouettes
    ctx.fillStyle='#0c5369';ctx.beginPath();ctx.moveTo(0,395);ctx.quadraticCurveTo(95,340,190,392);ctx.quadraticCurveTo(278,351,350,404);ctx.lineTo(350,540);ctx.lineTo(0,540);ctx.fill();
    ctx.fillStyle='#104f62';ctx.beginPath();ctx.moveTo(960,399);ctx.quadraticCurveTo(870,337,786,393);ctx.quadraticCurveTo(700,352,625,409);ctx.lineTo(625,540);ctx.lineTo(960,540);ctx.fill();
    // Sand seabed and pale scalloped edge
    const sand=ctx.createLinearGradient(0,472,0,540);sand.addColorStop(0,'#387c70');sand.addColorStop(.45,'#28685f');sand.addColorStop(1,'#194e50');ctx.fillStyle=sand;ctx.beginPath();ctx.moveTo(0,493);for(let x=0;x<=W;x+=80)ctx.quadraticCurveTo(x+35,482+Math.sin(x/125+t/1800)*8,x+80,495+Math.sin(x/110+t/1700)*7);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.fill();
    // Sea grass in varied silhouettes
    for(let k=0;k<15;k++){const x=k*70-20+(k%3)*8,base=506-(k%4)*8;ctx.save();ctx.lineCap='round';for(let j=0;j<3;j++){const sway=Math.sin(t/450+k*1.7+j)*7,top=base-28-(j%2)*12;ctx.beginPath();ctx.moveTo(x+j*9,base);ctx.quadraticCurveTo(x-11+j*10+sway,top+8,x-6+j*12+sway,top);ctx.strokeStyle=['#55b886','#35a78a','#87ca83'][ (k+j)%3 ];ctx.lineWidth=5;ctx.stroke();ctx.beginPath();ctx.moveTo(x+j*9,base);ctx.quadraticCurveTo(x-11+j*10+sway,top+8,x-6+j*12+sway,top);ctx.strokeStyle='rgba(205,255,204,.25)';ctx.lineWidth=1.2;ctx.stroke()}ctx.restore()}
    // Rounded coral rocks with soft highlights
    for(let i=0;i<12;i++){const x=i*88+20,y=510-(i%3)*7;const rock=ctx.createLinearGradient(x-20,y-14,x+18,y+10);rock.addColorStop(0,i%2?'#78b58e':'#64a99a');rock.addColorStop(1,'#276866');ctx.beginPath();ctx.ellipse(x,y,31+(i%3)*5,14+(i%2)*3,-.12,0,Math.PI*2);ctx.fillStyle=rock;ctx.fill();ctx.beginPath();ctx.ellipse(x-8,y-7,13,4,-.25,Math.PI,Math.PI*2);ctx.fillStyle='rgba(210,255,208,.22)';ctx.fill()}
    // Small drifting bubbles and fine water glints
    for(let i=0;i<23;i++){const x=(i*127+((t*.008)%W))%W,y=(i*83+Math.sin(t/1050+i)*12)%H,r=2+(i%3)*1.15;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='rgba(190,250,244,.24)';ctx.fill();ctx.beginPath();ctx.arc(x-r*.28,y-r*.28,Math.max(1,r*.22),0,Math.PI*2);ctx.fillStyle='rgba(255,255,255,.7)';ctx.fill()}
    // Subtle moving caustic lines
    ctx.save();ctx.globalAlpha=.12;for(let i=0;i<8;i++){const y=78+i*47+Math.sin(t/900+i)*5;ctx.beginPath();ctx.moveTo(0,y);for(let x=0;x<=W;x+=60)ctx.quadraticCurveTo(x+30,y+Math.sin(t/700+i+x/90)*5,x+60,y+Math.sin(t/700+i+(x+60)/90)*5);ctx.strokeStyle='#ddfff2';ctx.lineWidth=1.2;ctx.stroke()}ctx.restore();
  }
  function drawNet(){
    const xs=netShape.map(p=>p.x),ys=netShape.map(p=>p.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    const polygon=()=>{ctx.beginPath();ctx.moveTo(netShape[0].x,netShape[0].y);for(let i=1;i<netShape.length;i++)ctx.lineTo(netShape[i].x,netShape[i].y);ctx.closePath()};
    ctx.save();ctx.shadowColor='#b4f2df99';ctx.shadowBlur=12;polygon();ctx.fillStyle='rgba(9,43,59,.23)';ctx.fill();ctx.strokeStyle='#d3d8a7';ctx.lineWidth=7;ctx.stroke();ctx.restore();
    ctx.save();polygon();ctx.clip();ctx.lineWidth=1.2;
    for(let x=Math.floor(minX/38)*38;x<=maxX;x+=38)line(x,minY-8,x,maxY+8,'rgba(224,240,193,.48)',1.2);
    for(let y=Math.floor(minY/30)*30;y<=maxY;y+=30)line(minX-8,y,maxX+8,y,'rgba(224,240,193,.48)',1.2);
    for(let i=0;i<15;i++){const x=minX+15+i*((maxX-minX-30)/14);line(x,minY+5,x+16,maxY-5,'rgba(180,224,194,.17)',1)}
    ctx.restore();
    for(const {x,y} of netShape){ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fillStyle='#ffcb76';ctx.fill();ctx.strokeStyle='#fff4d9';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.arc(x-2.5,y-2.5,2.5,0,Math.PI*2);ctx.fillStyle='#fff9db';ctx.fill()}
    ctx.lineCap='round';ctx.lineJoin='round';
    routes.forEach((path,index)=>{ctx.beginPath();ctx.moveTo(path[0].x,path[0].y);for(let i=1;i<path.length;i++)ctx.lineTo(path[i].x,path[i].y);ctx.strokeStyle=index===0?'rgba(255,205,116,.22)':'rgba(111,226,224,.18)';ctx.lineWidth=42;ctx.stroke();ctx.strokeStyle=index===0?'rgba(255,222,151,.58)':'rgba(125,234,224,.7)';ctx.lineWidth=index===0?3:2.5;ctx.setLineDash(index===0?[7,12]:[3,9]);ctx.stroke();ctx.setLineDash([])});
    const entry={x:Math.max(7,route[0].x+22),y:route[0].y},exit=route[route.length-1];
    const ey=Math.max(24,Math.min(H-24,entry.y)),xy=Math.max(24,Math.min(H-24,exit.y));
    rounded(entry.x,ey-17,72,34,17,'#11617a','#9ee1d7');ctx.fillStyle='#efffdf';ctx.font='800 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('ごみ！',entry.x+36,ey);
    const exitX=Math.min(W-97,Math.max(7,exit.x-119));rounded(exitX,xy-18,91,36,18,'#174b59','#ef9a79');ctx.fillStyle='#fff1db';ctx.fillText('あみ出口',exitX+45.5,xy);ctx.textBaseline='alphabetic';
  }
  function drawSlot(slot,i){
    const occupied=towers.find(t=>t.slot===i);
    if(occupied){drawTower(occupied);return}
    ctx.save();ctx.beginPath();ctx.arc(slot.x,slot.y,23,0,Math.PI*2);ctx.fillStyle=selectedKind?'rgba(120,239,226,.17)':'rgba(255,255,255,.09)';ctx.fill();ctx.setLineDash([4,4]);ctx.strokeStyle='rgba(203,255,240,.8)';ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#d3fff0';ctx.font='900 19px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('+',slot.x,slot.y-1);ctx.restore()
  }
  function drawFish(x,y,color,scale=1,level=1,kind='sardine'){
    const cell=defenderCells[kind];
    if(cell&&gameArtReady(gameArt.defenders)){
      ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
      ctx.shadowColor='#061e32aa';ctx.shadowBlur=5;
      drawAtlasCell(gameArt.defenders,cell[0],cell[1],0,0,78,56);
      ctx.shadowBlur=0;
      if(level>1){ctx.beginPath();ctx.arc(0,-27,9,Math.PI,Math.PI*2);ctx.strokeStyle='#ffdf87';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#fff0b2';ctx.font='900 9px sans-serif';ctx.textAlign='center';ctx.fillText('+'+(level-1),0,-28)}
      ctx.restore();return;
    }
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    const tuna=kind==='tuna',yellow=kind==='yellowtail',mackerel=kind==='mackerel';
    const top=tuna?'#4d87a8':yellow?'#3faeaa':mackerel?'#36a8c2':color;
    const tail=yellow?'#eea26a':tuna?'#3d718e':color;
    // Tail and fins use a dark keyline so every ally reads clearly at phone size.
    ctx.lineJoin='round';ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-18,0);ctx.lineTo(-39,-19);ctx.quadraticCurveTo(-35,0,-39,19);ctx.closePath();ctx.fillStyle=tail;ctx.fill();ctx.strokeStyle='#16475c';ctx.lineWidth=3;ctx.stroke();
    ctx.beginPath();ctx.moveTo(-8,-13);ctx.quadraticCurveTo(2,-31,17,-14);ctx.quadraticCurveTo(6,-18,-8,-13);ctx.fillStyle=yellow?'#d98b55':top;ctx.fill();ctx.strokeStyle='#16475c';ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.moveTo(-7,12);ctx.quadraticCurveTo(4,27,16,12);ctx.fillStyle=yellow?'#e6a269':'#42aeb8';ctx.fill();ctx.strokeStyle='#16475c';ctx.lineWidth=2;ctx.stroke();
    const rx=tuna?34:yellow?31:29, ry=tuna?21:yellow?20:18;
    ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);
    const body=ctx.createLinearGradient(0,-ry,0,ry);body.addColorStop(0,top);body.addColorStop(.43,yellow?'#c7eee0':'#d6f1e8');body.addColorStop(.62,'#f4f5df');body.addColorStop(1,'#baded8');ctx.fillStyle=body;ctx.fill();ctx.strokeStyle='#16475c';ctx.lineWidth=3;ctx.stroke();
    // Back shine and belly seam
    ctx.beginPath();ctx.ellipse(-2,-9,rx*.68,5,-.04,Math.PI,Math.PI*2);ctx.fillStyle='rgba(255,255,255,.30)';ctx.fill();
    ctx.beginPath();ctx.moveTo(-17,8);ctx.quadraticCurveTo(0,17,20,6);ctx.strokeStyle='rgba(44,117,128,.38)';ctx.lineWidth=1.5;ctx.stroke();
    // Gill plate, species markings and pectoral fin
    ctx.beginPath();ctx.arc(10,0,10,-.95,1.15);ctx.strokeStyle=yellow?'#398c84':'#4d98a3';ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.moveTo(-2,2);ctx.quadraticCurveTo(5,2,12,8);ctx.quadraticCurveTo(5,10,-2,2);ctx.fillStyle=yellow?'#8fcfc2':'#6fc8ce';ctx.fill();ctx.strokeStyle='#4a8991';ctx.lineWidth=1;ctx.stroke();
    if(mackerel){for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(-17+i*7,-15);ctx.quadraticCurveTo(-10+i*7,-8,-16+i*7,-3);ctx.strokeStyle='#21799a';ctx.lineWidth=2;ctx.stroke()}}
    else if(tuna){for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(-16+i*7,-16);ctx.lineTo(-11+i*7,-9);ctx.strokeStyle='#416d8b';ctx.lineWidth=2;ctx.stroke()}}
    else if(yellow){for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-13+i*8,-16);ctx.lineTo(-10+i*8,-11);ctx.strokeStyle='rgba(36,129,127,.65)';ctx.lineWidth=1.4;ctx.stroke()}}
    // Friendly expressive face
    ctx.beginPath();ctx.arc(17,-5,4.1,0,Math.PI*2);ctx.fillStyle='#092f43';ctx.fill();ctx.beginPath();ctx.arc(18.1,-6.1,1.35,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
    ctx.beginPath();ctx.arc(23,5,5,0,Math.PI);ctx.strokeStyle='#17485a';ctx.lineWidth=1.7;ctx.stroke();
    ctx.beginPath();ctx.ellipse(20,0,3,2,0,0,Math.PI*2);ctx.fillStyle='#f58f8c';ctx.fill();
    if(level>1){ctx.beginPath();ctx.arc(0,-28,10,Math.PI,Math.PI*2);ctx.strokeStyle='#ffe18a';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#fff1b8';ctx.font='900 9px sans-serif';ctx.textAlign='center';ctx.fillText('+'+(level-1),0,-29)}
    ctx.restore();
  }
  function towerRange(t){const d=kindData[t.kind];return d.support?d.range+(t.level-1)*12:d.range*(t.evolution==='power'?.94:t.evolution==='swift'?1.08:1)*(inIwashinAura(t)?1.12:1)}function drawTower(t){
    const d=kindData[t.kind],now=performance.now();ctx.save();
    // Colored range halo and a small reef pedestal anchor each defender.
    const range=towerRange(t),selected=t===activeTower;ctx.beginPath();ctx.arc(t.x,t.y,range,0,Math.PI*2);ctx.fillStyle=selected?'rgba(255,221,103,.17)':d.color+'18';ctx.fill();if(selected){ctx.setLineDash([]);ctx.strokeStyle='rgba(3,35,53,.82)';ctx.lineWidth=10;ctx.stroke();ctx.strokeStyle='#ffe58a';ctx.lineWidth=5;ctx.shadowColor='#fff0a5';ctx.shadowBlur=15;ctx.stroke();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(t.x,t.y,range-8,0,Math.PI*2);ctx.setLineDash([10,7]);ctx.strokeStyle='#ffffff';ctx.lineWidth=2.5;ctx.stroke();ctx.setLineDash([]);const label=`射程 ${Math.round(range)}`;ctx.font='900 13px sans-serif';const labelW=ctx.measureText(label).width+24,labelY=Math.max(28,t.y-range-27);ctx.beginPath();ctx.roundRect(t.x-labelW/2,labelY-14,labelW,25,12);ctx.fillStyle='#07374a';ctx.fill();ctx.strokeStyle='#ffe58a';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#fff4c4';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,t.x,labelY-1);}else{ctx.setLineDash([9,7]);ctx.strokeStyle='rgba(3,35,53,.76)';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle=d.color;ctx.lineWidth=2.5;ctx.stroke();ctx.setLineDash([]);}
    const bob=Math.sin(now/360+t.x*.03)*1.5;
    const plinth=ctx.createLinearGradient(t.x-24,t.y+8,t.x+24,t.y+26);plinth.addColorStop(0,'#6ec7bc');plinth.addColorStop(.48,'#246d7d');plinth.addColorStop(1,'#16445f');
    ctx.beginPath();ctx.ellipse(t.x,t.y+18,27,10,0,0,Math.PI*2);ctx.fillStyle='#062b3b99';ctx.fill();
    ctx.beginPath();ctx.ellipse(t.x,t.y+14,25,9,0,0,Math.PI*2);ctx.fillStyle=plinth;ctx.fill();ctx.strokeStyle='#a6e9d6';ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.ellipse(t.x,t.y+12,15,4,0,0,Math.PI*2);ctx.fillStyle='rgba(220,255,230,.35)';ctx.fill();
    const cell=defenderCells[t.kind];
    if(cell&&gameArtReady(gameArt.defenders)){
      const size=t.kind==='jelly'?[64,78]:t.kind==='squid'?[72,78]:t.kind==='octopus'?[72,82]:t.kind==='tuna'?[100,72]:t.kind==='yellowtail'?[90,68]:[84,62];
      ctx.save();ctx.translate(t.x,t.y+bob);ctx.shadowColor=d.color+'99';ctx.shadowBlur=9;
      drawAtlasCell(gameArt.defenders,cell[0],cell[1],0,0,size[0],size[1]);ctx.restore();
    }else{
    if(t.kind==='jelly'){
      ctx.save();ctx.translate(t.x,t.y+bob);ctx.shadowColor='#a78aff99';ctx.shadowBlur=14;
      const dome=ctx.createRadialGradient(-7,-14,3,0,-6,28);dome.addColorStop(0,'#f4eaff');dome.addColorStop(.35,'#c7a8ff');dome.addColorStop(1,'#8069d8');
      ctx.beginPath();ctx.moveTo(-22,1);ctx.quadraticCurveTo(-26,-25,0,-27);ctx.quadraticCurveTo(27,-24,22,1);ctx.quadraticCurveTo(13,8,6,1);ctx.quadraticCurveTo(0,9,-6,1);ctx.quadraticCurveTo(-14,8,-22,1);ctx.closePath();ctx.fillStyle=dome;ctx.fill();ctx.strokeStyle='#f1e9ff';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      ctx.beginPath();ctx.ellipse(0,-5,13,7,0,0,Math.PI*2);ctx.fillStyle='rgba(255,255,255,.2)';ctx.fill();
      for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*7,2);ctx.bezierCurveTo(i*10+Math.sin(now/170+i)*4,12,i*7-Math.sin(now/210+i)*4,20,i*8+Math.sin(now/190+i)*5,29);ctx.strokeStyle=i%2?'#bba8ff':'#f1d9ff';ctx.lineWidth=4;ctx.lineCap='round';ctx.stroke();for(let j=0;j<2;j++){ctx.beginPath();ctx.arc(i*8+Math.sin(now/190+i)*3,13+j*7,1.8,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill()}}
      for(const ex of [-6,6]){ctx.beginPath();ctx.arc(ex,-5,2.7,0,Math.PI*2);ctx.fillStyle='#322b62';ctx.fill();ctx.beginPath();ctx.arc(ex+.8,-5.8,.8,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill()}
      ctx.beginPath();ctx.arc(0,1,3,0,Math.PI);ctx.strokeStyle='#473b77';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
    }else if(t.kind==='squid'){
      ctx.save();ctx.translate(t.x,t.y+bob);ctx.shadowColor='#4de4f299';ctx.shadowBlur=12;
      const mantle=ctx.createLinearGradient(-18,-25,18,20);mantle.addColorStop(0,'#efffff');mantle.addColorStop(.38,'#68dce8');mantle.addColorStop(1,'#328cb9');
      ctx.beginPath();ctx.moveTo(0,-31);ctx.quadraticCurveTo(28,-15,22,6);ctx.quadraticCurveTo(16,17,0,19);ctx.quadraticCurveTo(-16,17,-22,6);ctx.quadraticCurveTo(-28,-15,0,-31);ctx.fillStyle=mantle;ctx.fill();ctx.strokeStyle='#d5ffff';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      ctx.beginPath();ctx.moveTo(-15,-7);ctx.lineTo(-28,5);ctx.lineTo(-14,6);ctx.moveTo(15,-7);ctx.lineTo(28,5);ctx.lineTo(14,6);ctx.fillStyle='#77e6ef';ctx.fill();ctx.strokeStyle='#348daa';ctx.lineWidth=1.5;ctx.stroke();
      for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*6,13);ctx.bezierCurveTo(i*9+Math.sin(now/140+i)*4,19,i*5,25,i*7+Math.sin(now/150+i)*5,32);ctx.strokeStyle=i%2?'#b8f7f5':'#66d6e8';ctx.lineWidth=4;ctx.lineCap='round';ctx.stroke();if(i!==0){ctx.beginPath();ctx.arc(i*7,25,1.4,0,Math.PI*2);ctx.fillStyle='#f5ffff';ctx.fill()}}
      for(const ex of [-7,7]){ctx.beginPath();ctx.ellipse(ex,-4,3,4,0,0,Math.PI*2);ctx.fillStyle='#153d58';ctx.fill();ctx.beginPath();ctx.arc(ex+1,-5.5,1,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill()}
      ctx.beginPath();ctx.arc(0,4,4,0,Math.PI);ctx.strokeStyle='#245b71';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
    }else if(t.kind==='octopus'){
      ctx.save();ctx.translate(t.x,t.y+bob);ctx.shadowColor='#ff789299';ctx.shadowBlur=12;
      for(let i=-3;i<=3;i++){const sx=i*6, sway=Math.sin(now/170+i*1.4)*4;ctx.beginPath();ctx.moveTo(sx,4);ctx.bezierCurveTo(sx-7,16,sx+sway+7,22,sx+sway,33);ctx.strokeStyle=i%2?'#ff9aab':'#eb718e';ctx.lineWidth=5;ctx.lineCap='round';ctx.stroke();for(let j=0;j<2;j++){const sy=15+j*7;ctx.beginPath();ctx.arc(sx+(sway*j/2),sy,1.5,0,Math.PI*2);ctx.fillStyle='#ffe3dc';ctx.fill()}}
      const head=ctx.createRadialGradient(-8,-17,3,0,-8,28);head.addColorStop(0,'#ffd6cb');head.addColorStop(.4,'#ff9bae');head.addColorStop(1,'#ca557c');
      ctx.beginPath();ctx.ellipse(0,-10,23,21,0,Math.PI,Math.PI*2);ctx.lineTo(23,1);ctx.quadraticCurveTo(0,14,-23,1);ctx.closePath();ctx.fillStyle=head;ctx.fill();ctx.strokeStyle='#ffe1d9';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      for(const ex of [-7,7]){ctx.beginPath();ctx.ellipse(ex,-7,3,4,0,0,Math.PI*2);ctx.fillStyle='#4a244a';ctx.fill();ctx.beginPath();ctx.arc(ex+1,-8,1,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill()}
      ctx.beginPath();ctx.arc(0,1,4,0,Math.PI);ctx.strokeStyle='#7c3858';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
    }else drawFish(t.x,t.y+bob,d.color,t.kind==='tuna'?1.25:t.kind==='yellowtail'?1.12:1,t.level,t.kind);
    }
    // Medal-like level badge stays distinct from the silhouette.
    ctx.beginPath();ctx.arc(t.x+22,t.y-24,7,0,Math.PI*2);ctx.fillStyle=d.color;ctx.fill();ctx.strokeStyle='#e5fff1';ctx.lineWidth=1.5;ctx.stroke();
    if(t.level>1){ctx.fillStyle='#fff';ctx.font='900 8px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(t.level),t.x+22,t.y-24)}
    ctx.restore();
  }
  function drawTrash(e){
    const now=performance.now();ctx.save();ctx.translate(e.x,e.y);ctx.rotate(Math.sin(e.wobble)*.08);
    // Readable condition rings never obscure the shape of the litter.
    if(e.windupTimer>0){ctx.beginPath();ctx.arc(0,0,36+Math.sin(now/70)*3,0,Math.PI*2);ctx.strokeStyle='#ffc66f';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#fff5d8';ctx.font='900 10px sans-serif';ctx.textAlign='center';ctx.fillText('チャンス！',0,-43)}
    if(e.freezeTimer>0||e.shell||e.slowTimer>0){ctx.beginPath();ctx.arc(0,0,31,0,Math.PI*2);ctx.strokeStyle=e.freezeTimer>0?'#ff9ab2':e.slowTimer>0?'#9cf2ff':'#eaffbb';ctx.lineWidth=3;ctx.setLineDash(e.shell?[3,4]:[]);ctx.stroke();ctx.setLineDash([])}
    const cell=litterCells[e.kind];
    if(cell&&gameArtReady(gameArt.litter)){
      const size={can:[40,54],bottle:[40,62],bag:[48,56],net:[50,48],driftwood:[54,50],glass:[50,52],tire:[52,52],oil:[64,40],boss:[74,78]}[e.kind]||[48,48];
      ctx.shadowColor='#001c2a99';ctx.shadowBlur=8;ctx.shadowOffsetY=4;
      drawAtlasCell(gameArt.litter,cell[0],cell[1],0,0,size[0],size[1]);
      ctx.restore();
      if(e.hp>1){ctx.save();ctx.beginPath();ctx.roundRect(e.x-15,e.y+30,30,4,2);ctx.fillStyle='rgba(1,25,39,.7)';ctx.fill();ctx.beginPath();ctx.roundRect(e.x-14,e.y+31,28*Math.max(0,Math.min(1,e.hp/e.maxHp)),2,1);ctx.fillStyle=e.kind==='boss'?'#ffc86c':'#80e6c9';ctx.fill();ctx.restore()}
      return;
    }
    ctx.shadowColor='#001c2a99';ctx.shadowBlur=8;ctx.shadowOffsetY=4;ctx.lineJoin='round';
    const metal=ctx.createLinearGradient(-18,-20,18,20);metal.addColorStop(0,'#f2fbeb');metal.addColorStop(.25,'#94c8c9');metal.addColorStop(.52,'#e5f3da');metal.addColorStop(1,'#638f9d');
    if(e.kind==='can'){
      ctx.beginPath();ctx.roundRect(-14,-20,28,40,6);ctx.fillStyle=metal;ctx.fill();ctx.strokeStyle='#e8fff2';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      rounded(-12,-16,24,5,2,'#e9f7dc','#5c9293');rounded(-12,11,24,5,2,'#6098a0');
      const label=ctx.createLinearGradient(-8,-4,8,5);label.addColorStop(0,'#ffca70');label.addColorStop(1,'#f47f71');rounded(-10,-4,20,10,3,label);
      ctx.fillStyle='#fff9e8';ctx.font='900 7px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('SEA',0,1);
      ctx.beginPath();ctx.ellipse(-5,-12,3,1.2,-.5,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
    }else if(e.kind==='bottle'){
      ctx.beginPath();ctx.moveTo(-6,-23);ctx.lineTo(-5,-31);ctx.lineTo(5,-31);ctx.lineTo(6,-23);ctx.quadraticCurveTo(13,-19,13,-11);ctx.lineTo(13,17);ctx.quadraticCurveTo(0,23,-13,17);ctx.lineTo(-13,-11);ctx.quadraticCurveTo(-13,-19,-6,-23);ctx.closePath();
      const glass=ctx.createLinearGradient(-14,0,14,0);glass.addColorStop(0,'#50b598');glass.addColorStop(.28,'#c9f6d8');glass.addColorStop(.56,'#79d8c0');glass.addColorStop(1,'#398e91');ctx.fillStyle=glass;ctx.fill();ctx.strokeStyle='#e5ffeb';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      rounded(-6,-33,12,5,2,'#ff9c70','#b76160');rounded(-11,-5,22,10,3,'#f3ffd9','#65a28b');ctx.fillStyle='#377c75';ctx.font='900 6px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('PET',0,0);
      ctx.beginPath();ctx.moveTo(-7,-15);ctx.lineTo(-7,10);ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=2;ctx.stroke();
    }else if(e.kind==='bag'){
      ctx.beginPath();ctx.moveTo(-18,-13);ctx.lineTo(-10,-19);ctx.lineTo(-4,-12);ctx.lineTo(1,-20);ctx.lineTo(9,-12);ctx.lineTo(17,-17);ctx.lineTo(14,15);ctx.quadraticCurveTo(0,23,-15,15);ctx.closePath();const bag=ctx.createLinearGradient(-15,-18,16,18);bag.addColorStop(0,'#ffd4e3');bag.addColorStop(.5,'#ec9fc8');bag.addColorStop(1,'#bf73a9');ctx.fillStyle=bag;ctx.fill();ctx.strokeStyle='#ffeafa';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      ctx.beginPath();ctx.moveTo(-10,-5);ctx.quadraticCurveTo(0,2,10,-6);ctx.strokeStyle='rgba(255,255,255,.82)';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.arc(8,5,4,Math.PI,Math.PI*2);ctx.strokeStyle='rgba(255,238,248,.65)';ctx.lineWidth=1.5;ctx.stroke();
    }else if(e.kind==='net'){
      ctx.beginPath();ctx.moveTo(-21,-16);ctx.quadraticCurveTo(0,-21,21,-15);ctx.lineTo(17,17);ctx.quadraticCurveTo(0,21,-18,16);ctx.closePath();ctx.fillStyle='rgba(255,181,123,.14)';ctx.fill();ctx.strokeStyle='#ffad76';ctx.lineWidth=3;ctx.stroke();ctx.shadowBlur=0;
      for(let x=-15;x<=15;x+=8){ctx.beginPath();ctx.moveTo(x,-15);ctx.lineTo(x+2,16);ctx.strokeStyle='#f4d59f';ctx.lineWidth=1.5;ctx.stroke()}
      for(let y=-9;y<=10;y+=8){ctx.beginPath();ctx.moveTo(-19,y);ctx.quadraticCurveTo(0,y-2,19,y);ctx.strokeStyle='#f4d59f';ctx.lineWidth=1.5;ctx.stroke()}
      for(let x=-16;x<=16;x+=16)for(let y=-8;y<=8;y+=16){ctx.beginPath();ctx.arc(x,y,1.5,0,Math.PI*2);ctx.fillStyle='#fff1c9';ctx.fill()}
    }else if(e.kind==='glass'){
      ctx.beginPath();ctx.moveTo(-22,15);ctx.lineTo(-12,-13);ctx.lineTo(-5,-5);ctx.lineTo(3,-25);ctx.lineTo(9,-10);ctx.lineTo(17,-17);ctx.lineTo(23,15);ctx.quadraticCurveTo(0,22,-22,15);ctx.closePath();const shard=ctx.createLinearGradient(-12,-18,13,18);shard.addColorStop(0,'#f0ffff');shard.addColorStop(.45,'#92e9e8');shard.addColorStop(1,'#48aebc');ctx.fillStyle=shard;ctx.fill();ctx.strokeStyle='#eaffff';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;ctx.beginPath();ctx.moveTo(-9,8);ctx.lineTo(4,-12);ctx.lineTo(13,12);ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=1.5;ctx.stroke();
    }else if(e.kind==='tire'){
      ctx.beginPath();ctx.arc(0,0,21,0,Math.PI*2);ctx.fillStyle='#192e3b';ctx.fill();ctx.strokeStyle='#a5b7a9';ctx.lineWidth=4;ctx.stroke();ctx.beginPath();ctx.arc(0,0,11,0,Math.PI*2);ctx.fillStyle='#0a5c70';ctx.fill();ctx.strokeStyle='#70b5ad';ctx.lineWidth=3;ctx.stroke();ctx.shadowBlur=0;
      for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.moveTo(Math.cos(a)*14,Math.sin(a)*14);ctx.lineTo(Math.cos(a)*20,Math.sin(a)*20);ctx.strokeStyle='#d0d8c9';ctx.lineWidth=2;ctx.stroke()}
      ctx.beginPath();ctx.arc(-7,-9,4,Math.PI,Math.PI*1.5);ctx.strokeStyle='rgba(255,255,255,.32)';ctx.lineWidth=2;ctx.stroke();
    }else if(e.kind==='oil'){
      ctx.beginPath();ctx.ellipse(0,5,27,14,Math.sin(e.wobble)*.08,0,Math.PI*2);const oil=ctx.createLinearGradient(-24,-8,24,17);oil.addColorStop(0,'#96ffe0');oil.addColorStop(.3,'#358d9c');oil.addColorStop(.64,'#a76cc7');oil.addColorStop(1,'#264d79');ctx.fillStyle=oil;ctx.fill();ctx.strokeStyle='#d7fff0';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      ctx.beginPath();ctx.ellipse(-4,0,11,4,-.25,Math.PI,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.arc(12,6,3,0,Math.PI*2);ctx.fillStyle='#c4fff0';ctx.fill();
    }else if(e.kind==='boss'){
      ctx.beginPath();ctx.roundRect(-30,-33,60,66,10);const boss=ctx.createLinearGradient(-30,-20,30,20);boss.addColorStop(0,'#294d5b');boss.addColorStop(.35,'#a5bec1');boss.addColorStop(.52,'#557783');boss.addColorStop(1,'#263e51');ctx.fillStyle=boss;ctx.fill();ctx.strokeStyle='#ffd77b';ctx.lineWidth=4;ctx.stroke();ctx.shadowBlur=0;
      ctx.beginPath();ctx.roundRect(-19,-21,38,42,7);ctx.fillStyle='#294c5f';ctx.fill();ctx.strokeStyle='#d8e7d1';ctx.lineWidth=2;ctx.stroke();
      for(const ex of [-8,8]){ctx.beginPath();ctx.ellipse(ex,-5,4,6,0,0,Math.PI*2);ctx.fillStyle='#ffdc7a';ctx.fill();ctx.beginPath();ctx.arc(ex,-5,1.6,0,Math.PI*2);ctx.fillStyle='#173242';ctx.fill()}
      ctx.beginPath();ctx.moveTo(-8,8);ctx.lineTo(8,8);ctx.strokeStyle='#f6b77c';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='#fff0c8';ctx.font='900 8px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('BOSS',0,19);
      for(const sx of [-22,22]){ctx.beginPath();ctx.arc(sx,-23,3,0,Math.PI*2);ctx.fillStyle='#ff936b';ctx.fill()}
    }else{
      // Driftwood: layered grain and a smooth sunlit edge.
      ctx.beginPath();ctx.moveTo(-24,10);ctx.lineTo(-14,-9);ctx.lineTo(-7,-5);ctx.lineTo(0,-22);ctx.lineTo(8,-9);ctx.lineTo(16,-13);ctx.lineTo(24,9);ctx.quadraticCurveTo(5,23,-24,10);ctx.closePath();const wood=ctx.createLinearGradient(-8,-18,9,20);wood.addColorStop(0,'#dfbd88');wood.addColorStop(.5,'#a77d53');wood.addColorStop(1,'#665342');ctx.fillStyle=wood;ctx.fill();ctx.strokeStyle='#f0d2a1';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;
      ctx.beginPath();ctx.moveTo(-14,1);ctx.quadraticCurveTo(0,5,15,-2);ctx.strokeStyle='#e2c18c';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.moveTo(-4,-9);ctx.lineTo(5,8);ctx.strokeStyle='#785b43';ctx.lineWidth=1.5;ctx.stroke();
    }
    ctx.restore();
    // Compact health glint below heavier litter.
    if(e.hp>1){ctx.save();ctx.beginPath();ctx.roundRect(e.x-15,e.y+25,30,4,2);ctx.fillStyle='rgba(1,25,39,.7)';ctx.fill();ctx.beginPath();ctx.roundRect(e.x-14,e.y+26,28*Math.max(0,Math.min(1,e.hp/e.maxHp)),2,1);ctx.fillStyle=e.kind==='boss'?'#ffc86c':'#80e6c9';ctx.fill();ctx.restore()}
  }
  function drawPlayer(){
    const x=player.x,y=player.y;
    if(auraActive){ctx.save();ctx.beginPath();ctx.arc(x,y,auraRadius,0,Math.PI*2);ctx.fillStyle='rgba(255,219,80,.16)';ctx.fill();ctx.setLineDash([11,8]);ctx.lineDashOffset=-(performance.now()/45)%19;ctx.strokeStyle='rgba(255,231,105,.98)';ctx.lineWidth=3;ctx.stroke();ctx.restore()}
    ctx.save();ctx.beginPath();ctx.ellipse(x,y+26,25,7,0,0,Math.PI*2);ctx.fillStyle='#00263855';ctx.fill();
    if(fishImage.complete&&fishImage.naturalWidth){ctx.drawImage(fishImage,x-28,y-33,56,56)}else drawFish(x,y,'#59c9df',.9,1,'sardine');
    ctx.beginPath();ctx.arc(x,y-35,3,0,Math.PI*2);ctx.fillStyle='#fff4b6';ctx.fill();ctx.restore()
  }
  function draw(){
    if(!canvas.width)return;
    const now=performance.now();drawBg(now);drawTerrain();drawNet();
    for(let i=0;i<slots.length;i++)drawSlot(slots[i],i);
    for(const s of shots){ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.tx,s.ty);ctx.strokeStyle=s.color;ctx.lineWidth=(s.kind==='tuna'?9:s.kind==='yellowtail'?6:s.kind==='mackerel'?4:2)+(s.boosted?2:0);ctx.lineCap=s.kind==='tuna'?'round':'butt';ctx.shadowColor=s.color;ctx.shadowBlur=s.kind==='tuna'?20:s.boosted?19:9;ctx.stroke();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(s.tx,s.ty,s.kind==='tuna'?10:s.kind==='yellowtail'?7:s.boosted?6:4,0,Math.PI*2);ctx.fillStyle=s.boosted?'#fff5a6':s.color;ctx.fill();if(s.kind==='tuna'){ctx.beginPath();ctx.arc(s.tx,s.ty,15+Math.sin(now/35)*2,0,Math.PI*2);ctx.strokeStyle='#ffbfd0';ctx.lineWidth=2;ctx.stroke()}}
    for(const e of enemies)drawTrash(e);for(const c of bonusCoins){const p=routePoint(c.p,routes[c.routeIndex]||route);ctx.save();ctx.translate(p.x,p.y+Math.sin(performance.now()/120+c.phase)*5);ctx.shadowColor='#ffe866';ctx.shadowBlur=18;ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.fillStyle='#ffe866';ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#8d5b13';ctx.font='900 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('✦',0,1);ctx.restore()}
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life);ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=p.color;ctx.fill();ctx.globalAlpha=1}
    drawPlayer();
    if(!started){ctx.fillStyle='rgba(255,255,255,.1)';ctx.font='800 14px sans-serif';ctx.textAlign='center';ctx.fillText('魚のなかまを配置して ぼうえい開始！',480,486)}
  }
  function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1600)}
  function updateHUD(){
    $('#waveForecast').textContent=nextTrash();$('#netHp').textContent=hp;$('#healthFill').style.width=`${Math.max(0,hp/(5+netLevel*2)*100)}%`;$('#netHp').nextElementSibling.textContent=` / ${5+netLevel*2}`;$('#pearls').textContent=pearls;$('#waveNum').textContent=wave;
    $('#wavePips').innerHTML=Array.from({length:5},(_,i)=>`<i class="${i<wave?'done':''}"></i>`).join('');
    $('#teamCount').textContent=`なかま ${towers.length}ひき`;
    const auraHasFish=auraActive&&towers.some(t=>Math.hypot(t.x-player.x,t.y-player.y)<=auraRadius);
    $('#teamHint').textContent=auraHasFish?'応援エリア内の魚を強化中！':auraActive?'イワシんを魚の近くへ！':towers.length?`ぶき Lv.${weaponLevel+1}　あみ Lv.${netLevel+1}`:'魚カードをえらんでね';
    $('#netUpgradeText').textContent=`最大耐久 +2・耐久回復　✦ ${45+netLevel*35}`;
    $('#weaponUpgradeText').textContent=`こうげき +20%　✦ ${60+weaponLevel*45}`;
    $('#fishCards').querySelectorAll('.fish-card').forEach(c=>{const d=kindData[c.dataset.kind];c.classList.toggle('selected',c.dataset.kind===selectedKind);c.setAttribute('aria-pressed',String(c.dataset.kind===selectedKind));c.classList.toggle('unaffordable',pearls<d.cost)});
    $('#waveBtn').disabled=waveLive||wave>=5;
    $('#waveBtn').innerHTML=!started?'じゅんび開始 <span>▶</span>':waveLive?'ぼうえい中 <span>●</span>':`つぎの波まで ${Math.max(0,Math.ceil(waveStartTimer))}秒 <span>▶</span>`;
    $('#stageLabel').innerHTML=`AREA ${String(stage.areaNumber).padStart(2,'0')}・STAGE ${stage.localStage+1} ${hardMode?'<em>HARD</em>':''} <b>${stage.areaName}・${stage.name}</b>`;
    const phase=$('#phaseText'),pill=phase.parentElement;
    pill.classList.toggle('live',waveLive);pill.classList.toggle('alert',hp<=2);
    phase.textContent=waveLive?'ぼうえい中':waveDone?(wave>=5?'クリア！':'じゅんびOK'):started?'じゅんび中':'たいき中';
    $('#sceneTip').textContent=waveLive?'ごみの近くへイワシんを動かそう！':towers.length?'魚をタップすると射程をくわしく見られるよ！':'魚をえらんで、あみの丸をタップ！';
    $('#cleanBtn').classList.toggle('ready',specialReady&&started);
    $('#cleanTimer').textContent=specialReady?'すぐ使える！':`${specialTimer.toFixed(0)}秒でつかえる`;
    const energyPct=Math.round(auraEnergy);$('#auraFill').style.width=`${energyPct}%`;$('#auraStatus').textContent=auraActive?`応援中 ${energyPct}%`:`元気 ${energyPct}%`;
    $('#auraBtn').disabled=!started||auraEnergy<=0;$('#auraBtn').classList.toggle('active',auraActive);$('#auraBtn').setAttribute('aria-pressed',String(auraActive));
  }
  const branchNames={sardine:['れんぞく型','つらぬき型'],mackerel:['ひろがり型','連射型'],tuna:['大物くだき型','高速型'],yellowtail:['網破り型','高速型']};
  function waveTrashForStage(){const t=stage.threatLevel||0;return [['空き缶・ペットボトル'],[t+.9>=1.5?'漁網ごみ・ペットボトル':'空き瓶・プラスチックごみ'],[t+1.35>=5?'ガラス・漁網ごみ':t+1.35>=3?'漁網・流木':'袋ごみ・漁網ごみ'],[t+1.8>=9?'タイヤ・油ごみ・漁網':t+1.8>=7?'タイヤ・ガラス・漁網':t+1.8>=5?'流木・ガラス・漁網':'タイヤ・ガラス・漁網'],['大型ごみ・中ボス']]}
  function nextTrash(){const i=Math.min(4,wave);return 'つぎの波：'+waveTrashForStage()[i][0]+(i===4?'　★中ボス！':'')}
  function setupTerrain(i){const area=areaData[stage.areaIndex||0],type=area.terrain;stage.gimmick={type,x:230+(i*97)%500,y:145+(i*61)%245,r:64+(stage.localStage%3)*9}}
  function drawTerrain(){const g=stage.gimmick;if(!g)return;ctx.save();ctx.beginPath();ctx.arc(g.x,g.y,g.r,0,Math.PI*2);ctx.fillStyle=g.type==='current'?'#63dfff20':g.type==='cold'?'#b5dfff20':g.type==='reef'?'#e3a6ff20':'#59e3a520';ctx.fill();ctx.setLineDash([8,7]);ctx.lineWidth=3;ctx.strokeStyle=g.type==='current'?'#71e7ff99':g.type==='cold'?'#d7eeff99':g.type==='reef'?'#e7c3ff99':'#7bf0b899';ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#effff2';ctx.font='900 11px sans-serif';ctx.textAlign='center';ctx.fillText(g.type==='current'?'潮流：ごみが速くなる':g.type==='cold'?'冷水：ごみがゆっくり':g.type==='reef'?'岩礁：網を守る配置が重要':'海藻：ごみが遅くなる',g.x,g.y-g.r-8);ctx.restore()}
  function chooseEvolution(path){if(!activeTower||activeTower.evolution)return;activeTower.evolution=path;toast(path==='power'?'パワー型！攻撃力アップ・攻撃間隔長め':'連射型！攻撃間隔短縮・攻撃力ひかえめ');$('#towerDialog').close()}
  $('#evolutionPathA')?.addEventListener('click',()=>chooseEvolution('power'));$('#evolutionPathB')?.addEventListener('click',()=>chooseEvolution('swift'));
  function makeHardRoute(base,index){
    const side=index%2===0?1:-1,last=base.length-1;
    return base.map((p,i)=>{const a=base[Math.max(0,i-1)],b=base[Math.min(last,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,offset=i===0||i===last?70:54;
      const x=p[0]+(-dy/len)*offset*side,y=p[1]+(dx/len)*offset*side;
      return {x:Math.max(8,Math.min(W-8,x)),y:Math.max(45,Math.min(H-38,y))};
    });
  }
  function setStage(index){
    stageIndex=Math.max(0,Math.min(totalStages-1,index));stage=stageMaps[stageIndex];setupTerrain(stageIndex);
    slots=stage.slots.map(([x,y])=>({x,y}));route=stage.route.map(([x,y])=>({x,y}));routes=hardMode?[route,makeHardRoute(stage.route,stageIndex)]:[route];netShape=stage.shape.map(([x,y])=>({x,y}));
  }
  function unlockSeaLore(index){if(index>=seaStories.length)return;if(!seaLoreUnlocked.includes(index)){seaLoreUnlocked.push(index);localStorage.setItem('iwashinDefenseSeaLore',JSON.stringify(seaLoreUnlocked))}}
  function openSeaLore(focusIndex=stageIndex){
    let d=$('#seaLoreDialog');
    if(!d){d=document.createElement('dialog');d.id='seaLoreDialog';d.className='help-dialog';d.style.cssText='width:min(940px,94vw);max-height:90vh;overflow:auto;padding:24px;border-radius:24px;background:#0c3549;color:#ecfff8;border:2px solid #57a8b0;box-shadow:0 20px 80px #00131dcc;';
      d.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><small style="letter-spacing:.2em;color:#8de8db;font-weight:900">HIMI SEA JOURNAL</small><h2 style="margin:5px 0 0">氷見の海図鑑</h2></div><button type="button" data-lore-close aria-label="閉じる" style="border:0;border-radius:50%;width:44px;height:44px;background:#1b5367;color:#fff;font-size:24px">×</button></div><p id="seaLoreProgress" style="color:#b8d7dc;margin:12px 0">64の海メモを集めよう。</p><div id="seaLoreAreas" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:0 0 12px"></div><div id="seaLoreGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px;max-height:56vh;overflow:auto;padding:2px"></div><div style="margin-top:16px;padding:14px;border-radius:16px;background:#14465a"><b>氷見に来たら</b><p style="margin:6px 0 10px;color:#d0e8e8">ゲームに出てきた定置網や魚のことを、現地の展示で見つけてみよう。</p><a href="https://himigyogyou.com/" target="_blank" rel="noopener noreferrer" style="color:#8ce9dd;font-weight:900">氷見市漁業文化交流センター「ひみの海探検館」へ ↗</a><br><a href="https://www.city.himi.toyama.jp/section/museum/jousetu.html" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:8px;color:#8ce9dd;font-weight:900">氷見市立博物館の常設展示 ↗</a></div>';
      d.querySelector('[data-lore-close]').addEventListener('click',()=>d.close());document.body.append(d);
    }
    const selectedArea=Math.floor(Math.max(0,Math.min(63,focusIndex))/8),areaHost=d.querySelector('#seaLoreAreas'),grid=d.querySelector('#seaLoreGrid');areaHost.replaceChildren();grid.replaceChildren();
    areaData.forEach((area,areaIndex)=>{const tab=document.createElement('button');tab.type='button';tab.textContent=`エリア${areaIndex+1}`;tab.setAttribute('aria-pressed',String(areaIndex===selectedArea));tab.style.cssText=`min-height:38px;border:1px solid ${areaIndex===selectedArea?'#ffd477':'#397687'};border-radius:10px;background:${areaIndex===selectedArea?'#1e5969':'#082d40'};color:#effff8;font-weight:900;font-size:11px;`;tab.addEventListener('click',()=>openSeaLore(areaIndex*8));areaHost.append(tab)});
    seaStories.forEach((item,i)=>{if(item.areaIndex!==selectedArea)return;const unlocked=seaLoreUnlocked.includes(i),card=document.createElement('article');card.dataset.stage=String(i);card.style.cssText='padding:14px;border:1px solid #326477;border-radius:16px;background:#082d40;';
      const kicker=document.createElement('small');kicker.textContent=`AREA ${String(item.areaIndex+1).padStart(2,'0')} ・ STAGE ${String(item.localStage+1).padStart(2,'0')}`;kicker.style.cssText='color:#8de8db;font-weight:900;letter-spacing:.1em';
      const title=document.createElement('h3');title.textContent=unlocked?item.title:'🔒 ステージクリアで発見';title.style.cssText='font-size:16px;margin:6px 0;color:#fff0cc';card.append(kicker,title);
      const fact=document.createElement('p');fact.textContent=unlocked?item.fact:'この海のひみつを見つけるには、ステージをクリアしよう。';fact.style.cssText='font-size:13px;line-height:1.65;margin:0 0 8px;color:#d2e7e8';card.append(fact);
      if(unlocked){const visit=document.createElement('p');visit.textContent='現地ヒント：'+item.visit;visit.style.cssText='font-size:12px;line-height:1.55;color:#aed2d5;margin:0 0 10px';card.append(visit);const link=document.createElement('a');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='氷見市の案内を読む ↗';link.style.cssText='color:#83e5d7;font-size:12px;font-weight:900';card.append(link);const stamp=document.createElement('button');stamp.type='button';stamp.textContent=seaVisitStamps.includes(i)?'旅スタンプ済み':'現地で見つけた！';stamp.disabled=seaVisitStamps.includes(i);stamp.style.cssText='display:block;margin-top:10px;width:100%;padding:10px;border:1px solid #49818b;border-radius:12px;background:#16485a;color:#fff;font-weight:900';stamp.addEventListener('click',()=>{if(!seaVisitStamps.includes(i)){seaVisitStamps.push(i);localStorage.setItem('iwashinDefenseSeaStamps',JSON.stringify(seaVisitStamps));stamp.textContent='旅スタンプ済み';stamp.disabled=true;d.querySelector('#seaLoreProgress').textContent=seaLoreUnlocked.length+' / 64 の海メモを発見・旅スタンプ '+seaVisitStamps.length+' / 64'}});card.append(stamp)}
      grid.append(card);
    });
    d.querySelector('#seaLoreProgress').textContent=seaLoreUnlocked.length+' / 64 の海メモを発見・旅スタンプ '+seaVisitStamps.length+' / 64';if(!d.open)d.showModal();grid.querySelector('[data-stage="'+focusIndex+'"]')?.scrollIntoView({block:'center'});
  }
  function openWaveChoices(){
    let d=$('#waveChoiceDialog');if(!d){d=document.createElement('dialog');d.id='waveChoiceDialog';d.className='help-dialog';d.style.cssText='width:min(720px,94vw);padding:22px;border-radius:24px;background:#0c3549;color:#ecfff8;border:2px solid #63c9c6;box-shadow:0 20px 80px #00131dcc;';d.innerHTML='<small style="letter-spacing:.2em;color:#8de8db;font-weight:900">WAVE CLEAR</small><h2 style="margin:6px 0">つぎの波にそなえよう</h2><p style="margin:0 0 14px;color:#c2e0e3">作戦をひとつ選んでね。選ばなくても6秒後に自動で進むよ。</p><div id="waveChoiceCards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px"></div>';document.body.append(d)}
    const cards=[['🐟','魚たちの連携','つぎのウェーブだけ攻撃力 +25%','attack'],['🪢','網の手入れ','網の元気を2回復','repair'],['🌊','潮を味方に','つぎの波のごみを6秒ゆっくりに','slow']];const host=d.querySelector('#waveChoiceCards');host.replaceChildren();
    cards.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.style.cssText='text-align:left;padding:16px;border:1px solid #367183;border-radius:16px;background:#0a2b3c;color:#f3fff8;min-height:120px;cursor:pointer';b.innerHTML='<span style="font-size:24px">'+c[0]+'</span><br><b>'+c[1]+'</b><br><small style="color:#b9d9de">'+c[2]+'</small>';b.addEventListener('click',()=>chooseWaveCard(i));host.append(b)});d.showModal();
  }
  function chooseWaveCard(index){if(waveChoiceTaken)return;const effects=['attack','repair','slow'];waveChoiceTaken=true;const effect=effects[index];if(effect==='attack'){waveAttackBoost=1.25;waveAttackAt=wave+1;toast('つぎの波は魚の攻撃力がアップ！')}else if(effect==='repair'){hp=Math.min(5+netLevel*2,hp+2);toast('網を手入れ！元気が2回復！')}else{nextWaveSlowAt=wave+1;toast('潮を味方に！つぎの波のごみがゆっくり！')}const d=$('#waveChoiceDialog');if(d?.open)d.close();$('#missionText').textContent='作戦をえらんだよ。6秒後につぎの波！';updateHUD()}
  function renderStageGrid(){
    const note=$('#stageDialogNote');let modeBar=$('#modeBar');
    if(!modeBar){modeBar=document.createElement('div');modeBar.id='modeBar';modeBar.style.cssText='display:flex;gap:10px;margin:14px 0 18px;';note.after(modeBar)}
    modeBar.innerHTML='';
    let loreButton=$('#seaLoreButton');if(!loreButton){loreButton=document.createElement('button');loreButton.id='seaLoreButton';loreButton.type='button';loreButton.style.cssText='width:100%;min-height:44px;margin:10px 0 2px;border:1px solid #397a89;border-radius:13px;background:#123e51;color:#d9fff5;font-weight:900';loreButton.addEventListener('click',()=>openSeaLore())}loreButton.textContent=`氷見の海図鑑 ${seaLoreUnlocked.length}/64　旅スタンプ ${seaVisitStamps.length}/64`;
    [['ノーマル',false],['ハード'+(hardUnlocked?'':' 🔒'),true]].forEach(([label,isHard])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=isHard&&!hardUnlocked;b.setAttribute('aria-pressed',String(pendingHard===isHard));b.style.cssText=`flex:1;min-height:48px;border-radius:14px;border:1px solid ${pendingHard===isHard?'#7de6d6':'#31536a'};background:${pendingHard===isHard?'linear-gradient(120deg,#75dfd0,#53c5d5)':'#0b2e40'};color:${pendingHard===isHard?'#073446':'#d7edf0'};font-weight:900;opacity:${b.disabled ? .62 : 1};`;b.addEventListener('click',()=>{if(isHard&&!hardUnlocked)return;pendingHard=isHard;renderStageGrid()});modeBar.append(b)});
    let areaGrid=$('#stageAreaGrid');
    if(!areaGrid){areaGrid=document.createElement('div');areaGrid.id='stageAreaGrid';areaGrid.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:10px 0 12px'}
    areaGrid.replaceChildren();
    areaData.forEach((area,areaIndex)=>{
      const first=areaIndex*8,open=first<unlockedStage,b=document.createElement('button');b.type='button';b.disabled=!open;b.setAttribute('aria-pressed',String(Math.floor(pendingStage/8)===areaIndex));
      b.textContent=`エリア${areaIndex+1} ${area.name}`;
      b.style.cssText=`min-height:46px;padding:6px;border:1px solid ${Math.floor(pendingStage/8)===areaIndex?'#ffe08a':'#6cbbc0'};border-radius:11px;background:linear-gradient(0deg,#062b3ad9,#062b3a55),url("${new URL(area.background,document.baseURI).href}") center/cover;color:#f4fff7;font-size:10px;font-weight:900;line-height:1.25;text-shadow:0 1px 4px #00131e;opacity:${open?1:.52};`;
      b.addEventListener('click',()=>{if(!open)return;const firstStage=areaIndex*8,lastOpen=Math.min(firstStage+7,unlockedStage-1);pendingStage=Math.max(firstStage,Math.min(pendingStage,lastOpen));renderStageGrid()});areaGrid.append(b)
    });
    const grid=$('#stageGrid');grid.innerHTML='';
    const selectedArea=Math.floor(pendingStage/8);
    stageMaps.forEach((item,i)=>{
      if(item.areaIndex!==selectedArea)return;
      const unlocked=i<unlockedStage,record=stageStars[(pendingHard?'hard':'normal')+i]||0,button=document.createElement('button');button.type='button';button.className='stage-option';button.disabled=!unlocked;button.classList.toggle('selected',i===pendingStage);
      button.innerHTML=`<b>エリア ${item.areaNumber}・STAGE ${item.localStage+1}</b><span>${unlocked?item.name:'🔒 クリアで解放'}</span><small>${unlocked?`むずかしさ ${'★'.repeat(item.stars)}${pendingHard?' ＋＋':''}${record?'　ベスト '+'★'.repeat(record):''}`:'未解放'}</small>`;
      button.addEventListener('click',()=>{if(!unlocked)return;pendingStage=i;renderStageGrid()});grid.append(button);
    });
    $('#stagePlayBtn').disabled=pendingStage>=unlockedStage;$('#stagePlayBtn').textContent=pendingHard?'ハードでこのステージへ':'このステージへ';
    const stagePlay=$('#stagePlayBtn'),back=$('#stageBackBtn');modeBar.after(stagePlay);stagePlay.after(areaGrid);grid.after(loreButton);loreButton.after(back);
    note.textContent='全8エリア・64ステージを選べるよ。★は網の形・潮流・ごみの波から算出。';
  }
  function openStageDialog(){pendingStage=stageIndex;pendingHard=hardMode;renderStageGrid();$('#stageDialog').showModal()}
  function enterStage(index){
    setStage(index);started=true;paused=false;wave=0;hp=5+netLevel*2;score=0;leakCount=0;waveChoiceTaken=false;waveAttackBoost=1;waveAttackAt=-1;nextWaveSlowAt=-1;enemies=[];towers=[];activeTower=null;shots=[];particles=[];bonusCoins=[];spawnLeft=0;spawnTimer=0;waveLive=false;waveDone=false;waveStartTimer=8;specialReady=true;specialTimer=0;auraEnergy=100;auraActive=false;selectedKind='sardine';player.x=88;player.y=345;
    $('#startScreen').classList.add('hidden');$('#resultScreen').classList.add('hidden');$('#missionText').textContent=`エリア${stage.areaNumber}・ステージ${stage.localStage+1}${hardMode?' HARD':''}：${stage.areaName}を5回のごみの波から守ろう`;
    updateHUD();draw();toast(`エリア${stage.areaNumber}・ステージ${stage.localStage+1}「${stage.name}」へ！`)
  }
  function returnToTitle(){
    hardMode=false;pendingHard=false;setStage(0);started=false;paused=false;wave=0;hp=5;pearls=120;weaponLevel=0;netLevel=0;score=0;enemies=[];towers=[];activeTower=null;shots=[];particles=[];bonusCoins=[];spawnLeft=0;waveLive=false;waveDone=false;specialReady=true;specialTimer=0;auraEnergy=100;auraActive=false;player.x=88;player.y=345;
    $('#resultScreen').classList.add('hidden');$('#startScreen').classList.remove('hidden');$('#missionText').textContent='5回のごみの波から あみをまもろう';updateHUD();draw()
  }
  function routePoint(progress,path=route){
    const segments=[];let total=0;for(let i=0;i<path.length-1;i++){const a=path[i],b=path[i+1],len=Math.hypot(b.x-a.x,b.y-a.y);segments.push({a,b,len,start:total});total+=len}
    let d=Math.max(0,Math.min(1,progress))*total;for(const s of segments){if(d<=s.start+s.len){const u=(d-s.start)/s.len;return{x:s.a.x+(s.b.x-s.a.x)*u,y:s.a.y+(s.b.y-s.a.y)*u}}}return path.at(-1)
  }
  function beginWave(){
    if(!started){openStageDialog();return}
    if(waveLive||wave>=5)return;
    if(wave>0&&!waveChoiceTaken)chooseWaveCard(0);const choiceDialog=$('#waveChoiceDialog');if(choiceDialog?.open)choiceDialog.close();
    waveStartTimer=0;wave++;waveLive=true;waveDone=false;spawnLeft=Math.ceil((6+wave*2+stage.difficulty*1.5)*(hardMode?1.38:1));spawnTimer=.15;if(wave===5){newEnemy(true);if(hardMode)newEnemy(true)}$('#missionText').textContent=`エリア${stage.areaNumber}・STAGE ${stage.localStage+1}${hardMode?' HARD':''}・ウェーブ ${wave}：${hardMode?'二つのルートから':'あと'} ${hardMode?'ごみがせまる！':`あと ${spawnLeft}このごみに注意！`}`;updateHUD();toast(hardMode?`ハード波 ${wave}！複数ルートを警戒！`:`ウェーブ ${wave} がきたよ！`);sfx(540,.16)
  }
  function enterPreparation(){
    if(started)return;
    started=true;waveStartTimer=8;$('#startScreen').classList.add('hidden');updateHUD();toast('8秒後に自動でウェーブ開始！魚を配置してね')
  }
  function toggleAura(){
    if(!started)return;
    if(auraActive){auraActive=false;toast('イワシんはひと休み。元気をためるよ！')}
    else if(auraEnergy>0){auraActive=true;toast('イワシん応援！近くの魚がパワーアップ！')}
    updateHUD();draw()
  }
  function newEnemy(isBoss=false){
    const threat=(stage.threatLevel||0)+wave*.45,types=['can','bottle','bag'];if(hardMode||threat>=1.5)types.push('net');if(hardMode||threat>=3)types.push('driftwood');if(hardMode||threat>=5)types.push('glass');if(hardMode||threat>=7)types.push('tire');if(hardMode||threat>=9)types.push('oil');const kind=isBoss?'boss':types[Math.floor(Math.random()*types.length)];
    const baseHp=kind==='boss'?46+stage.difficulty*15:kind==='oil'?7+wave*1.1:kind==='tire'?6+wave*.8:kind==='glass'?4+wave*.65:kind==='driftwood'?4+wave:kind==='net'?3+wave*.5:kind==='bottle'?2+wave*.4:1.5+wave*.3;const hpv=baseHp*(1+stage.difficulty*.045)*(hardMode?1.85:1);
    const routeIndex=hardMode?Math.floor(Math.random()*routes.length):0,path=routes[routeIndex]||route;
    enemies.push({kind,x:path[0].x,y:path[0].y,p:0,routeIndex,hp:hpv,maxHp:hpv,speed:(isBoss?22+stage.difficulty*2.5:((kind==='bag'?45:kind==='net'?35:kind==='driftwood'?29:kind==='tire'?27:kind==='oil'?24:kind==='glass'?37:38)+wave*2)*(1+stage.difficulty*.018))*(hardMode?1.16:1),wobble:Math.random()*6,hit:0,slowTimer:wave===nextWaveSlowAt?6:0,slowFactor:wave===nextWaveSlowAt ? .62 : 1,freezeTimer:0,shell:kind==='bottle',windupTimer:0,windupDone:false});if(!isBoss&&bonusCoins.length<2&&Math.random()<.14)bonusCoins.push({p:0,routeIndex,life:25,value:20+Math.floor(Math.random()*21),phase:Math.random()*6})
  }
  function addPop(x,y,color,n=7){for(let i=0;i<n;i++)particles.push({x,y,vx:(Math.random()-.5)*140,vy:(Math.random()-.7)*110,r:2+Math.random()*4,life:.5+Math.random()*.35,color})}
  function attackSpecial(){
    if(!started){toast('ぼうえい開始を押してね！');return}
    if(!specialReady){toast(`あと ${Math.ceil(specialTimer)}秒でつかえるよ`);return}
    specialReady=false;specialTimer=13;let count=0;
    for(const e of [...enemies]){if(Math.hypot(e.x-player.x,e.y-player.y)<195){e.hp-=5;addPop(e.x,e.y,'#a7fff0',5);count++;if(e.hp<=0)defeat(e)}}
    if(count===0&&enemies.length){const e=enemies.reduce((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)<Math.hypot(b.x-player.x,b.y-player.y)?a:b);e.hp-=3;addPop(e.x,e.y,'#a7fff0',5);if(e.hp<=0)defeat(e);count=1}
    toast(count?`おそうじアタック！ ${count}このごみにヒット！`:'おそうじアタック！');updateHUD()
  }
  function defeat(enemy){const i=enemies.indexOf(enemy);if(i<0)return;enemies.splice(i,1);if(enemy.kind==='net'&&!enemy.split){for(let n=0;n<2;n++)enemies.push({...enemy,kind:'bag',x:enemy.x+(n?13:-13),y:enemy.y+(n?10:-10),hp:1.2,maxHp:1.2,speed:enemy.speed*1.28,split:true,wobble:Math.random()*6});addPop(enemy.x,enemy.y,'#a9fff0',12);toast('漁網ごみが小さな袋ごみに分かれた！')}pearls+=8+(enemy.kind==='driftwood'?5:0);score+=10;addPop(enemy.x,enemy.y,'#ffe18c',9);updateHUD();sfx(720,.075)}
  function leak(enemy){const i=enemies.indexOf(enemy);if(i<0)return;enemies.splice(i,1);leakCount++;const damage=enemy.kind==='oil'?2:1;hp=Math.max(0,hp-damage);addPop(870,245,'#ff987b',12);toast(enemy.kind==='oil'?'油ごみが網を大きく傷つけた！':'あみから ごみがぬけちゃった！');if(hp<=0)endGame(false);updateHUD()}
  function inIwashinAura(t){return auraActive&&Math.hypot(t.x-player.x,t.y-player.y)<=auraRadius}
  function fireTower(t,target){const d=kindData[t.kind],boosted=inIwashinAura(t),power=t.evolution==='power',swift=t.evolution==='swift',combo=['tuna','yellowtail'].includes(t.kind)&&(target.slowTimer>0||target.freezeTimer>0||target.windupTimer>0),surge=wave===waveAttackAt?waveAttackBoost:1;t.cooldown=d.rate*(power?1.38:swift?.68:1)/(1+weaponLevel*.2)*(boosted?.82:1);let dmg=(d.damage*(power?1.65:swift?.82:1)*(1+weaponLevel*.2)+(t.level-1))*(boosted?1.2:1)*surge*(combo?1.45:1);if(combo)addPop(target.x,target.y,'#c89cff',5);shots.push({x:t.x,y:t.y-6,tx:target.x,ty:target.y,enemy:target,damage:dmg,color:combo?'#c89cff':power?'#ffad4f':swift?'#72f6ff':boosted?'#ffe866':d.color,boosted,combo,kind:t.kind,life:t.kind==='tuna'?.27:.16})}
  function finishWave(){waveLive=false;waveDone=true;auraActive=false;updateHUD();if(wave>=5){endGame(true);return}waveChoiceTaken=false;waveStartTimer=6;$('#missionText').textContent=`ウェーブ ${wave} をクリア！作戦をえらぼう`;openWaveChoices();toast('ウェーブクリア！作戦カードをえらんでね！')}
  function endGame(win){
    waveLive=false;waveDone=false;paused=true;auraActive=false;
    $('#resultFish').src=win?fishImage.src:(sadImage.complete&&sadImage.naturalWidth?sadImage.src:fishImage.src);
    const clearStars=win?(hp/(5+netLevel*2)>=.8&&leakCount===0?3:hp/(5+netLevel*2)>=.45&&leakCount<=2?2:1):0;if(win){unlockedStage=Math.max(unlockedStage,Math.min(totalStages,stageIndex+2));localStorage.setItem('iwashinDefenseUnlocked',String(unlockedStage));unlockSeaLore(stageIndex);const key=(hardMode?'hard':'normal')+stageIndex;stageStars[key]=Math.max(stageStars[key]||0,clearStars);localStorage.setItem('iwashinDefenseStars',JSON.stringify(stageStars));if(!hardMode&&stageIndex===totalStages-1){hardUnlocked=true;localStorage.setItem('iwashinDefenseHardUnlocked','1')}pearls+=40+stageIndex*5}
    let starBadge=$('#resultStars');if(!starBadge){starBadge=document.createElement('p');starBadge.id='resultStars';starBadge.style.cssText='margin:6px 0 10px;color:#ffd978;font-size:22px;font-weight:1000;letter-spacing:.12em';$('#resultTitle').after(starBadge)}starBadge.textContent=win?`評価　${'★'.repeat(clearStars)}${'☆'.repeat(3-clearStars)}`:'';let loreResult=$('#resultLoreBtn');if(!loreResult){loreResult=document.createElement('button');loreResult.id='resultLoreBtn';loreResult.type='button';loreResult.className='result-secondary';loreResult.addEventListener('click',()=>openSeaLore(stageIndex));$('.result-actions').prepend(loreResult)}loreResult.hidden=!win;loreResult.textContent='氷見の海メモを読む　🐟';$('#resultEyebrow').textContent=win?`STAGE ${stageIndex+1} ${hardMode?'HARD ':''}CLEAR!`:'TRY AGAIN';$('#resultTitle').textContent=win?(stageIndex===totalStages-1?(hardMode?'ハード全64ステージ制覇！':hardUnlocked?'ハードモード解放！':'全64ステージ制覇！'):'あみをまもった！'):'あみがやぶれちゃった…';$('#resultText').textContent=win?`「${stage.name}」${hardMode?'ハードで':''}クリア！ ごみ ${score/10}こをかたづけたよ。${stageIndex<seaStories.length?'氷見の海メモを1つ発見！':stage.areaName+'を守ったよ！'} ${!hardMode&&stageIndex===totalStages-1?'ハードモードが解放されたよ！':'ボーナス ✦ '+(40+stageIndex*5)}`:'魚のなかまたちと もう一度チャレンジしよう。';
    $('#nextStageBtn').hidden=!win||stageIndex>=totalStages-1;$('#retryBtn').hidden=false;$('#stageSelectResultBtn').hidden=false;$('#homeBtn').hidden=false;
    const result=$('#resultScreen');result.classList.remove('win','fail');result.classList.add(win?'win':'fail');result.classList.remove('hidden');
  }
  function retryStage(){enterStage(stageIndex)}
  function placeOrSelect(x,y){
    if(!started){return}
    const coinIndex=bonusCoins.findIndex(c=>{const p=routePoint(c.p,routes[c.routeIndex]||route);return Math.hypot(p.x-x,p.y-y)<25});if(coinIndex>=0){const coin=bonusCoins.splice(coinIndex,1)[0];pearls+=coin.value;addPop(x,y,'#ffe866',12);toast(`ボーナスコイン！ ✦ ${coin.value}ポイント！`);updateHUD();sfx(880,.13);return}const hitSlot=slots.findIndex(s=>Math.hypot(s.x-x,s.y-y)<32);
    if(hitSlot>=0){const existing=towers.find(t=>t.slot===hitSlot);if(existing){openTower(existing);return}const d=kindData[selectedKind];if(pearls<d.cost){toast('ポイントがたりないよ');return}pearls-=d.cost;const tower={kind:selectedKind,slot:hitSlot,x:slots[hitSlot].x,y:slots[hitSlot].y,level:1,cooldown:.2};towers.push(tower);activeTower=tower;addPop(slots[hitSlot].x,slots[hitSlot].y,d.color,6);toast(`${d.name} が なかまになった！`);updateHUD();sfx(660,.12);return}
    player.x=Math.max(38,Math.min(W-38,x));player.y=Math.max(65,Math.min(H-55,y));player.blink=.18;return
  }
  function canvasPoint(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}}
  function openTower(t){activeTower=t;const d=kindData[t.kind],refund=Math.floor(d.cost*.45),opts=branchNames[t.kind];$('#towerTitle').textContent=d.name+' Lv.'+t.level;$('#towerDescription').textContent=d.speed+'・射程 '+Math.round(towerRange(t))+'　攻撃力 '+Math.round(d.damage*(1+weaponLevel*.2)+(t.level-1))+'　攻撃間隔 約'+d.rate+'秒。';$('#evolutionChoices').hidden=!opts||!!t.evolution;if(opts){$('#evolutionPathA').textContent=opts[0]+'：攻撃力 +65%、攻撃間隔 +38%';$('#evolutionPathB').textContent=opts[1]+'：攻撃力 -18%、攻撃間隔 -32%';$('#evolutionPathA').disabled=$('#evolutionPathB').disabled=!!t.evolution}$('#towerUpgradeBtn').textContent='強化する　✦ '+(d.upgrade+(t.level-1)*30);$('#towerUpgradeBtn').disabled=pearls<d.upgrade+(t.level-1)*30;$('#towerRemoveBtn').textContent='チームからはずす　返却✦'+refund;$('#towerDialog').showModal()}
  function upgradeTower(){if(!activeTower)return;const d=kindData[activeTower.kind],cost=d.upgrade+(activeTower.level-1)*30;if(pearls<cost){toast('ポイントがたりないよ');return}pearls-=cost;activeTower.level++;activeTower.cooldown=0;addPop(activeTower.x,activeTower.y,'#ffe08a',12);$('#towerDialog').close();toast(`${d.name} が進化した！ Lv.${activeTower.level}`);updateHUD()}
  function upgradeNet(){const cost=45+netLevel*35;if(pearls<cost){toast('ポイントがたりないよ');return}pearls-=cost;netLevel++;hp=Math.min(5+netLevel*2,hp+2);addPop(490,115,'#a7fff0',16);toast('あみが つよくなった！耐久力も回復！');updateHUD()}
  function upgradeWeapon(){const cost=60+weaponLevel*45;if(pearls<cost){toast('ポイントがたりないよ');return}pearls-=cost;weaponLevel++;addPop(490,264,'#ffd477',15);toast(`魚みんなの ぶきがパワーアップ！ Lv.${weaponLevel+1}`);updateHUD()}
  function tick(dt,now){
    if(!paused){
      if(started&&!waveLive&&wave<5&&waveStartTimer>0){waveStartTimer=Math.max(0,waveStartTimer-dt);if(waveStartTimer===0)beginWave()}if(!specialReady){specialTimer=Math.max(0,specialTimer-dt);if(specialTimer===0)specialReady=true}
      const auraWorking=auraActive&&waveLive;
      if(auraWorking){auraEnergy=Math.max(0,auraEnergy-auraDrain*dt);if(auraEnergy===0){auraActive=false;toast('元気を使い切ったよ。休むと回復するよ！')}}
      else if(!auraActive||!waveLive)auraEnergy=Math.min(100,auraEnergy+auraRecover*dt);
      if(waveLive){for(const coin of bonusCoins){coin.p+=dt*.045;coin.life-=dt}bonusCoins=bonusCoins.filter(c=>c.life>0&&c.p<1);spawnTimer-=dt;if(spawnLeft>0&&spawnTimer<=0){newEnemy();spawnLeft--;spawnTimer=Math.max(.32,(1.15-wave*.08)*(hardMode?.72:1))}
        for(const e of [...enemies]){e.wobble+=dt*4;e.slowTimer=Math.max(0,(e.slowTimer||0)-dt);e.freezeTimer=Math.max(0,(e.freezeTimer||0)-dt);let windup=e.windupTimer>0;if(e.kind==='boss'&&!e.windupDone&&e.p>=.46){e.windupDone=true;e.windupTimer=1.5;windup=true;addPop(e.x,e.y,'#ffad69',18);toast('中ボスが大波をためている！今が攻撃チャンス！')}if(windup)e.windupTimer=Math.max(0,e.windupTimer-dt);else e.p+=e.speed*dt/1030*(e.freezeTimer>0?0:e.slowTimer>0?e.slowFactor:1)*(stage.gimmick&&Math.hypot(e.x-stage.gimmick.x,e.y-stage.gimmick.y)<stage.gimmick.r?(stage.gimmick.type==='kelp'?.62:stage.gimmick.type==='cold'?.82:stage.gimmick.type==='reef'?.9:1.42):1);const p=routePoint(e.p,routes[e.routeIndex]||route);e.x=p.x;e.y=p.y;if(e.p>=1)leak(e)}
        for(const t of towers){if(t.kind==='jelly'){const range=towerRange(t);for(const e of enemies){if(Math.hypot(e.x-t.x,e.y-t.y)<range){e.slowTimer=.16;e.slowFactor=.65}}}else if(t.kind==='squid'){t.cooldown-=dt;if(t.cooldown<=0){let hit=0;for(const e of enemies){if(Math.hypot(e.x-t.x,e.y-t.y)<towerRange(t)){e.slowTimer=1.6+(t.level-1)*.2;e.slowFactor=.45;hit++;addPop(e.x,e.y,'#b9f7ff',3)}}t.cooldown=kindData.squid.rate;if(hit)toast('イカの墨！敵の群れがスローダウン！')}}else if(t.kind==='octopus'){t.cooldown-=dt;if(t.cooldown<=0){const target=enemies.filter(e=>Math.hypot(e.x-t.x,e.y-t.y)<towerRange(t)).sort((a,b)=>b.p-a.p)[0];t.cooldown=kindData.octopus.rate;if(target){target.freezeTimer=1.1+(t.level-1)*.15;addPop(target.x,target.y,'#ff9eaf',12);toast('タコの足！敵を足止め！')}}}}for(const t of towers){const d=kindData[t.kind];if(d.support)continue;t.cooldown-=dt;const range=towerRange(t);if(t.cooldown<=0){let target=null,most=-1;for(const e of enemies){const dist=Math.hypot(e.x-t.x,e.y-t.y);if(dist<range&&e.p>most){most=e.p;target=e}}if(target)fireTower(t,target)}}
        for(const s of [...shots]){s.life-=dt;if(s.life<=0){if(s.enemy&&enemies.includes(s.enemy)){let hitDamage=s.damage;if(s.enemy.kind==='bottle'&&s.enemy.shell){s.enemy.shell=false;hitDamage*=.45;addPop(s.tx,s.ty,'#eaffc9',10);toast('ペットボトルのかたい殻！次の攻撃から弱くなるよ')}if(s.enemy.kind==='tire')hitDamage*=.72;s.enemy.hp-=hitDamage;s.enemy.hit=.12;if(s.enemy.hp<=0)defeat(s.enemy);if(s.kind==='mackerel'){addPop(s.tx,s.ty,'#71f1cd',8);for(const e of [...enemies])if(e!==s.enemy&&Math.hypot(e.x-s.tx,e.y-s.ty)<48){e.hp-=1.2;if(e.hp<=0)defeat(e)}}else if(s.kind==='tuna')addPop(s.tx,s.ty,'#fb6c9a',16);else if(s.kind==='yellowtail')addPop(s.tx,s.ty,'#ffad69',11)}shots.splice(shots.indexOf(s),1)}}
        if(spawnLeft===0&&enemies.length===0)finishWave();
      }
      for(const p of [...particles]){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=36*dt;if(p.life<=0)particles.splice(particles.indexOf(p),1)}
    }
    draw();hudAccumulator+=dt;if(hudAccumulator>=.1){updateHUD();hudAccumulator=0}requestAnimationFrame(loop)
  }
  function loop(now){if(!lastTime)lastTime=now;let dt=Math.min(.05,(now-lastTime)/1000);lastTime=now;tick(dt,now)}

  canvas.addEventListener('pointerdown',e=>{e.preventDefault();const p=canvasPoint(e);placeOrSelect(p.x,p.y)});
  $('#fishCards').addEventListener('click',e=>{const card=e.target.closest('.fish-card');if(!card)return;selectedKind=card.dataset.kind;updateHUD();if(!started)toast(`${kindData[selectedKind].name} を配置できるよ`)});
  $('#startBtn').addEventListener('click',openStageDialog);
  $('#waveBtn').addEventListener('click',beginWave);$('#cleanBtn').addEventListener('click',attackSpecial);
  $('#auraBtn').addEventListener('click',toggleAura);
  $('#netUpgrade').addEventListener('click',upgradeNet);$('#weaponUpgrade').addEventListener('click',upgradeWeapon);
  $('#towerUpgradeBtn').addEventListener('click',upgradeTower);
  $('#towerRemoveBtn').addEventListener('click',()=>{if(activeTower){const d=kindData[activeTower.kind],refund=Math.floor(d.cost*.45);if(!confirm(`チームからはずしますか？ ${refund}ポイントが戻ります。強化に使ったポイントは戻りません。`))return;pearls+=refund;towers=towers.filter(t=>t!==activeTower);activeTower=null;$('#towerDialog').close();updateHUD();toast(`${d.name}をはずしました。✦${refund}ポイント返却`)}});
  $('#nextStageBtn').addEventListener('click',()=>{if(stageIndex<totalStages-1)enterStage(stageIndex+1)});
  $('#stageSelectResultBtn').addEventListener('click',openStageDialog);
  $('#homeBtn').addEventListener('click',returnToTitle);$('#retryBtn').addEventListener('click',retryStage);
  $('#stageMenuBtn').addEventListener('click',()=>{if(waveLive){toast('ウェーブが終わってからステージをえらんでね');return}openStageDialog()});
  $('#stagePlayBtn').addEventListener('click',()=>{const chosen=pendingStage;hardMode=pendingHard;$('#stageDialog').close();enterStage(chosen)});
  $('#stageBackBtn').addEventListener('click',()=>$('#stageDialog').close());
  $('#helpBtn').addEventListener('click',()=>$('#helpDialog').showModal());
  $('#pauseBtn').addEventListener('click',()=>{if(!started){$('#helpDialog').showModal();return}paused=true;$('#pauseDialog').showModal()});
  $('#resumeBtn').addEventListener('click',()=>{paused=false;$('#pauseDialog').close()});
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d&&d.id!=='pauseDialog')d.close()}));
  function sfx(freq,duration=.1){if(muted||!audioCtx)return;const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(.0001,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.045,audioCtx.currentTime+.015);gain.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+duration);osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+duration+.02)}
  $('#soundBtn').addEventListener('click',()=>{muted=!muted;$('#soundBtn').textContent=muted?'♫':'♪';$('#soundBtn').setAttribute('aria-label',muted?'音をオンにする':'音をオフにする');if(!muted){audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();audioCtx.resume?.();toast('効果音をオンにしたよ');sfx(660,.14)}else toast('音をオフにしたよ')});
  window.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();attackSpecial()}if(e.code==='Escape'){if($('#towerDialog').open)$('#towerDialog').close();else if($('#helpDialog').open)$('#helpDialog').close();else if(started&&!paused){paused=true;$('#pauseDialog').showModal()}}});
  window.addEventListener('resize',resize);window.addEventListener('orientationchange',()=>setTimeout(resize,100));
  setStage(0);updateHUD();resize();requestAnimationFrame(loop);
})();


