export const TICKER_HEIGHT = 28;

function usesViewport(element, position) {
  if (position === 'fixed') return element.offsetParent === null;

  if (position === 'absolute') {
    // Chromium reports BODY for the initial containing block. A positioned or
    // transformed body, however, already moves its absolute children with it.
    const parent = element.offsetParent;
    if (!parent) return true;
    if (parent !== document.body) return false;
    const body = getComputedStyle(parent);
    return body.position === 'static' && body.transform === 'none' &&
      body.translate === 'none' && body.rotate === 'none' && body.scale === 'none' &&
      body.perspective === 'none' && body.filter === 'none' &&
      body.contain === 'none' && body.willChange === 'auto';
  }

  if (position === 'sticky') {
    const root = document.documentElement;
    for (let parent = element.parentElement; parent && parent !== root; parent = parent.parentElement) {
      // BODY overflow propagates to the viewport when HTML has visible overflow.
      if (parent === document.body && getComputedStyle(root).overflow === 'visible') break;
      if (/^(auto|scroll|hidden|overlay)$/.test(getComputedStyle(parent).overflowY)) return false;
    }
    return true;
  }
  return false;
}

function shifted(value, delta) {
  return `calc(${value} + ${delta}px)`;
}

function pageOffsets(element, pageAlreadyShifted) {
  const offsets = {};
  const css = element.computedStyleMap();
  const isRoot = element === document.documentElement;
  const position = css.get('position').value;
  const viewport = usesViewport(element, position);

  if (isRoot) {
    const margin = css.get('margin-top');
    offsets['margin-top'] = shifted(margin.value === 'auto' ? '0px' : margin, TICKER_HEIGHT);
    const padding = css.get('scroll-padding-top');
    offsets['scroll-padding-top'] = shifted(padding.value === 'auto' ? '0px' : padding, TICKER_HEIGHT);
  } else if (viewport) {
    // Computed Style Map keeps 'auto' for bottom-only footers. getComputedStyle
    // can return their used pixel top and accidentally turn them into headers.
    const top = css.get('top');
    if (top.value !== 'auto') {
      const fraction = top.unit === 'percent' ? top.value / 100 : 0;
      offsets.top = shifted(top, TICKER_HEIGHT * (1 - fraction));
    }
  }

  // Percentage children of a resized shell follow it automatically. Explicit
  // viewport-height shells need to give back the strip at the bottom as well.
  const viewportBox = isRoot || (viewport && position !== 'sticky');
  for (const property of ['height', 'min-height']) {
    const size = css.get(property);
    const fullHeight = size.unit === 'px' && Math.abs(size.value - window.innerHeight) < 1;
    const viewportPercent = viewportBox && size.unit === 'percent' && size.value === 100;
    let fitsPanel = false;
    if (property === 'height' && size.unit === 'px' && size.value > window.innerHeight / 2 &&
        size.value < window.innerHeight && /^(auto|scroll|hidden|clip)$/.test(css.get('overflow-y').value)) {
      // Editors and list views commonly use calc(100dvh - headerHeight). Match
      // the page's bottom edge before shrinking, leaving floating widgets alone.
      const topPinned = viewportBox && css.get('top').value !== 'auto';
      if (!viewportBox || topPinned) {
        const bottom = element.getBoundingClientRect().bottom + (viewportBox ? 0 : window.scrollY);
        const expected = window.innerHeight + (pageAlreadyShifted && !viewportBox ? TICKER_HEIGHT : 0);
        fitsPanel = Math.abs(bottom - expected) < 1;
      }
    }
    if (fullHeight || viewportPercent || fitsPanel) offsets[property] = shifted(size, -TICKER_HEIGHT);
  }
  return offsets;
}

export function reserveTickerSpace(host) {
  const originals = new Map();
  const pending = new Set();
  let frame;

  function restore(element, properties) {
    for (const [name, { value, priority, applied }] of Object.entries(properties)) {
      // A framework may have replaced our inline declaration since the last pass.
      if (element.style.getPropertyValue(name) === applied &&
          element.style.getPropertyPriority(name) === 'important') {
        element.style.setProperty(name, value, priority);
      }
    }
    originals.delete(element);
  }

  function refresh() {
    frame = undefined;
    observer.disconnect();
    const roots = [...pending].filter(element => {
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (pending.has(parent)) return false;
      }
      return true;
    });
    pending.clear();
    for (const [element, properties] of originals) {
      if (!element.isConnected || roots.some(root => root.contains(element))) restore(element, properties);
    }

    // Batch style reads before writes. Each branch is measured with its site's
    // declarations restored, so resize and SPA updates cannot compound offsets.
    const changes = new Map();
    const pageAlreadyShifted = originals.has(document.documentElement);
    function measure(element) {
      if (!(element instanceof HTMLElement) || element === host) return;
      const offsets = pageOffsets(element, pageAlreadyShifted);
      if (Object.keys(offsets).length) changes.set(element, offsets);
    }
    for (const root of roots) {
      if (!root.isConnected) continue;
      measure(root);
      root.querySelectorAll('*').forEach(measure);
    }
    for (const [element, offsets] of changes) {
      const properties = {};
      for (const [name, offset] of Object.entries(offsets)) {
        const value = element.style.getPropertyValue(name);
        const priority = element.style.getPropertyPriority(name);
        element.style.setProperty(name, offset, 'important');
        properties[name] = { value, priority, applied: element.style.getPropertyValue(name) };
      }
      originals.set(element, properties);
    }
    if (!host.isConnected) document.documentElement.append(host);
    observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  }

  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(refresh);
  }

  function refreshPage() {
    pending.add(document.documentElement);
    schedule();
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      const target = record.target;
      if (target === host) continue;
      if (target.parentElement?.tagName === 'STYLE' || target.nodeName === 'STYLE' ||
          (target.nodeName === 'LINK' && target.relList.contains('stylesheet'))) {
        refreshPage();
      } else if (record.type === 'attributes') {
        pending.add(target);
      } else if (record.type === 'childList') {
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (!(node instanceof Element)) continue;
          if (node.matches('style, link[rel~="stylesheet"]')) refreshPage();
          else pending.add(node);
        }
      }
    }
    if (pending.size) schedule();
  });

  function stylesheetLoaded(event) {
    if (event.target.matches?.('link[rel~="stylesheet"]')) refreshPage();
  }

  pending.add(document.documentElement);
  refresh();
  window.addEventListener('resize', refreshPage);
  document.addEventListener('load', stylesheetLoaded, true);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', refreshPage);
    document.removeEventListener('load', stylesheetLoaded, true);
    for (const [element, properties] of originals) restore(element, properties);
  };
}
