/* Draw the companion in the 160 × 88 logical room. Positions snap to the finer LCD grid. */
(() => {
  'use strict';

  const frames = window.PocketDogFrames;
  if (!frames) return;
  const images = new Map();
  const snap = value => Math.round(value * 3) / 3;
  const floor = 70;
  const growth = { puppy: 1, junior: 1.23, adult: 1.47 };
  const breeds = {
    corgi: {height: 38, tail: 0.065, tailBottom: 0.645},
    labrador: {height: 41, tail: 0.19, tailBottom: 0.60},
    dachshund: {height: 34, tail: 0.14, tailBottom: 0.69},
    'cane-corso': {height: 42, tail: 0.13, tailBottom: 0.61},
    poodle: {height: 42, tail: 0.17, tailBottom: 0.60},
    'german-shepherd': {height: 44, tail: 0.21, tailBottom: 0.85}
  };

  // End of the visible forepaw and the colors on the underside of the muzzle.
  const mealRig = {
    corgi:             {toe:0.61, lip:'#775043', chin:'#f6dbb3'},
    labrador:          {toe:0.59, lip:'#875840', chin:'#e6b177'},
    dachshund:         {toe:0.55, lip:'#58373b', chin:'#b37555'},
    'cane-corso':      {toe:0.62, lip:'#36303e', chin:'#706777'},
    poodle:            {toe:0.56, lip:'#706178', chin:'#e9daeb'},
    'german-shepherd': {toe:0.63, lip:'#443541', chin:'#71606a'}
  };

  // Blink, wag and jaw coordinates use the same proportions as the Corso.
  // The Rottweiler atlas includes a broader chest and four painted trot frames.
  const rottSrc = 'pup-art/rottweiler.png';
  const corso = frames.breeds['cane-corso'];
  frames.breeds.rottweiler = {
    stand:{src:rottSrc, rect:[0,0,209,177], muzzle:corso.stand.muzzle, eyes:corso.stand.eyes, lid:'#100e18', lidSample:1},
    eat:{src:rottSrc, rect:[216,0,222,146], muzzle:corso.eat.muzzle},
    walk:{src:rottSrc, frames:[[0,184],[192,184],[0,317],[192,317]].map(([x,y],i) => ({
      rect:[x,y,184,127], neck:[98,47], mouth:[169,60-i%2]
    }))}
  };
  breeds.rottweiler = {height:42, tail:0.13, tailBottom:0.61};
  mealRig.rottweiler = {toe:0.62, lip:'#381e25', chin:'#c56a33'};

  const doodle = window.PocketDoodleFrames;
  if (doodle) {
    frames.breeds.goldendoodle = doodle;
    breeds.goldendoodle = mealRig.goldendoodle = doodle.rig;
  }

  // Reuse the Labrador's face landmarks and moving parts for every coat.
  // Each tone ramp goes from ink to sunlit fur; the last stop preserves
  // the pale glints in the eyes, without making the entire coat gray.
  const coats = {
    'black-lab': {lip:'#191623', chin:'#403d4b',
      shades:[0x11111d,0x201e2c,0x312f3b,0x464656,0x777989,0xffeee0]},
    'chocolate-lab': {lip:'#301d2b', chin:'#8c4e39',
      shades:[0x241826,0x4c2932,0x713b31,0x99573e,0xcf925e,0xfff2dd]}
  };
  const stops = [45,115,170,200,227,240];
  function palette(shades) {
    const result = new Uint8ClampedArray(256*3);
    for (let value=0; value<256; value++) {
      let hi=1;
      while (hi<stops.length-1 && stops[hi]<value) hi++;
      const t = Math.min(1,Math.max(0,(value-stops[hi-1])/(stops[hi]-stops[hi-1])));
      for (let j=0;j<3;j++) {
        const shift=16-j*8;
        result[value*3+j] = ((shades[hi-1]>>shift)&255)*(1-t) + ((shades[hi]>>shift)&255)*t;
      }
    }
    return result;
  }
  for (const [breed,coat] of Object.entries(coats)) {
    frames.breeds[breed] = frames.breeds.labrador;
    breeds[breed] = breeds.labrador;
    mealRig[breed] = {...mealRig.labrador, lip:coat.lip, chin:coat.chin};
    coat.palette = palette(coat.shades);
    coat.poses = new WeakMap();
  }

  // Cache just the six small pose rectangles, never an entire recolored atlas.
  // The room and outdoor walk renderer share the same sniffing pose.
  function paintCoat(breed,source,pose) {
    if (!Object.hasOwn(coats,breed) || !source) return {source,pose};
    const {palette,poses}=coats[breed];
    if (poses.has(pose)) return poses.get(pose);
    const [x,y,w,h]=pose.rect;
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d');
    const unavailable={source:null,pose};
    if (!ctx) return unavailable;
    ctx.drawImage(source,x,y,w,h,0,0,w,h);
    let data;
    try { data=ctx.getImageData(0,0,w,h); }
    catch {
      // File URLs may block pixel reads. Use the matching hand-drawn fallback.
      poses.set(pose,unavailable);
      return unavailable;
    }
    const pixels=data.data;
    for (let i=0; i<pixels.length; i+=4) {
      if (!pixels[i+3]) continue;
      const level=Math.round((pixels[i]*2+pixels[i+1]*6+pixels[i+2]*2)/10);
      const index=level*3;
      pixels[i]=palette[index];
      pixels[i+1]=palette[index+1];
      pixels[i+2]=palette[index+2];
    }
    ctx.putImageData(data,0,0);
    const colored={source:canvas,pose:{...pose,rect:[0,0,w,h]}};
    poses.set(pose,colored);
    return colored;
  }

  function imageFor(src) {
    if (!images.has(src)) {
      const image = new Image();
      images.set(src, image);
      image.addEventListener('load', () => {
        window.dispatchEvent(new Event('pocket-art-ready'));
      });
      image.src = src;
    }
    return images.get(src);
  }

  function standingImage(breed) {
    const pose = (frames.breeds[breed] || frames.breeds.corgi).stand;
    return imageFor(pose.src || frames.atlas);
  }

  for (const dog of Object.values(frames.breeds)) {
    for (const pose of [dog.stand, dog.eat]) {
      if (pose) imageFor(pose.src || frames.atlas);
    }
  }

  function shadow(g, center, span, jump) {
    const fade = 1 - Math.min(0.42, jump / 22);
    g.fillStyle = 'rgba(47,53,71,' + (0.18 * fade) + ')';
    g.beginPath();
    g.ellipse(snap(center), floor + 0.4, span * fade, 1.6 * fade, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Lengthen the torso as the dog grows. Ears, eyes, muzzle and paws keep
  // their original contours; a puppy's head occupies more of its silhouette.
  function frameX(position, baseWidth, growthWidth) {
    const body = Math.max(0, Math.min(1, (position - 0.28) / 0.27));
    return snap(position * baseWidth + body * growthWidth);
  }

  function drawPose(g, sheet, rect, left, top, baseWidth, growthWidth, height, movingTail, tailBottom, wag) {
    const [sx, sy, sw, sh] = rect;
    const tip = Math.round(sw * movingTail);
    if (!growthWidth && (!tip || !wag)) {
      g.drawImage(sheet, sx, sy, sw, sh, left, top, baseWidth, height);
      return;
    }
    let sourceX = 0;
    let destX = left;
    function band(next, offset) {
      const edge = left + frameX(next / sw, baseWidth, growthWidth);
      if (next > sourceX && edge > destX) {
        const swidth = next - sourceX, dwidth = edge - destX;
        if (offset) {
          // Several poses have a hind paw underneath the wagging tail.
          const cut = Math.round(sh * tailBottom);
          const destCut = snap(height * cut / sh);
          g.drawImage(sheet, sx + sourceX, sy, swidth, cut, destX, top + offset, dwidth, destCut);
          g.drawImage(sheet, sx + sourceX, sy + cut, swidth, sh - cut, destX, top + destCut, dwidth, height - destCut);
        } else {
          g.drawImage(sheet, sx + sourceX, sy, swidth, sh, destX, top, dwidth, height);
        }
      }
      sourceX = next;
      destX = edge;
    }
    if (tip && wag) {
      // Only the free end of the tail moves; displacement fades at its root.
      for (let i = 1; i <= 8; i++) {
        const next = Math.round(tip * i / 8);
        const lift = wag * (1 - (sourceX + next) / (2 * tip)) ** 2;
        band(next, snap(lift));
      }
    }
    if (growthWidth) {
      band(Math.round(sw * 0.28), 0);
      band(Math.round(sw * 0.55), 0);
    }
    band(sw, 0);
  }

  function bend(x, start, end) {
    const p = Math.max(0, Math.min(1, (x - start) / (end - start)));
    return p * p * (3 - 2 * p);
  }

  // Bend the neck into the lifted position, while pinning the floor edge
  // through the last visible forepaw. Adjacent pixel columns with the same
  // displacement are drawn as a single strip from the original artwork.
  function mealPose(g, sheet, pose, left, top, baseWidth, growthWidth, height, rig, lift) {
    const [sx, sy, sw, sh] = pose.rect;
    const end = pose.muzzle[0] - 0.035;
    const collar = Math.round(sh * 0.48);
    const collarY = snap(height * collar / sh);
    let first = 0;
    let lastShoulder = 0, lastPaw = 0;
    function strip(next) {
      const x = left + frameX(first / sw, baseWidth, growthWidth);
      const w = left + frameX(next / sw, baseWidth, growthWidth) - x;
      if (w <= 0) return;
      const srcX = sx + first;
      if (lastShoulder === lastPaw) {
        g.drawImage(sheet, srcX, sy, next-first, sh, x, top-lastPaw, w, height);
      } else {
        g.drawImage(sheet, srcX, sy, next-first, collar, x, top-lastShoulder, w, collarY);
        g.drawImage(sheet, srcX, sy+collar, next-first, sh-collar,
          x, top+collarY-lastShoulder, w, height-collarY+lastShoulder-lastPaw);
      }
    }
    for (let column=1; column<sw; column++) {
      const x = (column + 0.5) / sw;
      const shoulder = snap(lift * bend(x, 0.38, end));
      const paw = snap(lift * bend(x, rig.toe, end));
      const torsoEdge = growthWidth && (column === Math.round(sw*0.28) || column === Math.round(sw*0.55));
      if (shoulder !== lastShoulder || paw !== lastPaw || torsoEdge) {
        strip(column);
        first = column;
        lastShoulder = shoulder;
        lastPaw = paw;
      }
    }
    strip(sw);
  }

  function lowerJaw(g, x, y, unit, amount, rig) {
    if (amount < 0.045) return;
    g.save();
    g.translate(x,y);
    g.scale(unit,unit);
    const drop = 0.5 + amount * 2.35;
    // The puppy's painted muzzle overlaps the hinge. Only the opening,
    // the lower lip and a little of the breed's chin extend below it.
    const shape = (points, color) => {
      g.beginPath();
      g.moveTo(points[0][0],points[0][1]);
      for (let i=1; i<points.length; i++) g.lineTo(points[i][0],points[i][1]);
      g.closePath();
      g.fillStyle=color;
      g.fill();
    };
    shape([[-3.7,-1.5],[1.45,-1.05],[1.65,0.05],[1.15,drop-0.1],
      [0.45,drop+0.4],[-1.4,drop+0.35],[-2.4,drop-0.25],[-3.3,0.5]],rig.lip);
    shape([[-3.05,-0.65],[1.1,-0.55],[0.85,drop-0.75],
      [-0.75,drop-0.60],[-2.1,drop-1.0]],'#523441');
    shape([[-1.85,drop-0.55],[-0.65,drop-0.25],[0.9,drop-0.55],
      [0.55,drop-0.04],[-0.8,drop+0.05],[-1.6,drop-0.18]],rig.chin);
    g.restore();
  }

  function blink(g, sheet, pose, left, top, baseWidth, growthWidth, height) {
    if (!pose.eyes) return;
    const [sx, sy, sw, sh] = pose.rect;
    for (const [x, y, w, h] of pose.eyes) {
      const sampleX = sx + Math.round(x * sw);
      const sampleWidth = Math.max(1, Math.round(w * sw));
      const strip = pose.lidSample || Math.max(1, Math.round(h * sh * 0.25));
      const sampleY = sy + Math.max(0, Math.round(y * sh) - strip);
      const dx = left + frameX(x, baseWidth, growthWidth);
      const dy = snap(top + y * height);
      const dw = left + frameX(x + w, baseWidth, growthWidth) - dx;
      const dh = snap(top + (y + h) * height) - dy;
      if (dw <= 0 || dh <= 0) continue;
      g.drawImage(sheet, sampleX, sampleY, sampleWidth, strip, dx, dy, dw, dh);
      const lidY = snap(dy + dh * 0.68);
      g.fillStyle = pose.lid || '#413640';
      g.fillRect(dx, lidY, dw, 1 / 3);
      g.fillRect(dx + snap(dw * 0.18), lidY + 1 / 3, snap(dw * 0.64), 1 / 3);
    }
  }

  function draw(g, {breed = 'corgi', stage = 'adult', action = 'idle', time = 0, meal} = {}) {
    if (breed === 'goldendoodle' && !doodle) return null;
    const key = Object.hasOwn(frames.breeds, breed) && Object.hasOwn(breeds, breed) ? breed : 'corgi';
    const dog = frames.breeds[key];
    const art = breeds[key];
    const feeding = action === 'eat' || action === 'drink';
    const playing = action === 'play';
    const original = feeding && dog.eat ? dog.eat : dog.stand;
    const atlas = imageFor(original.src || frames.atlas);
    if (!atlas.complete || !atlas.naturalWidth) return null;
    const {source:sheet,pose} = paintCoat(key,atlas,original);
    if (!sheet) return null;

    const t = Number.isFinite(time) ? Math.max(0, time) : 0;
    const size = Object.hasOwn(growth, stage) ? growth[stage] : growth.adult;
    const [, , standingWidth, standingHeight] = dog.stand.rect;
    const [, , sw, sh] = pose.rect;
    const torsoRatio = stage === 'puppy' ? 0 : stage === 'junior' ? 0.035 : 0.07;
    const scale = Math.min(art.height * size / standingHeight, 110 / (standingWidth * (1 + torsoRatio)));
    const poseScale = scale * (pose.scale || 1);
    const baseWidth = snap(sw * poseScale);
    const growthWidth = snap(baseWidth * torsoRatio);
    const width = baseWidth + growthWidth;
    const stride = playing ? (t % 1.125) / 1.125 : 0;
    const leap = playing ? Math.max(0, Math.sin(Math.PI * Math.min(1, stride / 0.75))) : 0;
    const headroom = Math.max(0, floor - sh * poseScale - 2.5);
    const jump = snap(leap * Math.min(4.5 + 2 * size, headroom));
    const breathing = feeding ? 0 :
      Math.sin(t * 2.8) * (playing ? 0.14 : 0.38);
    const height = snap(sh * poseScale + breathing);
    // Feeding sprites keep their hindquarters over the same spot as the standing frame.
    const standingLeft = (160 - standingWidth * scale * (1 + torsoRatio)) / 2;
    const left = snap(feeding ? standingLeft : (160 - width) / 2 + leap * 2.3);
    const feetY = snap(floor - jump);
    const top = snap(feetY - height);
    const wag = snap(Math.sin(t * (playing ? 10 : 6)) * (playing ? 1.7 : 1.15));

    const muzzleX = left + frameX(pose.muzzle[0], baseWidth, growthWidth);
    const muzzleY = snap(top + height * pose.muzzle[1]);
    const bounds = {left, right: left + width, top, width, feetY, muzzleX, muzzleY};
    shadow(g, left + width * 0.51, width * 0.34, jump);
    if (feeding) {
      const gesture = meal || window.PocketMealMotion.sample(action, t);
      const unit = size;
      const lift = snap(unit * (action === 'drink'
        ? 3.65 + 0.6 * (1-gesture.lap) : 8.25 * gesture.lift));
      const mouthX = snap(muzzleX - 0.7 * unit);
      const mouthY = snap(muzzleY - lift + 0.2 * unit);
      if (action === 'eat') lowerJaw(g, mouthX, mouthY, unit, gesture.jaw, mealRig[key]);
      mealPose(g, sheet, pose, left, top, baseWidth, growthWidth, height, mealRig[key], lift);
      return {...bounds, muzzleY: muzzleY-lift, mouthX, mouthY, unit,
        bowlX: snap(mouthX + 1.35*unit), bowlY: snap(muzzleY + 0.2*unit)};
    }
    drawPose(g, sheet, pose.rect, left, top, baseWidth, growthWidth, height, art.tail, art.tailBottom, wag);

    if (!feeding && !playing && Math.floor(t * 8) % 35 === 23) {
      blink(g, sheet, pose, left, top, baseWidth, growthWidth, height);
    }

    return bounds;
  }

  window.PocketDogArt = Object.freeze({draw, standingImage, paintCoat});
})();
