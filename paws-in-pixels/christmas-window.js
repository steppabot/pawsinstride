(() => {
  'use strict';

  // Artwork coordinates match the 480 × 264 room. The two swags hang
  // from the top corners and the center mullion, leaving the sky visible.
  function draw(g, light) {
    const dusk = light === 'dusk' || light === 'dawn';
    const night = light === 'night';
    const pine = night
      ? ['#28323a','#23423d','#305e50','#438064','#77a474']
      : ['#364136','#285244','#39755a','#55905c','#99b968'];
    function poly(color, ...xy) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(xy[0],xy[1]);
      for(let i=2;i<xy.length;i+=2) g.lineTo(xy[i],xy[i+1]);
      g.closePath();
      g.fill();
    }
    function box(color,x,y,w,h) {
      g.fillStyle = color;
      g.fillRect(x,y,w,h);
    }
    function bough(x,y,vertical,variant) {
      g.save();
      g.translate(x,y);
      if(vertical) g.rotate(-Math.PI/2);
      // Spruce tips point away from the knot and down each jamb.
      poly(pine[0], 6,-2, 0,-6, -9,-8, -6,-4, -14,-4, -10,0,
        -15,1, -11,4, -6,4, -10,8, -3,7, 5,3);
      poly(pine[1], 5,-1, 0,-5, -7,-6, -4,-3, -12,-3, -8,0, -12,2,
        -5,3, -7,6, -2,5, 5,2);
      poly(pine[2], 3,-1, -6,-6, -3,-2, -10,-2, -7,0, 0,1, -6,5, 4,2);
      poly(pine[3], 3,-1, -5,-5, -3,-2, -8,-2, -6,0, 1,0);
      box(pine[4], variant ? -5 : -3,-3,3,1);
      if(variant) box(pine[3],-8,1,4,1);
      g.restore();
    }
    function berries(x,y) {
      for(const [a,b] of [[0,2],[-2,-2],[2,-2]]) {
        box('#792736',x+a-2,y+b-2,4,4);
        box('#dc4038',x+a-1,y+b-2,3,3);
        box('#ffab65',x+a,y+b-2,2,1);
      }
    }
    function bulb(x,y) {
      const r = night ? 16 : dusk ? 12 : 8;
      const glow = g.createRadialGradient(x,y,0,x,y,r);
      glow.addColorStop(0, 'rgba(255,219,127,.95)');
      glow.addColorStop(.36, night ? 'rgba(255,185,67,.49)' : 'rgba(255,190,72,.32)');
      glow.addColorStop(1, 'rgba(255,169,83,0)');
      box(glow,x-r,y-r,r*2,r*2);
      box('#ffd06c',x-3,y-2,6,4);
      box('#ffdf83',x-2,y-3,4,6);
      box('#fffade',x-2,y-2,4,4);
    }
    function ribbon() {
      // Forked tails behind folded velvet loops.
      poly('#742735', 105,20, 100,22, 92,40, 98,37, 101,41, 106,25);
      poly('#d83436', 104,21, 101,23, 94,38, 98,35, 100,38, 104,27);
      poly('#ff6b53', 101,26, 96,36, 99,33, 103,26);
      poly('#722533', 106,21, 98,13, 93,11, 89,12, 87,15, 87,24, 90,28, 96,28, 106,24);
      poly('#d52e36', 105,22, 96,14, 92,13, 89,15, 89,24, 92,26, 97,26);
      poly('#f94c41', 103,21, 95,14, 91,14, 90,17, 90,23, 93,21);
      poly('#992431', 103,22, 94,21, 91,24, 95,25);
      box('#ff9471',91,15,4,2);
      box('#ff7655',90,17,2,4);
    }
    g.save();
    for(let side=0;side<2;side++) {
      g.save();
      if(side) { g.translate(212,0); g.scale(-1,1); }
      poly('rgba(62,30,42,.24)', 32,24, 43,25, 70,33, 105,22, 106,30,
        75,42, 68,42, 44,34, 44,84, 35,99, 32,89);
      for(let i=6;i>=0;i--) bough(36+(i%3),26+i*9,true,i%2);
      [24,28,31,32,31,28,25].forEach((y,i)=>bough(44+10*i,y,false,i%2));
      berries(36,24);
      berries(79,32);
      berries(35,68);
      for(const [x,y] of [[37,82],[39,55],[34,36],[48,25],[63,33],[87,30]]) bulb(x,y);
      ribbon();
      g.restore();
    }
    box('#75252e',101,18,10,9);
    box('#d09036',102,18,8,8);
    box('#ffd373',103,18,6,6);
    box('#fff3bc',104,19,3,2);
    g.restore();
  }

  window.ChristmasWindow = Object.freeze({draw});
})();
