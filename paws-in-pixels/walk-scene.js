/* All positions use the same 160 × 88 room coordinates as PocketPixels. */
(() => {
  'use strict';

  const W = 160, H = 88, pixelRatio = 3;
  const exit = .85, park = 5, headHome = 6.5, enter = 11.45;
  const feet = 72.25;
  const puppyHeight = {
    corgi:30, labrador:33, 'black-lab':33, 'chocolate-lab':33, goldendoodle:34, dachshund:24, 'cane-corso':35, rottweiler:35, poodle:33, 'german-shepherd':36
  };
  const tracks = window.PocketWalkFrames?.breeds;
  if (tracks) {
    tracks['black-lab'] = tracks['chocolate-lab'] = tracks.labrador;
    tracks.rottweiler = window.PocketDogFrames?.breeds.rottweiler?.walk;
    if (window.PocketDoodleFrames) tracks.goldendoodle = window.PocketDoodleFrames.walk;
  }
  const sizes = {puppy:1, junior:1.18, adult:1.36};
  const lights = new Set(['day','dawn','dusk','night']);
  const images = new Map();
  const snap = x => Math.round(x * pixelRatio) / pixelRatio;
  const clamp = x => Math.max(0,Math.min(1,x));

  function bitmap(path) {
    if (!images.has(path)) {
      const img = new Image();
      img.onload = () => window.dispatchEvent(new Event('pocket-art-ready'));
      images.set(path,img);
      img.src = path;
    }
    const img = images.get(path);
    return img.complete && img.naturalWidth ? img : null;
  }

  // Ease just the first and last steps. The middle of each block is a steady trot.
  function journey(fraction) {
    const x = clamp(fraction);
    const edge = .1;
    if (x < edge) return x*x / (2*edge*(1-edge));
    if (x > 1-edge) return 1-(1-x)*(1-x)/(2*edge*(1-edge));
    return (x-edge/2)/(1-edge);
  }

  function body(breed,stage,center,baseline,frame,lowered) {
    const track = tracks[breed];
    const gait = track.frames[frame];
    const height = puppyHeight[breed]*sizes[stage];
    const width = height*gait.rect[2]/gait.rect[3];
    const left = center-width/2;
    const scale = height/gait.rect[3];
    const muzzle = gait.mouth || track.mouth;
    const lipX = left+(muzzle ? muzzle[0]*scale : width*.955);
    const lipY = baseline-height+(muzzle ? muzzle[1]*scale : height*.44);
    if (lowered) {
      const original = window.PocketDogFrames.breeds[breed];
      const atlas = bitmap(original.eat.src || window.PocketDogFrames.atlas);
      const {source,pose:sniff} = window.PocketDogArt.paintCoat(breed,atlas,original.eat);
      if (source) {
        const sniffScale = height/original.stand.rect[3];
        const w = sniff.rect[2]*sniffScale, h = sniff.rect[3]*sniffScale;
        const x = lipX-w*sniff.muzzle[0];
        return {source,rect:sniff.rect,x,y:baseline-h,w,h,lipX,lipY:baseline-h+h*sniff.muzzle[1],
          neckX:x+w*.62,neckY:baseline-h*.57};
      }
    }
    const atlas = bitmap(track.src || 'pup-art/walk-dogs.webp');
    const {source,pose} = window.PocketDogArt.paintCoat(breed,atlas,gait);
    return {source,rect:pose.rect,x:left,y:baseline-height,w:width,h:height,
      neckX:left+gait.neck[0]*scale,neckY:baseline-height+gait.neck[1]*scale,lipX,lipY};
  }

  function shadow(g,dog,baseline) {
    g.beginPath();
    g.ellipse(dog.x+dog.w*.50,baseline+.45,dog.w*.34,1.4,0,0,2*Math.PI);
    g.fillStyle='rgba(40,45,58,.23)';
    g.fill();
  }

  function paintDog(g,dog) {
    g.drawImage(dog.source,...dog.rect,snap(dog.x),snap(dog.y),snap(dog.w),snap(dog.h));
  }

  function strap(g,shape,size) {
    g.lineCap='round';
    g.lineJoin='round';
    g.beginPath();
    shape();
    g.strokeStyle='#263f52'; g.lineWidth=size; g.stroke();
    g.strokeStyle='#599aa3'; g.lineWidth=size*.35; g.stroke();
  }

  function tether(g,dog,time) {
    // A slack lead to the handler just behind the edge of the screen.
    const y=dog.neckY;
    const handY=Math.min(y-20,26)+Math.sin(time*6)*.65;
    strap(g,()=>{
      g.moveTo(-2,handY);
      g.quadraticCurveTo(dog.neckX*.57,y-6,dog.neckX,y);
    },1.28);
  }

  function collar(g,dog) {
    const x=dog.neckX, y=dog.neckY, length=dog.h*.16;
    g.lineCap='round';
    g.beginPath(); g.moveTo(x-1,y-.4); g.lineTo(x+length*.66,y+length*.82);
    g.strokeStyle='#795544'; g.lineWidth=2; g.stroke();
    g.strokeStyle='#f3a654'; g.lineWidth=.95; g.stroke();
    g.fillStyle='#ffdf9d'; g.fillRect(snap(x-.6),snap(y-.65),1.1,1.1);
  }

  function carryLead(g,dog,time) {
    const x=dog.lipX,y=dog.lipY, sway=Math.sin(time*9)*.65;
    const length = Math.max(2.6, Math.min(6, (76-y)*.8));
    strap(g,()=>{
      g.moveTo(x,y);
      g.bezierCurveTo(x-3.7,y+length*.4,x-3.2+sway,y+length+1,x-1+sway,y+length);
      g.bezierCurveTo(x+1.4+sway,y+length,x+1,y+1,x,y);
    },1.15);
    g.fillStyle='#ebc47f'; g.fillRect(snap(x-.6),snap(y),1,1);
  }

  function leaf(g,x,y,light) {
    const dark = light==='night';
    g.save();
    g.translate(snap(x),snap(y));
    g.beginPath();
    g.moveTo(-2.8,.5); g.lineTo(-1.6,-.8); g.lineTo(1.3,-1.35); g.lineTo(2.6,-1.1);
    g.lineTo(1.7,.35); g.lineTo(-.4,1.2); g.closePath();
    g.fillStyle=dark?'#ad8759':'#c9893f'; g.fill();
    g.strokeStyle=dark?'#604c42':'#8e613d'; g.lineWidth=.45;
    g.beginPath(); g.moveTo(-3.65,1.3); g.lineTo(.85,-.4); g.stroke();
    g.restore();
  }

  function draw(canvas, state) {
    const t=Math.max(0,Math.min(12,Number(state.time)||0));
    const breed=Object.hasOwn(puppyHeight,state.breed)?state.breed:'corgi';
    const stage=Object.hasOwn(sizes,state.stage)?state.stage:'puppy';
    const light=lights.has(state.light)?state.light:'day';
    const view=bitmap('pup-art/walk-'+light+'.webp');
    const track=tracks?.[breed];
    const atlas=track && bitmap(track.src || 'pup-art/walk-dogs.webp');
    const indoors=t<exit||t>=enter;
    if (!atlas || (!indoors && !view) || !window.PocketDogArt) {
      // Keep the current pup visible while the outdoor artwork decodes.
      window.PocketPixels.draw(canvas,{...state,action:'idle'});
      return;
    }

    if(canvas.width!==W*pixelRatio)canvas.width=W*pixelRatio;
    if(canvas.height!==H*pixelRatio)canvas.height=H*pixelRatio;
    const g=canvas.getContext('2d');
    if (!g) return;
    g.save();
    g.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    g.imageSmoothingEnabled=false;

    const still=state.reducedMotion;
    const expandedWidth=view ? H*view.naturalWidth/view.naturalHeight : W;
    const panDistance=Math.max(0,expandedWidth-W);
    const returning=t>=headHome;
    const sniffing=t>=park && !returning;
    let center, baseline, distance, lowered=false, direction=1;
    if (indoors) {
      const pickingUp=t<.23;
      const progress=t<exit ? journey((t-.23)/(exit-.23)) : 1-journey((t-enter)/(12-enter));
      center=still?81:81+51*progress;
      baseline=75;
      lowered=pickingUp;
      direction=returning?-1:1;
      distance=51*progress;
      window.PocketPixels.drawRoom(canvas,g,light,state.mess,state.holidayName);
    } else {
      const progress=returning ? 1-journey((t-headHome)/(enter-headHome)) : journey((t-exit)/(park-exit));
      const camera=(still ? .68 : progress)*panDistance;
      g.drawImage(view,-snap(camera),0,expandedWidth,H);
      const startX=55, parkX=94;
      center=still?parkX:startX+(parkX-startX)*progress;
      baseline=feet;
      direction=returning?-1:1;
      lowered=sniffing;
      distance=(panDistance+parkX-startX)*progress;
      const nose=body(breed,stage,parkX,feet,0,true).lipX;
      leaf(g,nose+.8+(still?0:panDistance-camera),feet+.15,light);
    }
    const stride=Math.max(11,puppyHeight[breed]*sizes[stage]*.56);
    const total=panDistance+94-55;
    // A reverse-facing pet still plays its cycle forward on the return trip.
    const travelled=returning?(indoors?51-distance:total-distance):distance;
    const frame=still||lowered ? 1 : Math.floor(Math.max(0,travelled)*4/stride)%4;
    if (direction<0) {g.translate(W,0); g.scale(-1,1); center=W-center;}
    const dog=body(breed,stage,center,baseline,frame,lowered);
    if (!dog.source) {
      g.restore();
      window.PocketPixels.draw(canvas,{...state,action:'idle'});
      return;
    }
    shadow(g,dog,baseline);
    paintDog(g,dog);
    if (indoors) {
      carryLead(g,dog,still?0:t);
    } else {
      tether(g,dog,still||sniffing?0:t);
      collar(g,dog);
    }
    g.restore();
  }

  window.PocketWalkScene=Object.freeze({draw});
})();
