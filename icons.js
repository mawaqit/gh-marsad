/* <lu-i name="git-merge" size="16"> — renders a Lucide icon from the UMD global.
   Renders into a shadow root so React never sees the injected svg. */
(function () {
  function pascal(n) { return n.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(''); }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function build(node) {
    const [tag, attrs, children] = node;
    const el = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
    (children || []).forEach(c => el.appendChild(build(c)));
    return el;
  }
  class LuIcon extends HTMLElement {
    static get observedAttributes() { return ['name', 'size', 'stroke-width']; }
    connectedCallback() { this._render(); }
    disconnectedCallback() { if (this._t) { clearTimeout(this._t); this._t = null; } }
    attributeChangedCallback() { if (this.isConnected) this._render(); }
    _render() {
      if (!this._root) this._root = this.attachShadow({ mode: 'open' });
      const name = this.getAttribute('name') || '';
      const size = this.getAttribute('size') || '16';
      const sw = this.getAttribute('stroke-width') || '2';
      this.style.display = 'inline-flex';
      this.style.flex = 'none';
      this._root.innerHTML = '';
      const lib = window.lucide && window.lucide.icons;
      if (!lib) { const self = this; this._t = setTimeout(() => { if (self.isConnected) self._render(); }, 60); return; }
      let def = lib[pascal(name)] || lib[name];
      if (!def) { this.style.width = size + 'px'; this.style.height = size + 'px'; return; }
      let svg;
      if (typeof def[0] === 'string') svg = build(def);
      else {
        svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        def.forEach(c => svg.appendChild(build(c)));
      }
      svg.setAttribute('width', size); svg.setAttribute('height', size);
      svg.setAttribute('stroke-width', sw);
      svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('fill', 'none');
      this._root.appendChild(svg);
    }
  }
  if (!customElements.get('lu-i')) customElements.define('lu-i', LuIcon);
})();
