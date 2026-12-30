// A low-resolution painted landscape. All geometry snaps to the same pixel grid.
window.Scene = (() => {
  const layer = () => Object.assign(document.createElement('canvas'), {width:480,height:240});
  const sky = layer(), frame = layer();
  let c = sky.getContext('2d'), seed = 41;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const box = (color,x,y,w,h) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  };
  function poly(color,...p) {
    const ys = p.filter((_,i)=>i%2);
    for(let y=Math.min(...ys); y<Math.max(...ys); y++) {
      const hits=[];
      for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
        const a=p[i+1], b=p[j+1];
        if((a>y)!==(b>y)) hits.push(Math.round(p[i]+(y-a)*(p[j]-p[i])/(b-a)));
      }
      hits.sort((a,b)=>a-b);
      for(let i=0;i<hits.length;i+=2) box(color,hits[i],y,hits[i+1]-hits[i],1);
    }
  }
  function disc(color,x,y,r){
    for(let i=-r;i<=r;i++){
      const half=Math.round(Math.sqrt(r*r-i*i));
      box(color,x-half,y+i,half*2,1);
    }
  }
  const gradient=c.createLinearGradient(0,0,0,178);
  ['#342068','#83419d','#e8608b','#ff9761','#ffce78'].forEach((v,i)=>gradient.addColorStop(i/4,v));
  box(gradient,0,0,480,240);
  for(let i=0;i<110;i++) box('#ffdab887',random()*480,random()*78,1,1);
  for(const r of [84,73,64]) disc('#ffb26126',348,104,r);
  disc('#fff29f',348,104,56);
  for(let i=0;i<6;i++) box('#ffbe73',292,115+i*7,112,1+i*.55);
  function cloud(x,y,w,tint,light){
    for(let i=0;i<w;i++){
      const h=Math.round((Math.sin(i*.17)*.18+Math.sin(i*.39)*.08+.62)*Math.sin(i*Math.PI/w)*w/10);
      box(tint,x+i,y-h,1,h);
      box(light,x+i,y-h,1,1);
    }
    box(light,x-7,y+2,w*.66,1);
    box(tint,x+w*.55,y+4,w*.6,1);
  }
  for(const [x,y,w] of [[-24,54,105],[181,58,88],[253,87,60],[380,65,126],[411,91,78],[127,108,116],[-45,98,114],[207,124,120],[375,126,112]])
    cloud(x,y,w,'#ae43876b','#ffb288b0');
  function pine(x,y,h,color){
    box(color,x-1,y-h,2,h);
    for(let i=0;i<5;i++){
      const r=h*(.06+i*.033), b=y-h+i*h*.15;
      poly(color,x,Math.round(b),x+r,Math.round(b+h*.31),x,Math.round(b+h*.27),x-r,Math.round(b+h*.31));
    }
  }
  function ridge(base,amp,color,trees){
    let noise=0;
    for(let x=0;x<480;x++){
      noise=noise*.92+random()*3-1.5;
      const y=base+amp*(Math.sin(x*.029+base)+.4*Math.cos(x*.084)+.19*Math.sin(x*.14))+noise;
      box(color,x,y,1,240-y);
      if(trees && random()<.23) pine(x,y+2,4+random()*trees,color);
    }
  }
  const horizon=layer(), hills=layer(), forest=layer();
  horizon.getContext('2d').drawImage(sky,0,0);
  c=hills.getContext('2d');
  ridge(146,13,'#cb5274',0);
  ridge(160,14,'#963f79',6);
  function tower(x,y,w,h){
    const col='#69346c';
    box(col,x,y,w,h);
    poly(col,x-2,y,x+w/2,y-w*2,x+w+2,y);
    box(col,x+w/2,y-w*2-5,1,8);
    box('#a03361',x+w/2,y-w*2-5,7,2);
    for(let i=0;i<3;i++)box('#ffb361',x+2,y+3+i*6,1,3);
  }
  tower(240,141,6,32); tower(248,129,9,44); tower(259,138,5,35);
  box('#69346c',239,150,26,24);
  poly('#69346c',202,188,238,154,265,154,290,185,335,239,164,239);
  c=forest.getContext('2d');
  ridge(180,14,'#61316a',12);
  ridge(208,12,'#372253',23);
  c=sky.getContext('2d');
  c.drawImage(hills,0,0);
  c.drawImage(forest,0,0);
  ridge(231,9,'#211738',27);
  for(const x of [1,14,27,43,449,461,474,480]) pine(x,239,45+Math.abs(240-x)*.12+random()*65,'#1b1433');
  const ink='#24132c', red='#ef4436', sun='#ff843b', dark='#a32243', gold='#ffbd49', cream='#fff0aa';
  // Basalt ledge and the last edge of sunlight on the grass.
  poly('#19132b',279,186,457,184,480,212,480,240,329,240,318,224,305,220,300,206,281,201);
  for(let x=282;x<466;x+=8){
    const y=185+Math.floor(random()*4);
    box('#432044',x,y,8,9+random()*9);
    box('#742944',x,y,4,5+random()*5);
    box('#ce4243',x,y-2,8,4+random()*3);
    box('#ff9743',x,y-3,8,2);
    for(let j=0;j<4;j++) box('#ea5540',x+random()*8,y-3-random()*4,1,5);
  }
  for(let i=0;i<78;i++)box('#382043',326+random()*120,204+random()*36,2+random()*6,2);
  function dragon(t,running=false){
    const rise=running?Math.round(Math.sin(t*26)*4):Math.round(Math.sin(t*2.4)*1.5);
    // Tail with a flickering ember
    poly(ink,362,139,389,158,410,162,425,157,433,140,436,127,443,141,442,158,432,172,415,179,375,179,357,167);
    poly(dark,370,148,409,165,428,159,437,136,439,154,430,168,413,176,375,174);
    poly(red,381,157,411,165,427,159,436,141,434,158,420,168,401,170);
    poly(gold,390,176,422,171,436,161,426,172,414,176);
    poly('#ff4a28',438,144,426,133,426,122,432,127,428,107,441,118,444,99+rise*3,453,119,453,133);
    poly('#ffb128',438,144,430,131,435,134,433,118,443,126,446,112+rise,449,131);
    poly('#fff697',438,142,435,130,440,134,445,124,445,136);
    c.save(); c.translate(0,rise);
    // Swept wing, gold membrane and crimson spars
    poly(ink,344,136,367,91,393,71,429,64,412,86,401,107,410,124,390,120,378,127,368,148);
    poly(red,349,137,370,93,394,74,422,68,403,90,380,118,367,143);
    poly(sun,370,95,395,74,421,68,396,78);
    poly(dark,357,137,383,98,413,77,397,106,404,120,390,116,374,125,366,143);
    poly(gold,368,119,386,96,406,82,392,102,385,115,385,105);
    poly(sun,390,113,396,100,395,111,400,117);
    // Back spines and body
    poly(ink,308,124,347,102,369,114,364,123,383,122,378,132,394,135,388,143,401,149,392,156,394,171,382,181,320,181,305,166,301,147);
    poly(gold,352,116,365,116,359,124,378,125,372,134,389,137,381,144,395,150,383,154);
    poly(dark,310,126,344,113,365,130,382,147,389,163,380,178,320,178,305,158);
    poly(red,309,126,341,116,359,129,376,147,347,166,311,164);
    poly(gold,312,128,341,131,329,141,328,154,343,177,321,177,306,162,304,143);
    poly(cream,315,130,322,135,311,148,313,164,306,157,306,143);
    for(let j=0;j<3;j++)box('#de6939',311+j*2,145+j*9,17,2);
    // Large horned head, far horn and near horn
    poly(ink,297,94,296,65,310,78,317,62,329,75,355,67,349,82,370,76,360,95,374,96,360,108,358,125,343,137,321,141,291,139,275,130,271,116,276,104,290,102);
    poly(gold,301,85,299,72,313,84,318,68,327,80,348,72,339,92);
    poly(dark,292,106,302,87,327,79,346,88,364,82,351,98,366,99,355,107,354,122,340,135,309,138,284,130);
    poly(red,278,107,293,105,299,90,311,83,332,83,345,96,345,118,330,130,295,133,278,126,275,115);
    poly(sun,276,114,278,107,293,105,299,90,311,83,332,83,316,88,305,94,297,110);
    poly(ink,329,91,343,78,355,74,374,56,370,77,358,91,338,100);
    poly(gold,333,91,346,81,357,77,370,64,365,78,356,88,339,97);
    poly(cream,334,91,359,76,370,64,361,79,337,94);
    poly(ink,277,122,302,124,324,118,315,130,301,135,286,132);
    poly(cream,282,128,299,131,319,125,314,133,304,136,292,136);
    poly(cream,289,124,295,124,292,130);
    box(ink,282,113,4,4); box('#ffbe58',280,110,6,2);
    const blink=t%4<.14;
    if(!blink){
      poly(ink,304,98,313,93,326,94,332,102,330,113,323,118,311,117,304,111);
      box(cream,307,100,20,12); box(cream,311,97,13,18);
      box(ink,308,99,13,15); box('#781f3c',311,110,8,4);
      box('#fff',315,99,5,5);box('#fff',310,107,2,2);
    } else box(ink,305,108,23,3);
    box(sun,330,115,5,3);box(sun,337,111,4,3);
    // Forearm
    poly(ink,346,138,350,151,332,161,318,157,318,149,331,146,337,139);
    poly(red,343,137,347,150,334,157,322,154,330,149);
    box(cream,320,149,4,5);box(gold,326,153,4,4);
    c.restore();
    for(const x of [315,354]){
      c.save();
      if(running){
        const phase=t*13+(x===315?0:Math.PI);
        c.translate(Math.sin(phase)*16,Math.min(0,Math.cos(phase)*14));
      }
      poly(ink,x,171,x+6,160,x+22,153,x+31,161,x+28,184,x-9,184,x-9,176);
      poly(dark,x-6,181,x+1,174,x+8,161,x+21,157,x+27,163,x+25,181);
      poly(red,x,176,x+8,162,x+20,158,x+24,163,x+17,175);
      for(let i=0;i<3;i++)poly(i?gold:cream,x-6+i*8,181,x+i*8,175,x+1+i*8,181);
      c.restore();
    }
  }
  const letters={
    D:'7c6663636363667c',R:'7e6363637e6c6663',A:'1c3663637f636363',
    G:'3e6360606f63633e',O:'3e6363636363633e',N:'6373737b6f676763',U:'636363636363633e'
  };
  function word(text,x,y,s,colors){
    function pixels(dx,dy,pad,color){
      [...text].forEach((letter,i)=>{
        letters[letter].match(/../g).forEach((row,j)=>{
          for(let k=0;k<7;k++)if(parseInt(row,16)&(64>>k))
            box(color||colors[j],x+(i*8+k)*s+dx-pad,y+j*s+dy-pad,s+pad*2,s+pad*2);
        });
      });
    }
    pixels(0,5,3,ink);pixels(0,0,3,ink);pixels(0,4,0,'#922944');pixels(0,2,0,'#d7643b');pixels(0,0,0);
  }
  const portrait=Object.assign(layer(),{width:260,height:328});
  const pc=portrait.getContext('2d');
  const twilight=pc.createLinearGradient(0,0,0,88);
  twilight.addColorStop(0,'#180e3c');
  twilight.addColorStop(1,'#342068');
  pc.fillStyle=twilight;
  pc.fillRect(0,0,260,88);
  pc.fillStyle='#ffdab887';
  for(let i=0;i<56;i++)pc.fillRect(Math.floor(random()*260),Math.floor(random()*88),1,1);
  pc.drawImage(sky,-220,88);
  const logo=layer();
  c=logo.getContext('2d');
  word('DRAGON',36,43,4,Array(6).fill('#fff9da').concat('#ffe9ae','#ffdb91'));
  word('RUN',61,88,6,['#fff288','#ffe15d','#ffda4b','#ffcd39','#ffbf36','#ffac30','#ff932e','#ff802d']);
  for(const x of [36,201]){
    for(let i=0;i<3;i++)box('#ffb844',x+(x===36?i*4:0),102+i*8,17-i*4,4);
  }
  sky.getContext('2d').drawImage(logo,0,0);
  pc.drawImage(logo,0,-24);
  const sprite=layer(),ground=layer();
  c=ground.getContext('2d');
  box('#261735',0,0,480,40);
  for(let x=0;x<480;x+=6){
    box('#54244a',x,1,6,7+random()*10);
    box('#85324d',x,2,3,4+random()*6);
    box('#cb4748',x,0,6,3+random()*3);
    box('#ffb553',x,0,6,2);
  }
  function landscape(ctx,offset,opacity){
    ctx.save();
    ctx.globalAlpha=opacity;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(horizon,0,-22,960,372);
    function scroll(image,speed,top,height){
      const x=-Math.round(offset*speed)%1920;
      for(let i=0;i<2;i++){
        ctx.save();
        ctx.translate(x+i*1920,top);
        ctx.drawImage(image,0,0,960,height);
        ctx.translate(1920,0);
        ctx.scale(-1,1);
        ctx.drawImage(image,0,0,960,height);
        ctx.restore();
      }
    }
    scroll(hills,.085,-43,386);
    scroll(forest,.2,-45,410);
    scroll(ground,1,326,480);
    ctx.restore();
  }
  function runner(ctx,d,t){
    c=sprite.getContext('2d');
    c.clearRect(0,0,480,240);
    dragon(t,d.onGround);
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    if(d.invuln>0)ctx.globalAlpha=.6+.4*Math.sin(t*34);
    ctx.translate(d.x+34,d.y-30);
    if(d.dead)ctx.rotate(d.deadRot);
    else if(!d.onGround)ctx.rotate(d.diving ? .38 : Math.max(-.24,Math.min(.18,d.vy*.0003)));
    ctx.translate(0,30);
    ctx.scale(-1,1);
    ctx.drawImage(sprite,260,48,204,140,-56,d.ducking?-39:-72,108,d.ducking?40:74);
    ctx.restore();
  }
  let last=-1;
  function paint(canvas,time){
    if(last===Math.floor(time*12))return;
    last=Math.floor(time*12);
    const narrow=matchMedia('(max-width: 540px) and (orientation: portrait)').matches;
    const source=narrow?portrait:sky;
    if(canvas.width!==source.width){
      canvas.width=source.width;
      canvas.height=source.height;
    }
    const dest=canvas.getContext('2d');
    if(narrow){
      dest.drawImage(portrait,0,0);
      c=dest;
      c.save();
      c.translate(-220,88);
      dragon(time);
      c.restore();
      return;
    }
    c=frame.getContext('2d');
    c.drawImage(sky,0,0);
    dragon(time);
    for(const [x,y] of [[28,32],[216,26],[245,83],[183,15],[274,48],[399,32],[461,51],[58,90],[19,123]]){
      const size=2+Math.round(Math.sin(time*3+x));
      box(cream,x-size,y,2*size+1,1);box(cream,x,y-size,1,2*size+1);
    }
    for(let i=0;i<24;i++){
      const y=(time*12+17*i)%76;
      box(i%3?gold:cream,270+(i*67)%203+Math.sin(i+y*.1)*4,219-y,1+i%2,2);
    }
    dest.drawImage(frame,0,0);
  }
  return {paint,landscape,runner};
})();
