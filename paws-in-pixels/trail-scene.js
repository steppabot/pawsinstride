(() => {
  'use strict';

  const width = 160, height = 88, resolution = 3;
  const views = new Map();
  const colors = {
    day:   {sky:'#93cfe5', hedge:'#80a26d', verge:'#a0b66c', path:'#e1c49b', print:'#846342'},
    dawn:  {sky:'#e8caca', hedge:'#829371', verge:'#aaad77', path:'#d9bb9e', print:'#795941'},
    dusk:  {sky:'#dba7a5', hedge:'#798169', verge:'#939168', path:'#c7a88f', print:'#735440'},
    night: {sky:'#354563', hedge:'#3d5355', verge:'#58695c', path:'#777589', print:'#333744'}
  };
  const roomTracks = [[78,75], [91,72], [103,76], [116,73], [128,76], [142,73], [155,76]];
  const sidewalkTracks = [[4,76], [17,72], [34,75], [51,71], [68,75], [87,72], [105,76], [125,72], [144,75]];

  function outdoorArt(light) {
    if (!views.has(light)) {
      const image = new Image();
      views.set(light, image);
      image.onload = () => window.dispatchEvent(new Event('pocket-art-ready'));
      image.src = 'pup-art/walk-' + light + '.webp';
    }
    return views.get(light);
  }

  // A small side-facing pad and four toes, stepped on the fine LCD pixel grid.
  function paw(g, x, y) {
    g.fillRect(x-2, y-1, 2, 2);
    g.fillRect(x-2.5, y-.5, 3, 1);
    g.fillRect(x-.5, y-2.25, 1, 1);
    g.fillRect(x+1, y-1.75, 1.25, 1);
    g.fillRect(x+1.75, y-.25, 1.25, 1);
    g.fillRect(x+1, y+1.25, 1, 1);
  }

  function park(g, image, palette, step) {
    if (image.complete && image.naturalWidth) {
      const fullWidth = height * image.naturalWidth / image.naturalHeight;
      const offset = (fullWidth-width) * (step === 1 ? .22 : 1);
      g.drawImage(image,-Math.round(offset*resolution)/resolution,0,fullWidth,height);
    } else {
      // The trail stays readable while the matching time-of-day panorama decodes.
      g.fillStyle = palette.sky; g.fillRect(0,0,width,55);
      g.fillStyle = palette.hedge; g.fillRect(0,53,width,13);
      g.fillStyle = palette.verge; g.fillRect(0,65,width,23);
      g.fillStyle = palette.path; g.fillRect(0,67,width,12);
      g.fillStyle = palette.hedge;
      for (let x=0; x<width; x+=15) g.fillRect(x,49,10,5);
    }
  }

  function foundDog(g, state) {
    // Turn the pup to face the trail the player followed. Keep all four paws on the sidewalk.
    g.save();
    const scale = .79;
    g.translate(106 + 80*scale, 74 - 70*scale);
    g.scale(-scale, scale);
    const dog = window.PocketPixels.drawDog(g, {
      breed:state.breed, stage:state.stage, action:'idle', time:state.reducedMotion ? 0 : state.time
    });
    const x = Math.min(dog.right + 2,150), y = Math.max(2,dog.top - 1);
    g.fillStyle = '#94495c';
    g.fillRect(x,y,3,1); g.fillRect(x+4,y,3,1); g.fillRect(x-1,y+1,9,3);
    g.fillRect(x,y+4,7,1); g.fillRect(x+1,y+5,5,1); g.fillRect(x+2,y+6,3,1); g.fillRect(x+3,y+7,1,1);
    g.fillStyle = '#f59c9d';
    g.fillRect(x,y+1,3,1); g.fillRect(x+4,y+1,3,1); g.fillRect(x,y+2,7,2);
    g.fillRect(x+1,y+4,5,1); g.fillRect(x+2,y+5,3,1); g.fillRect(x+3,y+6,1,1);
    g.fillStyle = '#ffe2c4'; g.fillRect(x+1,y+1,1,1);
    g.restore();
  }

  function draw(canvas, state) {
    if (canvas.width !== width*resolution) canvas.width = width*resolution;
    if (canvas.height !== height*resolution) canvas.height = height*resolution;
    const g = canvas.getContext('2d');
    if (!g) return;
    const light = Object.hasOwn(colors,state.light) ? state.light : 'day';
    const palette = colors[light], image = outdoorArt(light);
    g.save();
    g.setTransform(resolution,0,0,resolution,0,0);
    g.imageSmoothingEnabled = false;
    if (state.step === 0) window.PocketPixels.drawRoom(canvas,g,light,state.mess,state.holidayName);
    else park(g,image,palette,state.step);
    const indoors = state.step === 0;
    const tracks = indoors ? roomTracks : sidewalkTracks;
    g.fillStyle = indoors ? '#70533e' : palette.print;
    g.globalAlpha = indoors ? .66 : .84;
    for (const [x,y] of tracks) {
      if (state.step === 2 && x >= 78) break;
      paw(g,x,y);
    }
    g.globalAlpha = 1;
    if (state.step === 2) foundDog(g,state);
    g.restore();
  }

  window.PocketTrailScene = Object.freeze({draw});
})();
