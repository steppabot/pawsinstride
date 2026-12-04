/* The enamel rim is a foreground layer: the dog's paws sit inside the basin. */
(() => {
  'use strict';
  const W=160, H=88, resolution=3;
  const tub={x:44,y:54,w:93,h:26};
  const pictures=new Map();
  const decoded=new WeakMap();
  const scenes=new Map();
  const snap=v=>Math.round(v*resolution)/resolution;
  const limit=v=>Math.max(0,Math.min(1,v));
  const ease=v=>{const t=limit(v);return t*t*(3-2*t);};

  function picture(name) {
    if(!pictures.has(name)){
      const img=new Image();
      pictures.set(name,img);
      img.src='pup-art/bath-'+name+'.webp';
    }
    return pictures.get(name);
  }

  function readyImage(img) {
    if(!img)return null;
    if(!decoded.has(img)){
      const loaded=img.complete ? Promise.resolve() : new Promise(resolve=>{
        img.addEventListener('load',resolve,{once:true});
        img.addEventListener('error',resolve,{once:true});
      });
      decoded.set(img,loaded.then(async ()=>{
        if(!img.naturalWidth)return null;
        // The load event can precede decode, even for a cached image.
        if(img.decode){
          try{await img.decode();}
          catch{return null;}
        }
        return img;
      }));
    }
    return decoded.get(img);
  }

  function prepare(light,breed) {
    const roomName=light==='night'?'night':'day';
    const key=roomName+'/'+breed;
    if(!scenes.has(key)){
      const scene={ready:false};
      scenes.set(key,scene);
      scene.loaded=Promise.all([
        readyImage(picture(roomName)),readyImage(picture('tub')),
        readyImage(window.PocketDogArt?.standingImage(breed))
      ]).then(([room,basin,dog])=>{
        Object.assign(scene,{room,basin,dog,ready:true});
      });
    }
    return scenes.get(key);
  }

  function ellipse(g,x,y,rx,ry,color) {
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,2*Math.PI);
    g.fillStyle=color;g.fill();
  }

  function line(g,points,color,width) {
    g.beginPath();
    g.moveTo(points[0][0],points[0][1]);
    for(const [x,y] of points.slice(1))g.lineTo(x,y);
    g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }

  function fallbackRoom(g,night) {
    g.fillStyle=night?'#b2a399':'#ffdfac';g.fillRect(0,0,W,H);
    g.fillStyle=night?'#739491':'#a6ceba';g.fillRect(0,46,W,24);
    for(let y=47;y<70;y+=6){
      line(g,[[0,y],[W,y]],'#64978b',.4);
      for(let x=y%12?0:6;x<W;x+=12)line(g,[[x,y],[x,y+6]],'#7fac9c',.4);
    }
    g.fillStyle=night?'#986e68':'#cb896d';g.fillRect(0,70,W,H-70);
    g.fillStyle='#906d51';g.fillRect(10,8,32,24);
    g.fillStyle=night?'#394b71':'#95d4df';g.fillRect(12,10,28,20);
    line(g,[[26,10],[26,30]],'#9e7351',1.4);
    g.fillStyle='#98694e';g.fillRect(123,31,24,1.8);
    g.fillStyle='#dd9779';g.fillRect(129,31,10,12);
    g.fillStyle='#f4d1a6';g.fillRect(129,40,10,.9);
  }

  function paintTub(g,art,front) {
    const {x,y,w,h}=tub;
    g.save();
    if(front){
      // Match the long, near edge of the elliptical rolled rim.
      g.beginPath();g.moveTo(x,y+h*.345);
      g.bezierCurveTo(x+w*.01,y+h*.395,x+w*.046,y+h*.43,x+w*.12,y+h*.43);
      g.lineTo(x+w*.87,y+h*.43);
      g.bezierCurveTo(x+w*.945,y+h*.43,x+w*.981,y+h*.39,x+w,y+h*.345);
      g.lineTo(x+w,y+h);g.lineTo(x,y+h);g.closePath();g.clip();
    } else {
      ellipse(g,x+w*.5,y+h-.1,w*.40,1.7,'rgba(76,61,58,.21)');
    }
    if(art){
      g.drawImage(art,x,y,w,h);
    } else {
      g.fillStyle='#9a8059';
      g.fillRect(x+12,y+h-4,2.8,4);g.fillRect(x+w-15,y+h-4,2.8,4);
      g.fillStyle='#729d94';
      g.beginPath();g.moveTo(x+1,y+9);g.lineTo(x+w-1,y+9);
      g.quadraticCurveTo(x+w-3,y+h-3,x+w-12,y+h-3);
      g.lineTo(x+12,y+h-3);g.quadraticCurveTo(x+4,y+h-3,x+1,y+9);g.fill();
      ellipse(g,x+w/2,y+9,w/2,3.6,'#fff0c8');
      ellipse(g,x+w/2,y+8.5,w/2-2.8,2.35,'#79c7c3');
    }
    g.restore();
  }

  function bubble(g,x,y,r) {
    ellipse(g,x,y,r,r*.96,'#80aeb1');
    ellipse(g,x-.06*r,y-.10*r,r*.81,r*.77,'#e1f4e8');
    ellipse(g,x-.25*r,y-.36*r,r*.28,r*.19,'#fffbea');
  }

  function lather(g,x,y,bodyWidth,amount) {
    for(const [dx,dy,r] of [[-.20,0,1.7],[-.12,-.8,2.4],[-.04,-.65,2.9],[.046,-.2,2.35],[.10,.5,1.7]]){
      if(amount>.08)bubble(g,x+dx*bodyWidth,y+dy,r*amount);
    }
  }

  function sponge(g,x,y,t) {
    g.save();
    g.translate(x,y);g.rotate(-.12+Math.sin(t*8)*.09);
    g.fillStyle='#a56d3f';g.fillRect(-3.7,-2.1,7.4,3.1);
    g.fillStyle='#e0a754';g.fillRect(-3.25,-2.7,6.5,3.1);
    g.fillStyle='#f5d37c';g.fillRect(-3,-2.7,5.6,1.2);
    g.fillStyle='#c28946';g.fillRect(-1.8,-.75,.9,.75);g.fillRect(1.1,-.9,1.1,.7);
    g.restore();
  }

  function rinse(g,x,y,t) {
    const nx=x-4, ny=y-11.5;
    // A handheld sprayer comes down from above the pup's back.
    g.save();g.lineCap='round';g.lineJoin='round';
    const hose=()=>{
      g.beginPath();g.moveTo(nx-16,-2);
      g.bezierCurveTo(nx-20,ny*.42,nx-12,ny-4.8,nx-.5,ny-.65);g.stroke();
    };
    g.strokeStyle='#575c57';g.lineWidth=1.35;hose();
    g.strokeStyle='#c7c0a3';g.lineWidth=.65;hose();
    for(let i=0;i<5;i++){
      const spread=i-2;
      const startX=nx+.65+spread*.44, startY=ny+.7;
      const endX=x+.4+spread*1.3, endY=y+1.4+Math.cos(i)*.5;
      for(let k=0;k<3;k++){
        const p=(t*2.4+k/3+i*.083)%1, q=Math.min(1,p+.14);
        line(g,[[startX+(endX-startX)*p,startY+(endY-startY)*p],
                [startX+(endX-startX)*q,startY+(endY-startY)*q]],
          i%2?'#69adb8':'#d7f5f3',.62);
      }
    }
    g.translate(nx,ny);g.rotate(-.35);
    ellipse(g,0,0,2.85,1.45,'#6e6252');ellipse(g,0,-.3,2.45,1.02,'#c6aa72');
    line(g,[[-1.8,.25],[1.7,.25]],'#faf0c2',.52);
    g.restore();
  }

  function draw(canvas,{breed='corgi',stage='puppy',time=0,light='day',reducedMotion=false}={}) {
    if(!canvas)return;
    const scene=prepare(light,breed);
    if(!scene.ready)return;
    if(canvas.width!==W*resolution)canvas.width=W*resolution;
    if(canvas.height!==H*resolution)canvas.height=H*resolution;
    const g=canvas.getContext('2d');
    if(!g)return;
    const t=Math.max(0,Math.min(5.5,time));
    const night=light==='night';
    const {room,basin}=scene;
    const scrubbing=t>=1&&t<3.2, rinsing=t>=3.2&&t<4.55;
    const drying=t>=4.55&&t<4.99;
    const motionTime=reducedMotion?(scrubbing?1.65:rinsing?3.8:0):t;
    const hopIn=ease((t-.12)/.79), hopOut=ease((t-4.99)/.48);
    const position=reducedMotion?1:hopIn-hopOut;
    const hop=reducedMotion?0:Math.sin(Math.PI*hopIn)+Math.sin(Math.PI*hopOut);
    const outside=stage==='adult'?35:stage==='junior'?28:24;
    const center=snap(outside+(90-outside)*position);
    const footY=snap(77-1.8*position-hop*(stage==='adult'?11.5:14.5));

    g.save();g.setTransform(resolution,0,0,resolution,0,0);
    g.imageSmoothingEnabled=false;
    if(room)g.drawImage(room,0,0,W,H);else fallbackRoom(g,night);
    if(light==='dawn'||light==='dusk'){
      g.fillStyle=light==='dawn'?'#efb88e1c':'#b97c9626';g.fillRect(0,0,W,H);
    }
    paintTub(g,basin,false);

    g.save();g.translate(center,footY);
    if(!reducedMotion){
      if(drying)g.rotate(Math.sin((t-4.55)*37)*.075*(1-ease((t-4.80)/.19)));
      else if(scrubbing)g.rotate(Math.sin(t*8.5)*.012);
    }
    const facing=hopOut>.06&&!reducedMotion?-1:1;
    g.scale(.83*facing,.83);g.translate(-80,-70);
    const dog=window.PocketPixels.drawDog(g,{breed,stage,action:'idle',time:motionTime},Boolean(scene.dog));
    g.restore();

    const w=dog.width*.83, h=(70-dog.top)*.83;
    // Articulate foam over the withers and flank, keeping the face visible.
    const backX=center-w*.17, backY=footY-h*.485;
    const foamAmount=scrubbing?(.35+.65*ease((motionTime-1)/.5)):
      rinsing?1-ease((motionTime-3.2)/1.32):0;
    if(foamAmount>0)lather(g,backX,backY,w*.6,foamAmount);
    if(scrubbing){
      sponge(g,backX-1+Math.sin(motionTime*8.5)*w*.105,backY-1,motionTime);
      for(let i=0;i<4;i++){
        const rise=(motionTime*0.63+i*.27)%1;
        const bx=backX-w*.23+i*3+Math.sin(rise*6+i)*1.45;
        bubble(g,bx,backY-4.5-rise*9,(.65+(i%2)*.4)*foamAmount);
      }
    } else if(rinsing)rinse(g,backX,backY,motionTime);
    if(drying && !reducedMotion){
      for(let i=0;i<6;i++){
        const f=((t-4.55)*3.5+i*.16)%1;
        const side=i%2?1:-1;
        ellipse(g,center+side*(w*.29+f*5),footY-h*(.46+i%3*.11)-Math.sin(f*Math.PI)*5,
          .62,.85,'#c6eef0');
      }
    }
    // Crossing the near lip, paws disappear behind it instead of standing on its face.
    if(position>.18)paintTub(g,basin,true);
    g.restore();
  }

  window.PocketBathScene=Object.freeze({draw,prepare});
})();
