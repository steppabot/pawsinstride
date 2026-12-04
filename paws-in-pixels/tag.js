(() => {
  'use strict';
  const hardware = document.querySelector('.lower-hardware');
  const preview = document.getElementById('tag-preview');
  const tag = document.createElement('span');
  tag.className = 'pup-name-tag';
  tag.hidden = true;
  // The last child must remain the right-hand collar stud.
  hardware?.prepend(tag);
  let lastName;

  function bone(name, width, pendant) {
    const ns = 'http://www.w3.org/2000/svg';
    function element(type, attributes, parent) {
      const node = document.createElementNS(ns, type);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      parent?.appendChild(node);
      return node;
    }

    const cx = width / 2;
    const svg = element('svg', {
      width, height: pendant ? 58 : 43,
      viewBox: `0 ${pendant ? -15 : 0} ${width} ${pendant ? 58 : 43}`,
      role: 'img', 'aria-label': 'Collar tag for ' + name, focusable: 'false'
    });
    const defs = element('defs', {}, svg);
    function gradient(key, x, stops) {
      const id = (pendant ? 'collar-' : 'preview-') + key;
      const g = element('linearGradient', {id, x2:x, y2:1}, defs);
      for (const [offset, color] of stops) {
        element('stop', {offset, 'stop-color':color}, g);
      }
      return 'url(#' + id + ')';
    }

    const light = '#fff7d9', gold = 'var(--tag-gold)', dark = 'var(--tag-dark)';
    const rim = gradient('bevel', .08, [[0, gold], [.14, '#fffef1'], [.46, gold], [.59, dark], [.89, light], [1, gold]]);
    const face = gradient('metal', .78, [[0, gold], [.32, light], [.65, gold], [.84, 'var(--tag-mid)'], [1, gold]]);
    // Rounded bone ends stay the same size as the nameplate grows.
    const d = `M26 7 H${cx-9} Q${cx-7} 7 ${cx-6} 5 Q${cx} -2 ${cx+6} 5 Q${cx+7} 7 ${cx+9} 7 H${width-26}
      c5 0 6 -4 12 -4 c10 0 14 11 7 17 c7 7 3 18 -7 18 c-6 0 -7 -4 -12 -4 H26
      c-5 0 -6 4 -12 4 c-10 0 -14 -11 -7 -18 c-7 -6 -3 -17 7 -17 c6 0 7 4 12 4 Z`;
    function layer(fill, stroke, weight, y) {
      element('path', {d, fill, stroke, 'stroke-width':weight, 'stroke-linejoin':'round', transform:`translate(0 ${y})`}, svg);
    }
    layer(dark, dark, 3.5, 1.7);
    layer(face, dark, 3.5, 0);
    layer(face, rim, 2, 0);
    element('circle', {cx, cy:7, r:2.9, fill:dark, stroke:light, 'stroke-width':.9}, svg);
    if (pendant) {
      // The split ring fits under the WALK buckle and passes through the eyelet.
      element('rect', {x:cx-1.8, y:-14.5, width:3.6, height:22, rx:1.8,
        fill:rim, stroke:dark, 'stroke-width':.9}, svg);
      element('path', {d:`M${cx-.6} -13 v19`, stroke:light, 'stroke-width':.7}, svg);
    }
    const text = element('text', {x:cx, y:26, 'text-anchor':'middle'}, svg);
    text.textContent = name;
    return svg;
  }

  function set(name, unlocked) {
    const value = typeof name === 'string' ? name.trim() : '';
    if (lastName !== value) {
      lastName = value;
      if (value) {
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.font = '700 15px system-ui';
        const width = Math.max(85, Math.ceil(ctx.measureText(value).width) + 38);
        tag.style.setProperty('--tag-angle', (900 / width).toFixed(2) + 'deg');
        tag.replaceChildren(bone(value, width, true));
        preview?.replaceChildren(bone(value, width, false));
      } else {
        tag.replaceChildren();
        preview?.replaceChildren();
      }
    }
    tag.hidden = !value || !unlocked;
  }

  window.PocketTag = Object.freeze({set});
})();
