(() => {
  'use strict';

  // Render only when the room cache changes. Keep branches and ornaments on
  // the same two-pixel grid as the painted window and woodwork.
  function draw(room, light, initial, painting) {
    const layer = document.createElement('canvas');
    layer.width = 74; layer.height = 99;
    const g = layer.getContext('2d');
    if (!g) return;
    const night = light === 'night';
    const strength = night ? 1 : light === 'day' ? .43 : .72;
    const ink = night ? '#263544' : '#294940';
    const needles = night ? ['#224449','#245857','#347063','#4c886f','#7aa37c'] :
      ['#245245','#2d6951','#428255','#60a267','#91bd78'];
    g.translate(37,0);
    const box = (x,y,w,h,c) => {g.fillStyle=c;g.fillRect(x,y,w,h);};
    const oval = (x,y,w,h,c) => {
      g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,0,0,2*Math.PI);g.fill();
    };
    function poly(c, coords) {
      g.fillStyle=c;
      g.beginPath();
      for(let i=0;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);
      g.closePath();g.fill();
    }
    function glow(x,y,r,power) {
      const fade = g.createRadialGradient(x,y,0,x,y,r);
      fade.addColorStop(0,'rgba(255,218,130,'+power*strength+')');
      fade.addColorStop(.4,'rgba(255,183,69,'+power*strength*.44+')');
      fade.addColorStop(1,'rgba(255,157,44,0)');
      box(x-r,y-r,2*r,2*r,fade);
    }
    // Tapered cranberry planter with a brass band.
    oval(1,94,25,3,'rgba(77,39,47,.24)');
    oval(0,94,14,1.8,'rgba(77,39,47,.36)');
    box(-3,76,6,10,'#603b37');box(-2,78,2,7,'#b37447');
    poly('#6d3441',[-13,82,13,82,10,95,-10,95]);
    poly('#b53a42',[-11,82,10,82,8,94,-9,94]);
    poly('#e4614d',[-9,84,-5,84,-5,93,-8,93]);
    box(-11,90,22,2,'#e4a858');box(-9,90,8,1,'#ffe699');
    box(-14,81,28,5,'#753440');box(-13,82,26,2,'#d64d44');box(-12,82,14,1,'#ff9770');

    // Paint overlapping boughs from the bottom up, with darker undersides.
    for(const [y,w] of [[80,28],[70,26],[60,22],[50,19],[40,15],[30,10]]) {
      g.save();g.translate(0,y);
      for(const side of [-1,1]) {
        g.save();g.scale(side,1);
        poly(ink, [0,-18,w*.44,-12,w*.77,-7,w,-4,w-1,-2,w*.78,-2,
          w*.87,0,w*.68,0,w*.45,-1,w*.5,1,w*.28,1,0,-1]);
        poly(needles[side<0?2:1], [0,-16,w*.47,-11,w*.73,-7,w-2,-4,
          w*.62,-4,w*.76,-2,w*.38,-3,w*.46,-1,0,-3]);
        poly(needles[side<0?3:2],[w*.2,-13,w*.7,-7,w*.9,-5,w*.6,-6,
          w*.64,-4,w*.4,-6,w*.36,-4,w*.2,-7]);
        for(let x=3;x<w*.76;x+=5) {
          const yy = -6 + Math.round(Math.sin(y+x)*1.5);
          poly(needles[0],[x-2,yy-1,x+4,yy+3,x,yy+2]);
          box(x,yy,2,1,needles[side<0 ? 4 : 3]);
        }
        g.restore();
      }
      g.restore();
    }

    const lamps=[];
    for(const [a,b,y,slope,sag,n] of [[-9,10,27,-1,4,3],[-16,13,44,-5,5,4],
        [-20,20,57,3,6,5],[-25,23,74,-6,5,6]]) {
      for(let x=a;x<=b;x++) {
        const f=(x-a)/(b-a);
        const py=Math.round(y+slope*f+4*f*(1-f)*sag);
        box(x,py,1,1,'#b79959');
        if(Math.floor(f*(n-1))!==Math.floor((x-1-a)/(b-a)*(n-1))) lamps.push([x,py+1]);
      }
    }
    for(const [i,[x,y]] of [[1,24],[-8,34],[9,34],[-14,52],[15,51],[-15,68],
      [6,71],[17,64],[19,76]].entries()) {
      const gold=i%3===1;
      box(x-1,y-5,2,3,'#db9d50');
      oval(x,y,3.5,3.5,gold?'#985026':'#8c2035');
      oval(x-.5,y-.5,2.6,2.6,gold?'#ffca5a':'#e44442');
      box(x-2,y-2,2,1,gold?'#fff7be':'#ffb895');
    }
    for(const [x,y] of lamps) {
      glow(x,y,night?8:6,.88);
      box(x-1,y-1,3,3,'#ffd77b');box(x-1,y-1,2,2,'#fffde7');
    }

    glow(0,14,14,.93);
    poly('#aa632c',[0,6,3,11,8,12,4,16,5,22,0,19,-5,22,-4,16,-8,12,-3,11]);
    poly('#ffc252',[0,7,2,12,7,12,3,15,4,20,0,18,-4,20,-3,15,-7,12,-2,12]);
    poly('#fff6b3',[0,7,0,14,-4,20,-2,15,-7,12,-2,12]);
    poly('#ffec8f',[0,14,7,12,2,12,0,7]);
    box(-1,12,2,2,'#fffcec');

    // Four gilt toes and a ruby pad bearing the pup's gold monogram.
    box(-1,37,2,8,'#d99844');
    oval(0,53,9.5,9.5,'#653633');
    oval(0,52.5,9,9,'#ffcd69');
    oval(0,52.5,7.8,7.8,'#95263c');
    for (const [x,y] of [[-8,44],[-3,41],[3,41],[8,44]]) {
      oval(x,y,3,3.5,'#86482c');oval(x,y-.5,2.4,2.8,'#ffcb66');
      box(x-1,y-2,2,1,'#fff5b4');
    }

    // Restore plain wall and boards from the same room and lighting variant.
    // Copy from the room picture itself when it matches; some browsers mishandle
    // a canvas drawing onto itself.
    const wall = painting && painting.naturalWidth === room.canvas.width &&
      painting.naturalHeight === room.canvas.height ? painting : room.canvas;
    room.save();
    room.drawImage(wall,232,0,106,194,356,0,106,194);
    // Feather the seams in the sunrise and sunset wall washes.
    for(let i=1;i<=12;i++) {
      room.globalAlpha = (13-i)/13;
      room.drawImage(wall,232-i,0,1,194,356-i,0,1,194);
      room.drawImage(wall,337+i,0,1,194,461+i,0,1,194);
    }
    room.globalAlpha = 1;
    room.imageSmoothingEnabled=false;
    room.drawImage(layer,338,0,148,198);
    // Text stays at native screen resolution for legibility on small phones.
    room.fillStyle='#fff1ac';room.font='bold 24px sans-serif';room.textAlign='center';
    room.textBaseline='middle';room.fillText(initial || '♥',412,106,23);
    room.restore();
  }
  window.ChristmasTree = Object.freeze({draw});
})();
