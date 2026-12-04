(() => {
  'use strict';
  const maxLength = 16;
  const rawLimit = 4096;
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('en', {granularity: 'grapheme'}) : null;
  const fallbackCluster = /\p{Regional_Indicator}{2}|.(?:\p{M}|\p{Emoji_Modifier}|[\u{e0020}-\u{e007f}])*(?:\u200d.(?:\p{M}|\p{Emoji_Modifier}|[\u{e0020}-\u{e007f}])*)*/gu;

  function displayName(value) {
    const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
    return /^[\p{Cf}\p{M}]*$/u.test(name) ? '' : name;
  }

  function count(name) {
    if (!segmenter) return (name.match(fallbackCluster) || []).length;
    let total = 0;
    for (const entry of segmenter.segment(name)) total++;
    return total;
  }

  // Short or ambiguous words must stand on their own. Only distinctive compounds
  // and roots match inside a longer word, so names such as Cassie and Cockapoo work.
  const words = new Set((
    'ass asses arse arses asshole assholes arsehole arseholes bastard bastards bitch bitches ' +
    'bitchy bitching bullshit crap crappy cunt cunts damn damned dammit damnit dick dicks ' +
    'dickhead dickheads dipshit douche douchebag fuck fucker fuckers fucking fucked fuk fck ' +
    'goddamn goddammit goddamnit hell horseshit jackass jackasses piss pissed pissing pisser ' +
    'prick pricks shit shits shite shitty shitter shitting shithead shitheads slut sluts slutty ' +
    'twat twats wank wanker wankers whore whores cock cocks pussy pussies dildo dildos ' +
    'fag fags faggot faggots nigger niggers nigga niggas kike kikes chink chinks spic spics ' +
    'retard retards retarded'
  ).split(' '));
  const distinctive = /fuck|asshole|arsehole|dickhead|dickwad|dumbass|badass|jackass|shithead|shitface|shitbag|shitshow|shithole|bullshit|dogshit|dipshit|horseshit|cocksuck|motherfuk|sonofabitch|goddamn|nigg(?:er|a)|faggot/;
  const substitutions = {0:'o', 1:'i', 3:'e', 4:'a', 5:'s', 7:'t', 8:'b', '@':'a', '$':'s', '!':'i'};
  const masked = /(?:^|[^a-z])(?:f\*{1,3}(?:ck|k)|sh\*{1,2}t|b\*{1,2}(?:tch|ch)|c\*{1,2}nt)(?:$|[^a-z])/;

  function blocked(candidate) {
    if (words.has(candidate) || distinctive.test(candidate)) return true;
    if (!/(.)\1\1/.test(candidate)) return false;
    return words.has(candidate.replace(/(.)\1{2,}/g, '$1')) ||
      words.has(candidate.replace(/(.)\1{2,}/g, '$1$1'));
  }

  function hasProfanity(name) {
    const folded = name.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    if (masked.test(folded)) return true;
    const decoded = folded.replace(/[0134578@$!]/g, ch => substitutions[ch]);
    for (const spelling of new Set([folded, decoded])) {
      const tokens = spelling.match(/[a-z]+/g) || [];
      // Rejoin complete tokens to catch dotted and spaced spellings. For an
      // ordinary two-word name, do not check arbitrary substrings across the space.
      for (let start = 0; start < tokens.length; start++) {
        let candidate = '';
        for (let end = start; end < tokens.length; end++) {
          candidate += tokens[end];
          if (end === start ? blocked(candidate) : words.has(candidate)) return true;
        }
      }
    }
    return false;
  }

  function length(raw) {
    if (typeof raw !== 'string') return 0;
    return raw.length > rawLimit ? maxLength + 1 : count(displayName(raw));
  }

  function check(raw) {
    if (typeof raw !== 'string') return {name: '', error: null};
    if (raw.length > rawLimit) return {name: '', error: 'length'};
    const name = displayName(raw);
    if (count(name) > maxLength) return {name, error: 'length'};
    return {name, error: hasProfanity(name) ? 'language' : null};
  }

  globalThis.PocketNames = Object.freeze({check, maxLength, length});
})();
