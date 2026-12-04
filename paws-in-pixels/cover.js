(() => {
  const canvas=document.getElementById('pocket-cover'),g=canvas.getContext('2d');
  const outline='#5a3e46', deep='#754735';
  function path(d,fill,stroke=null,w=3){const p=new Path2D(d);if(fill){g.fillStyle=fill;g.fill(p);}if(stroke){g.lineWidth=w;g.strokeStyle=stroke;g.stroke(p);}}
  function ellipse(x,y,rx,ry,fill,rot=0){g.beginPath();g.ellipse(x,y,rx,ry,rot,0,2*Math.PI);g.fillStyle=fill;g.fill();}
  function round(x,y,w,h,r,fill,stroke=null,line=3){g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke();}}
  function grad(y0,y1,pairs){const f=g.createLinearGradient(0,y0,0,y1);for(const [p,c] of pairs)f.addColorStop(p,c);return f;}
  function spark(x,y,s){g.save();g.translate(x,y);g.scale(s,s);path('M 0 -12 L 3 -3 L 12 0 L 3 3 L 0 12 L -3 3 L -12 0 L -3 -3 Z','#fff2d9');g.restore();}
  function bone(x,y,s,a){g.save();g.translate(x,y);g.rotate(a);g.scale(s,s);path('M-20 -5 Q-26 -15 -32 -9 Q-40 -3 -31 3 Q-34 13 -26 14 Q-21 15 -16 6 L17 6 Q22 14 29 10 Q37 6 30 -2 Q32 -10 25 -12 Q20 -13 16 -5 Z','#f3dcda','#aa8fb7',1.8);g.restore();}
  function scene(){
    g.fillStyle=grad(0,480,[[0,'#c6b7e8'],[1,'#b2a0d1']]);g.fillRect(0,0,1000,480);
    // A printed gingham mat under the handheld.
    g.fillStyle='rgba(255,250,230,.105)';for(let x=0;x<1000;x+=76)g.fillRect(x,0,38,480);for(let y=0;y<480;y+=76)g.fillRect(0,y,1000,38);
    for(const [x,y,s] of [[160,120,1],[824,287,1.1],[138,345,.6],[818,58,.55],[276,57,.6]])spark(x,y,s);
    bone(114,243,.82,-.35);bone(846,138,.8,.4);bone(758,393,.59,-.18);
    g.save();g.translate(505,240);g.rotate(-.105);
    g.save();g.shadowColor='rgba(48,33,76,.25)';g.shadowBlur=19;g.shadowOffsetY=18;
    const body='M-156 -117 Q-127 -175 -58 -176 Q0 -192 62 -176 Q133 -171 160 -111 Q183 -43 173 63 Q172 142 116 172 Q69 191 -10 185 Q-108 189 -147 146 Q-180 112 -177 37 Q-183 -63 -156 -117Z';
    path(body,'#a05b43');g.restore();
    path(body,grad(-175,188,[[0,'#ffdc96'],[.48,'#ffbe65'],[.82,'#f9a349'],[1,'#dd7b43']]),outline,4.5);
    path('M-157 -94 Q-163 -155 -124 -173 Q-106 -191 -82 -166 Q-82 -151 -112 -125 Q-153 -81 -165 -52 Q-182 -28 -199 -44 Q-221 -62 -201 -100 Q-187 -130 -157 -148Z',grad(-175,-30,[[0,'#b8724b'],[.42,'#a65a3f'],[1,'#884735']]),outline,4);
    path('M111 -155 Q127 -184 153 -163 Q174 -141 193 -109 Q218 -74 196 -48 Q181 -33 166 -66 Q153 -104 116 -131 Q106 -142 111 -155Z',grad(-177,-38,[[0,'#bd754b'],[.5,'#a45c3f'],[1,'#834333']]),outline,4);
    path('M-183 -91 Q-174 -119 -137 -152',null,'#cb8960',4);
    path('M128 -156 Q160 -139 184 -91',null,'#cd8b5c',4);
    for(const x of [-58,58]){ellipse(x,-124,10,13,'#493d3b');ellipse(x-2,-128,2.7,3,'#fff0c6');}
    ellipse(-10,-100,16,11,'#ffe0a0');ellipse(11,-100,16,11,'#ffe0a0');
    path('M-12 -111 Q0 -117 12 -111 Q12 -100 0 -98 Q-12 -102 -12 -111Z','#654638');
    round(-130,-82,260,188,28,'#df8948','#ad6940',4);round(-126,-80,252,180,25,'#3c4b47','#554039',4);
    // The printed console and the game card share the same title.
    const title=canvas.closest('.game-card').querySelector('h2').textContent.trim();
    g.font='italic 800 23px Bricolage,sans-serif';g.textAlign='center';g.fillStyle='#ffe8ae';
    g.fillText(title,0,-56,210);
    round(-109,-47,218,126,8,'#f4e9c7','#313343',4);
    if(window.PocketPixels){const lcd=document.createElement('canvas');lcd.width=160;lcd.height=88;PocketPixels.draw(lcd,{breed:'corgi',action:'idle',time:0});g.save();g.imageSmoothingEnabled=false;g.drawImage(lcd,-105,-44,210,118);g.restore();}
    for(const [x,y,color] of [[-63,133,'#a74e3c'],[0,139,'#563f42'],[63,133,'#a74e3c']]){ellipse(x,y+2,17,15,'#a75e3f');ellipse(x,y,15,14,deep);ellipse(x,y-4,14,12,color);path('M'+(x-9)+' '+(y-7)+' q5 -6 12 -4',null,'#e9ae77',2);}
    for(const x of [-140,139]){ellipse(x,100,4,4,'#b57950');path('M'+(x-2)+' 102 l4 -4',null,'#e6b07b',1.5);}
    g.save();
    g.clip(new Path2D(body));
    path('M-178 119 Q-101 159 0 159 T178 119 L178 142 Q101 179 0 179 T-178 142 Z',
      grad(137,179,[[0,'#174e53'],[.65,'#267176'],[1,'#184c50']]),'#244441',2.5);
    g.setLineDash([4,4]);
    path('M-178 123 Q-101 163 0 163 T178 123 M-178 138 Q-101 175 0 175 T178 138',null,'#95b6a7',1.2);
    g.restore();
    for(const x of [-46,46]){
      ellipse(x,167,4.4,4.4,'#825733');ellipse(x,166.5,3.5,3.5,'#e4ad51');ellipse(x-1,165.3,1.4,1,'#ffe4a4');
    }
    round(-28,158.5,56,21,8,'#a77a36','#695438',2);
    round(-26,157,52,20,7,grad(157,177,[[0,'#fff1c6'],[1,'#edcc8b']]),'#daa654',1.8);
    g.fillStyle='#543d28';g.font='800 13px Bricolage,sans-serif';g.fillText('WALK',0,172);
    g.restore();
  }
  window.addEventListener('pocket-art-ready', scene);
  scene();if(document.fonts?.ready)document.fonts.ready.then(scene);
})();
