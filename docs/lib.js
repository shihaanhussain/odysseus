// shared by the gallery and the style pages
window.SPL = {
  // the prompt with the visitor's own subject in it
  mine(o, s) {
    const t = o.look.replace(/\.$/, ''), cap = s[0].toUpperCase() + s.slice(1);
    if (o.meme) return 'A 16:9 internet meme about ' + s + '. Meme style: ' + t + '. Use an invented character in the spirit of the format, no real person and no trademarked character. Keep the layout instantly readable. Only short caption words the format needs. Edge to edge, no watermark.';
    if (o.scene) return cap + ', shown as an explainer picture in the "' + o.name + '" format: ' + t[0].toLowerCase() + t.slice(1) + '. Layout idea, adapted to the subject: ' + o.scene + '. Clear, readable, 16:9, artwork edge to edge, invented people only, no watermark.';
    const bare = o.bare || t.toLowerCase().startsWith(o.name.toLowerCase());
    const ctx = o.context ? ' (' + o.group + ')' : '';
    return cap + '. Visual style: ' + (bare ? '' : o.name + ', ') + t + ctx + '.' + (o.palette ? ' Palette: ' + o.palette + '.' : '') + (o.avoid ? ' Avoid: ' + o.avoid + '.' : '') + " Make the style's materials, marks and layout obvious. Keep the subject readable. 16:9, artwork edge to edge, invented people only, no watermark or frame, and do not write the style name.";
  },
  async copy(text, b) {
    const w = b.dataset.w || (b.dataset.w = b.textContent);
    let ok = true;
    try { await navigator.clipboard.writeText(text) } catch (e) {
      const a = document.createElement('textarea'); a.value = text; (b.closest('dialog') || document.body).append(a); a.select(); ok = document.execCommand('copy'); a.remove();
    }
    b.textContent = ok ? 'Copied' : 'Copy blocked';
    setTimeout(() => b.textContent = w, 1400);
  }
};
