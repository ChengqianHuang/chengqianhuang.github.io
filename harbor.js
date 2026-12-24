// The skyline is a static bitmap. Only the small rider canvas needs animation.
export function initHarbor(nav) {
  const sky = document.querySelector('.sky canvas');
  const rider = document.querySelector('.rider');
  const sprite = rider.querySelector('canvas');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (!sky.getContext('2d') || !sprite.getContext('2d')) return () => {};
  let dark, current = .5, target = .5, face = 1, spin = 0;
  let animation, prev = 0;

  let paintedWidth, paintedHeight;
  function harbor() {
    paintedWidth = sky.clientWidth;
    paintedHeight = sky.clientHeight;
    const pixelSize = paintedWidth > 640 ? 1.85 : 1.45;
    const width = sky.width = Math.round(paintedWidth / pixelSize);
    const height = sky.height = Math.round(paintedHeight / pixelSize);
    if (!width || !height) return;
    const ctx = sky.getContext('2d');
    const shore = Math.round(height * .745);
    const scale = Math.min(width / 480, 1);
    let seed = 2281;
    const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle=color;
      ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
    };
    const skyColors = dark ?
      ['#0c1119','#101c2a','#192d43','#355369','#9e7b71','#273e52','#122737','#0c1119'] :
      ['#f7f8f5','#edf5f7','#d3edf2','#b9dfe9','#ffe2bb','#b4d4dd','#d4e8e9','#f7f8f5'];
    const gradient = ctx.createLinearGradient(0,0,0,height);
    [0,.21,.44,.61,.739,.75,.91,1].forEach((offset,i) => gradient.addColorStop(offset,skyColors[i]));
    rect(0,0,width,height,gradient);
    const moonX=Math.round(width*.345), moonY=Math.round(height*.36);
    const moonR=width < 370 ? 6 : 8;
    const halo=ctx.createRadialGradient(moonX,moonY,moonR,moonX,moonY,moonR*5);
    halo.addColorStop(0,dark?'#f4d9a21f':'#fff7c480');
    halo.addColorStop(1,'#ffefb600');
    rect(moonX-moonR*5,moonY-moonR*5,moonR*10,moonR*10,halo);
    for(let y=-moonR;y<=moonR;y++){
      for(let x=-moonR;x<=moonR;x++){
        if(x*x+y*y<=moonR*moonR && (!dark || (x-3)**2+(y+2)**2>moonR*moonR)) rect(moonX+x,moonY+y,1,1,dark?'#ffe1aa':'#ffbd62');
      }
    }
    for(let i=0;i<width*.21;i++){
      const x=random()*width, y=(.06+random()*.48)*height;
      const size=random();
      if(!dark || Math.hypot(x-moonX,y-moonY)<moonR*2)continue;
      rect(x,y,1,1,size<.74?'#a6ccec55':'#eee7cbad');
      if(size>.966) {
        rect(x-1,y,3,1,'#fff5d79c');
        rect(x,y-1,1,3,'#fff5d79c');
      }
    }
    for(const [cx,cy,length] of [[.05,.45,.17],[.24,.57,.1],[.62,.41,.13],[.84,.51,.22],[.96,.35,.12],[.39,.61,.14]]) {
      for(let i=0;i<9;i++){
        const dx=random()-.5;
        rect((cx+dx*length)*width,cy*height-Math.max(0,5-Math.abs(dx)*10)*random(),width*length*(.15+random()*.58),i%3?1:2,dark?'#f5c8b510':'#ffffff57');
      }
    }
    for (const [x,y] of [[.57,.44],[.59,.406],[.615,.457]]) {
      const color=dark?'#7994a8':'#6d8e9c';
      rect(width*x,height*y,2,1,color);
      rect(width*x+2,height*y+1,1,1,color);
      rect(width*x+3,height*y,2,1,color);
    }
    for(let layer=0;layer<2;layer++){
      for(let x=0;x<width;x++){
        const u=x/width;
        const top = shore-(.066+.09*Math.abs(2*u-1)+Math.sin(16*u+layer*2.6)*.038+Math.sin(41*u+layer)*.018+Math.sin(108*u)*.008-layer*.047)*height;
        rect(x,top,1,shore-top,dark?['#384d60','#2c4155'][layer]:['#aac9d2','#94b8c4'][layer]);
      }
    }
    const lamps=dark?['#ffc183','#e8c389','#7f9ebc','#8eb8c3','#699ab1']:['#ffe3ac','#fff5cc','#a0c5cf','#d2eaed','#93b2bf'];
    function windows(x,y,w,h,spacing,weight) {
      for(let row=y+2;row<y+h-1;row+=spacing){
        for(let col=x+1;col<x+w-1;col+=3){
          if(random()>weight) continue;
          ctx.globalAlpha=.34+random()*.56;
          rect(col,row,random()>.68?2:1,1,lamps[Math.floor(random()*lamps.length)]);
        }
      }
      ctx.globalAlpha=1;
    }
    function blocks(start,end,near) {
      for(let x=start;x<end;){
        const w=Math.ceil((near?5:3)+random()*(near?11:7)*scale);
        const bend=Math.pow(Math.abs(x/width-.49)*1.93,.76);
        const h=Math.round((.034+random()*(.038+bend*.17)) * height * (near ? .81 : 1));
        const y=shore-h;
        const colors=dark?(near?['#14293a','#1a2e40','#102333']:['#2b4255','#1e364b','#263d50']):(near?['#658d9f','#749da9','#7796a5']:['#86aebd','#8aafba','#99b9c6']);
        const c=colors[Math.floor(random()*colors.length)];
        rect(x,y,w,h,c);
        if(random()>.44)rect(x+1,y-2,w*.55,3,c);
        rect(x,y,1,h,'#cfecff1a');
        windows(x,y,w,h,3,near ? .45 : .29);
        x+=w+Math.floor(random()*3);
      }
    }
    blocks(0,width,false);
    function tower(fraction,ratio,style) {
      const x=Math.round(width*fraction), h=Math.round(height*ratio), y=shore-h;
      const w=Math.round((style==='peak'?10:8)*(.58+.42*scale));
      const line=dark?'#7393a3':'#d1ecee';
      for(let dy=0;dy<h;dy++){
        const t=dy/h;
        let size=w;
        if(style==='peak')size=Math.max(1,Math.round(w*(t<.18?t*3:.54+t*.48)));
        if(style==='bamboo')size=Math.max(1,Math.round(w*Math.sqrt(Math.min(1,t*2.1))*(1.16-t*.14)));
        if(style==='steps')size=Math.round(w*(t < .1 ? .56 : t < .4 ? .75 : 1));
        rect(x-size,y+dy,size*2+1,1,dark?'#152b3d':'#7398a9');
        rect(x-size,y+dy,Math.max(1,size*.75),1,dark?'#223e55':'#88b1c3');
        rect(x+size,y+dy,1,1,dark?'#385a72':'#638c9b');
        if(style==='peak'||style==='bamboo')rect(x-size,y+dy,1,1,line);
        if(style==='peak')rect(x+size*.45,y+dy,1,1,dark?'#7194a2':'#b7d2dc');
        if(dy%3===0){
          for(let dx=-size+2;dx<size-1;dx+=3){
            if(random()>.24)rect(x+dx,y+dy,1,1,random()<.24?'#f0bc7db0':line+'88');
          }
        }
        if(style==='bamboo' && dy%7===1)rect(x-size,y+dy,size*2,1,line+'55');
      }
      if(style==='steps')rect(x-1,y-4,1,5,line);
      if(style==='peak')rect(x,y-3,1,4,line);
      rect(x,y-(style==='steps'?5:3),1,1,'#fb916f');
    }
    tower(.092,.298,'steps');tower(.172,.403,'bamboo');tower(.24,.256,'steps');
    tower(.743,.284,'steps');tower(.81,.543,'peak');tower(.895,.352,'steps');tower(.948,.256,'bamboo');
    blocks(-4,width,true);
    rect(0,shore,width,2,dark?'#0c2331':'#7097a3');
    for(let x=0;x<width;x+=2+random()*4){
      rect(x,shore-1,2,1,random()<.45?'#f4bc7b':'#ecce9c77');
    }
    // Distort a sample of the skyline to form broken reflections in the water.
    const city = ctx.getImageData(0,0,width,shore);
    for(let y=shore+2;y<height-2;y++){
      const dy=y-shore;
      for(let x=0;x<width;x+=Math.ceil(1+random()*3)){
        const source = (Math.max(0,shore-Math.round(dy*1.65))*width+Math.max(0,Math.min(width-1,Math.round(x+random()*6-3))))*4;
        const rgb=city.data;
        ctx.fillStyle='rgb('+rgb[source]+','+rgb[source+1]+','+rgb[source+2]+')';
        ctx.globalAlpha=(1-dy/(height-shore))*(.37+random()*.53);
        ctx.fillRect(x,y,Math.ceil(1+random()*6),1);
      }
    }
    ctx.globalAlpha=1;
    for(let i=0;i<width*.65;i++){
      const y=shore+3+random()*(height-shore-6);
      rect(random()*width,y,1+random()*7,1,dark?'#8bcdff21':'#fbffff55');
    }
    for(const u of [.093,.167,.245,.611,.73,.815,.941]){
      for(let i=0;i<9;i++)rect(u*width+(random()-.5)*9,shore+random()*21,random()*4,1,dark?'#f8bf7877':'#ffedbcac');
    }
  }
  function drawRider(moving) {
    const ctx=sprite.getContext('2d');
    ctx.clearRect(0,0,66,54);
    ctx.save();
    if(face<0) {ctx.translate(66,0);ctx.scale(-1,1)}
    const ink='#11212e', pearl='#fff9e2', ice='#bed7df', shade='#799eae';
    const amber='#ffa749', red='#ec6544', edge=dark?'#b2ced0':'#354c58';
    function dot(x,y,color,w=1,h=1) {
      ctx.fillStyle=color;
      ctx.fillRect(Math.round(x),Math.round(y),w,h);
    }
    function line(x,y,endX,endY,c,size=1) {
      const n=Math.max(1,Math.round(Math.max(Math.abs(x-endX),Math.abs(y-endY))));
      for(let i=0;i<=n;i++)dot(x+(endX-x)*i/n,y+(endY-y)*i/n,c,size,size);
    }
    function ring(cx,cy,r,c) {
      for(let i=0;i<78;i++)dot(cx+r*Math.cos(i*.081),cy+r*Math.sin(i*.081),c);
    }
    function shape(points,color) {
      const ys=points.map(point=>point[1]);
      for(let y=Math.min(...ys);y<=Math.max(...ys);y++){
        const intersections=[];
        for(let i=0;i<points.length;i++){
          const [ax,ay]=points[i], [bx,by]=points[(i+1)%points.length];
          if((ay<=y && by>y) || (by<=y && ay>y))intersections.push(ax+(bx-ax)*(y-ay)/(by-ay));
        }
        intersections.sort((a,b)=>a-b);
        for(let i=0;i<intersections.length-1;i+=2){
          dot(intersections[i],y,color,Math.round(intersections[i+1])-Math.round(intersections[i])+1);
        }
      }
    }
    const wheelY=43;
    for(const cx of [16,49]){
      ring(cx,wheelY,10.2,ink);
      ring(cx,wheelY,9.3,edge);
      ring(cx,wheelY,8.3,ink);
      for(let i=0;i<6;i++){
        const angle=spin+i*Math.PI/3;
        line(cx,wheelY,cx+7.4*Math.cos(angle),wheelY+7.4*Math.sin(angle),dark?'#6c8796':'#9aafb4');
      }
      dot(cx-1,wheelY-1,'#ffcb77',3,3);
    }
    const pedalX=31+4*Math.cos(spin),pedalY=42+4*Math.sin(spin);
    line(25,29,32,34,'#b76330',2);
    line(32,34,62-pedalX,84-pedalY,'#b76330',2);
    for(const [ax,ay,bx,by] of [[16,43,25,30],[16,43,31,42],[25,30,31,42],[31,42,43,30],[25,30,43,30],[43,30,49,43]]){
      line(ax,ay,bx,by,ink,2);
      line(ax,ay,bx,by,red);
    }
    line(25,29,23,26,ink,2);
    dot(19,26,ink,9,2);
    line(43,30,42,25,edge,2);
    line(41,24,46,24,ink,2);
    ring(31,42,2,'#ffdb95');
    line(31,42,pedalX,pedalY,edge);
    line(26,27,34,32,ink,3);
    line(26,27,34,32,amber,2);
    line(34,32,pedalX,pedalY-1,ink,3);
    line(34,32,pedalX,pedalY-1,amber,2);
    line(pedalX,pedalY-1,pedalX+4,pedalY-1,'#f18a30',2);
    dot(pedalX-1,pedalY+1,ink,6,1);
    const lift=moving?Math.round(Math.sin(spin*2)*.65):0;
    ctx.translate(0,lift);
    shape([[6,15],[16,18],[24,14],[30,14],[31,7],[28,4],[32,4],[30,1],[35,3],[39,2],[44,3],[47,6],[47,11],[43,14],[38,15],[37,22],[33,27],[23,29],[15,26],[9,22],[12,21]],ink);
    shape([[9,17],[16,19],[24,15],[31,15],[32,7],[30,5],[34,5],[33,3],[36,4],[39,3],[43,4],[46,7],[46,11],[42,13],[37,14],[36,22],[32,26],[23,28],[15,25],[12,23],[16,23]],pearl);
    shape([[11,20],[20,23],[32,19],[34,23],[30,26],[23,28],[15,25],[12,23],[16,23]],ice);
    dot(40,7,ink,2,2);dot(39,7,ink);dot(40,6,ink);
    dot(39,10,'#f69b6e',3,1);
    shape([[44,7],[56,9],[63,11],[64,13],[62,15],[59,14],[54,18],[48,18],[44,15],[42,11]],ink);
    shape([[44,8],[55,10],[62,11],[63,14],[60,13],[53,17],[49,17],[44,14],[43,10]],amber);
    line(44,9,61,12,'#ffdf83');
    line(44,11,60,13,'#a7552b');
    line(47,14,52,16,'#e78637');
    dot(45,9,'#ad6238',2,1);
    const flutter = moving?Math.round(Math.sin(spin*1.5)*1.5):0;
    shape([[34,14],[28,12],[24,9+flutter],[19,9+flutter],[14,7],[16,11],[14,13],[21,13+flutter],[26,12+flutter],[31,16]],'#c23e2d');
    line(16,9,24,10+flutter,'#ff875b',2);
    line(24,10+flutter,31,14,red,2);
    line(30,13,36,15,red,2);
    dot(31,13,'#ffb471',2,2);
    shape([[17,19],[22,16],[28,16],[34,19],[42,22],[44,25],[38,25],[30,23],[23,25],[17,23],[14,21]],ink);
    shape([[17,20],[22,17],[28,17],[34,20],[42,23],[42,24],[38,24],[29,22],[23,24],[17,22]],pearl);
    line(18,21,22,22,shade);line(22,22,28,21,ice);line(28,21,33,22,ice);
    dot(37,23,ice,4,1);
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min(38, prev ? now - prev : 16);
    const diff = target - current;
    const stop = Math.abs(diff) < .0009 || reduce.matches;
    const step = stop ? diff : diff * (1 - Math.exp(-dt / 87));
    current += step;
    if (Math.abs(diff) > .01) face = Math.sign(diff);
    spin += Math.abs(step) * sky.clientWidth / (sprite.clientWidth * 9.3 / 66);
    if (stop && (target < .15 || target > .85)) face = target > .85 ? -1 : 1;
    rider.style.left = (current * 100) + '%';
    drawRider(!stop);
    prev = stop ? 0 : now;
    animation = stop ? null : requestAnimationFrame(frame);
  }

  // Track the label centre as the navigation shrinks or the viewport changes.
  let destination;
  function ride(tab) {
    destination = tab;
    const label = tab?.getBoundingClientRect();
    const bounds = sky.getBoundingClientRect();
    target = label ? (label.left + label.width / 2 - bounds.left) / bounds.width : .5;
    if (!animation) animation = requestAnimationFrame(frame);
  }

  function paint() {
    dark = document.documentElement.dataset.theme === 'dark';
    harbor();
    drawRider(false);
  }

  paint();
  document.addEventListener('themechange', paint);
  const align = () => ride(destination);
  nav.addEventListener('transitionend', event => {
    if (event.propertyName === 'font-size') align();
  });
  function resize() {
    if (sky.clientWidth !== paintedWidth || sky.clientHeight !== paintedHeight) harbor();
    align();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(sky);
  else window.addEventListener('resize', resize);
  return ride;
}
