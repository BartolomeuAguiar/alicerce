const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

function clearAndMessage(container, msg) {
  while (container.firstChild) container.removeChild(container.firstChild);
  const p = document.createElement('p');
  p.className = 'subtitle';
  p.textContent = msg;
  container.appendChild(p);
  return null;
}

function ensureArrowDefs(svg) {
  const defs = svgEl('defs');
  const marker = svgEl('marker', {
    id: 'uml-arrow',
    viewBox: '0 0 10 10',
    refX: '9',
    refY: '5',
    markerWidth: '7',
    markerHeight: '7',
    orient: 'auto-start-reverse',
  });
  marker.appendChild(svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', class: 'uml-arrow-head' }));
  defs.appendChild(marker);
  svg.appendChild(defs);
}

// 1. USE CASE PARSER & SVG RENDERER
export function parseUseCaseMermaid(code) {
  const actors = new Map();
  const useCases = new Map();
  const links = [];
  let systemName = 'Fronteira do Sistema';

  for (const rawLine of String(code || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || /^(?:flowchart|graph)\s+/i.test(line)) continue;

    const subMatch = line.match(/^subgraph\s+[A-Za-z0-9_-]+(?:\["([^"]+)"\])?/i);
    if (subMatch) {
      if (subMatch[1]) systemName = subMatch[1];
      continue;
    }
    if (line === 'end') continue;

    const actorMatch = line.match(/^([A-Za-z0-9_-]+)\(\["([^"]+)"\]\)/);
    if (actorMatch) {
      actors.set(actorMatch[1], {
        id: actorMatch[1],
        label: actorMatch[2].replace(/^Ator:\s*/i, '').trim(),
      });
      continue;
    }

    const ucMatch = line.match(/^([A-Za-z0-9_-]+)\(\("([^"]+)"\)\)/);
    if (ucMatch) {
      useCases.set(ucMatch[1], { id: ucMatch[1], label: ucMatch[2].trim() });
      continue;
    }

    const stereoMatch = line.match(/^([A-Za-z0-9_-]+)\s*-\.\s*"([^"]+)"\s*\.->\s*([A-Za-z0-9_-]+)/);
    if (stereoMatch) {
      links.push({
        from: stereoMatch[1],
        to: stereoMatch[3],
        type: 'stereotype',
        label: stereoMatch[2].trim(),
      });
      continue;
    }

    const assocMatch = line.match(/^([A-Za-z0-9_-]+)\s*--+>\s*([A-Za-z0-9_-]+)/);
    if (assocMatch) {
      links.push({
        from: assocMatch[1],
        to: assocMatch[2],
        type: 'association',
        label: '',
      });
    }
  }

  return {
    systemName,
    actors: Array.from(actors.values()),
    useCases: Array.from(useCases.values()),
    links,
  };
}

export function renderUseCaseSvg(container, model) {
  while (container.firstChild) container.removeChild(container.firstChild);
  const actors = model?.actors || [];
  const useCases = model?.useCases || [];
  const links = model?.links || [];

  if (actors.length === 0 && useCases.length === 0) {
    return clearAndMessage(container, 'Nenhum ator ou caso de uso encontrado no diagrama.');
  }

  const rowCount = Math.max(actors.length, useCases.length, 1);
  const width = 760;
  const height = Math.max(320, 80 + rowCount * 76);

  const svg = svgEl('svg', {
    class: 'uml-svg',
    viewBox: `0 0 ${width} ${height}`,
    width: '100%',
    height: Math.min(560, height),
    role: 'img',
    'aria-label': 'Diagrama de Casos de Uso UML',
  });
  ensureArrowDefs(svg);

  // System boundary box
  const sysX = 210;
  const sysY = 26;
  const sysW = 470;
  const sysH = height - 48;
  svg.appendChild(
    svgEl('rect', { x: sysX, y: sysY, width: sysW, height: sysH, rx: 12, class: 'uml-boundary' })
  );
  svg.appendChild(
    svgEl('text', { x: sysX + sysW / 2, y: sysY + 22, 'text-anchor': 'middle', class: 'uml-boundary-title' }, model.systemName || 'Sistema')
  );

  const nodeCoords = new Map();

  // Actors (stick figures on the left)
  const actorStep = (height - 70) / Math.max(1, actors.length);
  actors.forEach((actor, idx) => {
    const cx = 85;
    const cy = 65 + idx * actorStep;
    nodeCoords.set(actor.id, { x: cx + 24, y: cy + 12 });

    const g = svgEl('g', { class: 'uml-actor' });
    g.appendChild(svgEl('circle', { cx, cy: cy - 10, r: 10, class: 'uml-stick' }));
    g.appendChild(svgEl('line', { x1: cx, y1: cy, x2: cx, y2: cy + 22, class: 'uml-stick' }));
    g.appendChild(svgEl('line', { x1: cx - 14, y1: cy + 8, x2: cx + 14, y2: cy + 8, class: 'uml-stick' }));
    g.appendChild(svgEl('line', { x1: cx, y1: cy + 22, x2: cx - 11, y2: cy + 36, class: 'uml-stick' }));
    g.appendChild(svgEl('line', { x1: cx, y1: cy + 22, x2: cx + 11, y2: cy + 36, class: 'uml-stick' }));
    g.appendChild(svgEl('text', { x: cx, y: cy + 52, 'text-anchor': 'middle', class: 'uml-label' }, actor.label));
    svg.appendChild(g);
  });

  // Use Cases (ellipses inside system boundary)
  const ucStep = (sysH - 55) / Math.max(1, useCases.length);
  useCases.forEach((uc, idx) => {
    const cx = sysX + (idx % 2 === 0 ? 180 : 310);
    const cy = sysY + 62 + idx * ucStep;
    const rx = 128;
    const ry = 24;
    nodeCoords.set(uc.id, { x: cx, y: cy, rx, ry });

    const g = svgEl('g', { class: 'uml-usecase' });
    g.appendChild(svgEl('ellipse', { cx, cy, rx, ry, class: 'uml-uc-ellipse' }));
    const shortText = uc.label.length > 34 ? `${uc.label.slice(0, 31)}...` : uc.label;
    g.appendChild(svgEl('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'uml-uc-text' }, shortText));
    svg.appendChild(g);
  });

  // Links
  for (const link of links) {
    const a = nodeCoords.get(link.from);
    const b = nodeCoords.get(link.to);
    if (!a || !b) continue;
    const x1 = a.rx ? a.x + (b.x > a.x ? a.rx * 0.6 : -a.rx * 0.6) : a.x;
    const y1 = a.y;
    const x2 = b.rx ? b.x - (b.x > x1 ? b.rx : -b.rx) : b.x;
    const y2 = b.y;

    const isStereo = link.type === 'stereotype';
    svg.appendChild(
      svgEl('line', {
        x1,
        y1,
        x2,
        y2,
        class: isStereo ? 'uml-edge-dashed' : 'uml-edge',
        'marker-end': isStereo ? 'url(#uml-arrow)' : null,
      })
    );
    if (link.label) {
      svg.appendChild(
        svgEl('text', { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 5, 'text-anchor': 'middle', class: 'uml-stereo-label' }, link.label)
      );
    }
  }

  container.appendChild(svg);
  return svg;
}

// 2. CLASS DIAGRAM PARSER & SVG RENDERER
export function parseClassDiagramMermaid(code) {
  const classesMap = new Map();
  const relationships = [];
  let current = null;

  function ensureClass(name) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    if (!classesMap.has(clean)) classesMap.set(clean, { name: clean, attributes: [], methods: [] });
    return classesMap.get(clean);
  }

  for (const rawLine of String(code || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || /^classDiagram\b/i.test(line)) continue;

    if (current) {
      if (line === '}') {
        current = null;
        continue;
      }
      if (line.includes('(') && line.includes(')')) current.methods.push(line);
      else current.attributes.push(line);
      continue;
    }

    const startMatch = line.match(/^class\s+([A-Za-z0-9_-]+)\s*\{\s*$/);
    if (startMatch) {
      current = ensureClass(startMatch[1]);
      continue;
    }

    const relMatch = line.match(/^([A-Za-z0-9_-]+)\s+(?:"([^"]+)"\s+)?([<|*o.>-]+)\s+(?:"([^"]+)"\s+)?([A-Za-z0-9_-]+)(?:\s*:\s*(.+))?$/);
    if (relMatch) {
      ensureClass(relMatch[1]);
      ensureClass(relMatch[5]);
      relationships.push({
        from: relMatch[1],
        fromCard: relMatch[2] || '',
        toCard: relMatch[4] || '',
        to: relMatch[5],
        label: (relMatch[6] || '').trim(),
      });
    }
  }

  return { classes: Array.from(classesMap.values()), relationships };
}

export function renderClassSvg(container, model) {
  while (container.firstChild) container.removeChild(container.firstChild);
  const classes = model?.classes || [];
  if (classes.length === 0) {
    return clearAndMessage(container, 'Nenhuma classe encontrada no Diagrama de Classes.');
  }

  const CARD_W = 220;
  const cols = Math.max(1, Math.min(3, classes.length));
  const boxes = new Map();
  let maxX = 500;
  let maxY = 260;

  classes.forEach((cls, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const attrH = Math.max(1, cls.attributes.length) * 18 + 8;
    const methH = Math.max(1, cls.methods.length) * 18 + 8;
    const h = 30 + attrH + methH;
    const x = 36 + col * (CARD_W + 64);
    const y = 32 + row * (h + 56);
    boxes.set(cls.name, { x, y, w: CARD_W, h, attrH, cls });
    maxX = Math.max(maxX, x + CARD_W + 40);
    maxY = Math.max(maxY, y + h + 40);
  });

  const svg = svgEl('svg', {
    class: 'uml-svg',
    viewBox: `0 0 ${maxX} ${maxY}`,
    width: '100%',
    height: Math.min(540, Math.max(300, maxY)),
    role: 'img',
    'aria-label': 'Diagrama de Classes UML',
  });
  ensureArrowDefs(svg);

  for (const rel of model.relationships || []) {
    const a = boxes.get(rel.from);
    const b = boxes.get(rel.to);
    if (!a || !b) continue;
    const x1 = a.x + a.w;
    const y1 = a.y + a.h / 2;
    const x2 = b.x;
    const y2 = b.y + b.h / 2;
    svg.appendChild(svgEl('line', { x1, y1, x2, y2, class: 'uml-edge', 'marker-end': 'url(#uml-arrow)' }));
    if (rel.label) {
      svg.appendChild(svgEl('text', { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 6, 'text-anchor': 'middle', class: 'uml-stereo-label' }, rel.label));
    }
  }

  for (const box of boxes.values()) {
    const g = svgEl('g', { transform: `translate(${box.x}, ${box.y})` });
    g.appendChild(svgEl('rect', { x: 0, y: 0, width: box.w, height: box.h, rx: 6, class: 'der-entity-bg' }));
    g.appendChild(svgEl('rect', { x: 0, y: 0, width: box.w, height: 30, rx: 6, class: 'der-entity-header' }));
    g.appendChild(svgEl('text', { x: box.w / 2, y: 20, 'text-anchor': 'middle', class: 'der-entity-title' }, box.cls.name));
    g.appendChild(svgEl('line', { x1: 0, y1: 30 + box.attrH, x2: box.w, y2: 30 + box.attrH, class: 'uml-divider' }));

    box.cls.attributes.forEach((a, i) => {
      g.appendChild(svgEl('text', { x: 10, y: 48 + i * 18, class: 'der-attr-name' }, a));
    });
    box.cls.methods.forEach((m, i) => {
      g.appendChild(svgEl('text', { x: 10, y: 30 + box.attrH + 18 + i * 18, class: 'der-attr-type' }, m));
    });
    svg.appendChild(g);
  }

  container.appendChild(svg);
  return svg;
}

// 3. SEQUENCE DIAGRAM PARSER & SVG RENDERER
export function parseSequenceMermaid(code) {
  const participants = [];
  const pMap = new Map();
  const messages = [];

  function ensureParticipant(id, label = null, kind = 'participant') {
    if (!pMap.has(id)) {
      const obj = { id, label: label || id, kind };
      pMap.set(id, obj);
      participants.push(obj);
    }
    return pMap.get(id);
  }

  for (const rawLine of String(code || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || /^sequenceDiagram\b/i.test(line)) continue;
    if (/^(?:alt|else|end|opt|loop)\b/i.test(line)) continue;

    const pMatch = line.match(/^(actor|participant)\s+([A-Za-z0-9_-]+)(?:\s+as\s+(.+))?$/i);
    if (pMatch) {
      ensureParticipant(pMatch[2], pMatch[3]?.trim() || pMatch[2], pMatch[1].toLowerCase());
      continue;
    }

    const msgMatch = line.match(/^([A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*)\s*(--?>>?)\s*([A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*)\s*:\s*(.+)$/);
    if (msgMatch) {
      ensureParticipant(msgMatch[1]);
      ensureParticipant(msgMatch[3]);
      messages.push({
        from: msgMatch[1],
        dashed: msgMatch[2].startsWith('--'),
        to: msgMatch[3],
        text: msgMatch[4].trim(),
      });
    }
  }

  return { participants, messages };
}

export function renderSequenceSvg(container, model) {
  while (container.firstChild) container.removeChild(container.firstChild);
  const participants = model?.participants || [];
  const messages = model?.messages || [];
  if (participants.length === 0) {
    return clearAndMessage(container, 'Nenhum participante encontrado no Diagrama de Sequência.');
  }

  const colW = 170;
  const width = Math.max(600, 60 + participants.length * colW);
  const height = Math.max(300, 120 + messages.length * 42);

  const svg = svgEl('svg', {
    class: 'uml-svg',
    viewBox: `0 0 ${width} ${height}`,
    width: '100%',
    height: Math.min(540, height),
    role: 'img',
    'aria-label': 'Diagrama de Sequência UML',
  });
  ensureArrowDefs(svg);

  const pX = new Map();
  participants.forEach((p, idx) => {
    const cx = 95 + idx * colW;
    pX.set(p.id, cx);
    svg.appendChild(svgEl('rect', { x: cx - 64, y: 20, width: 128, height: 34, rx: 6, class: 'der-entity-header' }));
    svg.appendChild(svgEl('text', { x: cx, y: 41, 'text-anchor': 'middle', class: 'der-entity-title' }, p.label));
    svg.appendChild(svgEl('line', { x1: cx, y1: 54, x2: cx, y2: height - 24, class: 'uml-lifeline' }));
  });

  messages.forEach((m, idx) => {
    const x1 = pX.get(m.from);
    const x2 = pX.get(m.to);
    if (x1 === undefined || x2 === undefined) return;
    const y = 90 + idx * 40;
    svg.appendChild(
      svgEl('line', {
        x1,
        y1: y,
        x2,
        y2: y,
        class: m.dashed ? 'uml-edge-dashed' : 'uml-edge',
        'marker-end': 'url(#uml-arrow)',
      })
    );
    svg.appendChild(
      svgEl('text', { x: (x1 + x2) / 2, y: y - 6, 'text-anchor': 'middle', class: 'uml-label' }, m.text)
    );
  });

  container.appendChild(svg);
  return svg;
}

// 4. STATE DIAGRAM PARSER & SVG RENDERER
export function parseStateMermaid(code) {
  const statesSet = new Set();
  const transitions = [];

  for (const rawLine of String(code || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || /^stateDiagram/i.test(line)) continue;

    const transMatch = line.match(/^(\[\*\]|[A-Za-z0-9_-]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_-]+)(?:\s*:\s*(.+))?$/);
    if (transMatch) {
      const from = transMatch[1];
      const to = transMatch[2];
      if (from !== '[*]') statesSet.add(from);
      if (to !== '[*]') statesSet.add(to);
      transitions.push({ from, to, label: (transMatch[3] || '').trim() });
    }
  }

  return { states: Array.from(statesSet), transitions };
}

export function renderStateSvg(container, model) {
  while (container.firstChild) container.removeChild(container.firstChild);
  const states = model?.states || [];
  const transitions = model?.transitions || [];
  if (states.length === 0) {
    return clearAndMessage(container, 'Nenhum estado encontrado no Diagrama de Estados.');
  }

  const cols = Math.max(1, Math.min(3, states.length));
  const width = Math.max(600, 120 + cols * 200);
  const rows = Math.ceil(states.length / cols);
  const height = Math.max(280, 110 + rows * 95);

  const svg = svgEl('svg', {
    class: 'uml-svg',
    viewBox: `0 0 ${width} ${height}`,
    width: '100%',
    height: Math.min(480, height),
    role: 'img',
    'aria-label': 'Diagrama de Estados UML',
  });
  ensureArrowDefs(svg);

  const coords = new Map();
  coords.set('[*]', { x: 46, y: 74, isTerminal: true });
  svg.appendChild(svgEl('circle', { cx: 46, cy: 74, r: 10, class: 'uml-state-start' }));

  states.forEach((st, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = 100 + col * 190;
    const y = 52 + row * 95;
    const w = 136;
    const h = 42;
    coords.set(st, { x: x + w / 2, y: y + h / 2, w, h });

    svg.appendChild(svgEl('rect', { x, y, width: w, height: h, rx: 14, class: 'der-entity-bg' }));
    svg.appendChild(svgEl('text', { x: x + w / 2, y: y + 25, 'text-anchor': 'middle', class: 'uml-label' }, st));
  });

  for (const t of transitions) {
    const a = coords.get(t.from);
    const b = coords.get(t.to);
    if (!a || !b || (t.from === '[*]' && t.to === '[*]')) continue;
    const target = t.to === '[*]' ? { x: b.x, y: b.y } : b;
    svg.appendChild(
      svgEl('line', {
        x1: a.x,
        y1: a.y,
        x2: target.x,
        y2: target.y,
        class: 'uml-edge',
        'marker-end': 'url(#uml-arrow)',
      })
    );
    if (t.label) {
      svg.appendChild(
        svgEl('text', { x: (a.x + target.x) / 2, y: (a.y + target.y) / 2 - 6, 'text-anchor': 'middle', class: 'uml-stereo-label' }, t.label)
      );
    }
  }

  container.appendChild(svg);
  return svg;
}
