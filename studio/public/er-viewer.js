const SVG_NS = 'http://www.w3.org/2000/svg';

function mapCardinality(token, isRightSide) {
  const t = String(token || '').trim();
  if (t === '||' || t === '|') return '1';
  if (t === '|o' || t === 'o|') return '0..1';
  if (t === '}|' || t === '|{') return '1..N';
  if (t === '}o' || t === 'o{' || t === '}o' || t === 'o|') return '0..N';
  if (t.includes('{') || t.includes('}')) return t.includes('o') ? '0..N' : '1..N';
  if (t.includes('o')) return '0..1';
  return isRightSide ? 'N' : '1';
}

export function parseMermaidEr(code) {
  const entitiesMap = new Map();
  const relationships = [];
  let currentEntity = null;

  function ensureEntity(name) {
    const clean = String(name || '').trim();
    if (!clean) return null;
    if (!entitiesMap.has(clean)) {
      entitiesMap.set(clean, { name: clean, attributes: [] });
    }
    return entitiesMap.get(clean);
  }

  for (const rawLine of String(code || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || /^erDiagram\b/i.test(line)) continue;

    if (currentEntity) {
      if (line === '}') {
        currentEntity = null;
        continue;
      }
      const attrMatch = line.match(
        /^([A-Za-z0-9_()-]+)\s+([A-Za-z0-9_-]+)(?:\s+([A-Za-z0-9_,]+))?(?:\s+"([^"]*)")?/
      );
      if (attrMatch) {
        const keysRaw = (attrMatch[3] || '')
          .split(',')
          .map((k) => k.trim().toUpperCase())
          .filter((k) => ['PK', 'FK', 'UK'].includes(k));
        currentEntity.attributes.push({
          type: attrMatch[1],
          name: attrMatch[2],
          keys: keysRaw,
          comment: attrMatch[4] || '',
        });
      }
      continue;
    }

    const entityStart = line.match(/^([A-Za-z0-9_-]+)\s*\{\s*$/);
    if (entityStart) {
      currentEntity = ensureEntity(entityStart[1]);
      continue;
    }

    const relMatch = line.match(
      /^([A-Za-z0-9_-]+)\s+([|o}]{1,2})(?:--|\.\.)([|o{]{1,2})\s+([A-Za-z0-9_-]+)\s*:\s*(.+)$/
    );
    if (relMatch) {
      const from = relMatch[1];
      const leftCard = mapCardinality(relMatch[2], false);
      const rightCard = mapCardinality(relMatch[3], true);
      const to = relMatch[4];
      const label = relMatch[5].trim().replace(/^["']|["']$/g, '');
      ensureEntity(from);
      ensureEntity(to);
      relationships.push({ from, to, leftCard, rightCard, label });
    }
  }

  return {
    entities: Array.from(entitiesMap.values()),
    relationships,
  };
}

export function parseMerMarkdown(markdown) {
  const entities = [];
  const notes = [];
  let current = null;
  let inNotesSection = false;
  let inTable = false;

  for (const rawLine of String(markdown || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      inTable = false;
      continue;
    }

    const entityHeading = line.match(/^###\s+(?:Entidade:\s*)?`?([A-Za-z0-9_-]+)`?/i);
    if (entityHeading && !/Relacionamentos|Índices/i.test(line)) {
      inNotesSection = false;
      inTable = false;
      current = { name: entityHeading[1], columns: [] };
      entities.push(current);
      continue;
    }

    if (/^###\s+.*(?:Relacionamentos|Índices)/i.test(line)) {
      current = null;
      inNotesSection = true;
      inTable = false;
      continue;
    }

    if (current && line.startsWith('|')) {
      if (/^\|\s*:?-{2,}/.test(line) || /^\|\s*Atributo\s*\|/i.test(line)) {
        inTable = true;
        continue;
      }
      const cells = line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim().replace(/^`|`$/g, ''));
      if (cells.length >= 2 && inTable) {
        current.columns.push({
          name: cells[0] || '-',
          type: cells[1] || '-',
          constraints: cells[2] || '-',
          description: cells[3] || '',
        });
      }
      continue;
    }

    if (inNotesSection && /^[-*]\s+/.test(line)) {
      notes.push(line.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').replace(/`/g, ''));
    }
  }

  return { entities, notes };
}

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

export function renderDerSvg(
  container,
  erModel,
  { positions = new Map(), selectedEntity = null, onSelectEntity = null, zoom = 1 } = {}
) {
  while (container.firstChild) container.removeChild(container.firstChild);

  const entities = erModel?.entities || [];
  const relationships = erModel?.relationships || [];

  if (entities.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'subtitle';
    empty.textContent = 'Nenhuma entidade encontrada no código DER (erDiagram).';
    container.appendChild(empty);
    return null;
  }

  const CARD_W = 230;
  const HEADER_H = 32;
  const ROW_H = 22;
  const PAD_X = 48;
  const PAD_Y = 44;
  const GAP_X = 72;
  const GAP_Y = 56;
  const cols = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(entities.length))));

  const boxes = new Map();
  let maxX = 640;
  let maxY = 360;

  // Compute entity heights and default grid positions
  const rowHeights = [];
  entities.forEach((ent, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const h = HEADER_H + Math.max(1, ent.attributes.length) * ROW_H + 10;
    rowHeights[row] = Math.max(rowHeights[row] || 0, h);
  });

  entities.forEach((ent, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const h = HEADER_H + Math.max(1, ent.attributes.length) * ROW_H + 10;

    let defaultY = PAD_Y;
    for (let r = 0; r < row; r++) defaultY += (rowHeights[r] || 100) + GAP_Y;
    const defaultX = PAD_X + col * (CARD_W + GAP_X);

    const saved = positions.get(ent.name);
    const x = saved ? saved.x : defaultX;
    const y = saved ? saved.y : defaultY;
    if (!saved) positions.set(ent.name, { x, y });

    boxes.set(ent.name, { x, y, w: CARD_W, h, ent });
    maxX = Math.max(maxX, x + CARD_W + PAD_X);
    maxY = Math.max(maxY, y + h + PAD_Y);
  });

  const svg = svgEl('svg', {
    class: 'der-svg',
    viewBox: `0 0 ${Math.round(maxX / zoom)} ${Math.round(maxY / zoom)}`,
    width: '100%',
    height: Math.max(340, Math.min(680, Math.round(maxY))),
    role: 'img',
    'aria-label': 'Visualizador do Diagrama Entidade-Relacionamento',
  });

  const defs = svgEl('defs');
  const marker = svgEl('marker', {
    id: 'der-dot',
    viewBox: '0 0 8 8',
    refX: '4',
    refY: '4',
    markerWidth: '6',
    markerHeight: '6',
  });
  marker.appendChild(svgEl('circle', { cx: '4', cy: '4', r: '3', class: 'der-edge-dot' }));
  defs.appendChild(marker);
  svg.appendChild(defs);

  const edgesLayer = svgEl('g', { class: 'der-edges-layer' });
  const nodesLayer = svgEl('g', { class: 'der-nodes-layer' });
  svg.appendChild(edgesLayer);
  svg.appendChild(nodesLayer);

  function drawEdges() {
    while (edgesLayer.firstChild) edgesLayer.removeChild(edgesLayer.firstChild);
    for (const rel of relationships) {
      const a = boxes.get(rel.from);
      const b = boxes.get(rel.to);
      if (!a || !b) continue;

      const x1 = a.x + a.w / 2;
      const y1 = a.y + a.h / 2;
      const x2 = b.x + b.w / 2;
      const y2 = b.y + b.h / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;

      // Anchor points on box borders
      const startX = Math.abs(dx) > Math.abs(dy) ? (dx >= 0 ? a.x + a.w : a.x) : x1;
      const startY = Math.abs(dx) > Math.abs(dy) ? y1 : dy >= 0 ? a.y + a.h : a.y;
      const endX = Math.abs(dx) > Math.abs(dy) ? (dx >= 0 ? b.x : b.x + b.w) : x2;
      const endY = Math.abs(dx) > Math.abs(dy) ? y2 : dy >= 0 ? b.y : b.y + b.h;

      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;
      const isHighlighted =
        selectedEntity && (rel.from === selectedEntity || rel.to === selectedEntity);

      const g = svgEl('g', {
        class: isHighlighted ? 'der-edge der-edge-active' : 'der-edge',
      });

      const d =
        Math.abs(dx) > Math.abs(dy)
          ? `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`
          : `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`;

      g.appendChild(
        svgEl('path', {
          d,
          fill: 'none',
          'marker-start': 'url(#der-dot)',
          'marker-end': 'url(#der-dot)',
        })
      );

      // Cardinalities near endpoints
      const c1x = startX + (endX - startX) * 0.14;
      const c1y = startY + (endY - startY) * 0.14 - 6;
      const c2x = startX + (endX - startX) * 0.86;
      const c2y = startY + (endY - startY) * 0.86 - 6;
      g.appendChild(svgEl('text', { x: c1x, y: c1y, class: 'der-card-text' }, rel.leftCard));
      g.appendChild(svgEl('text', { x: c2x, y: c2y, class: 'der-card-text' }, rel.rightCard));

      if (rel.label) {
        const labelW = Math.max(46, rel.label.length * 6.8 + 14);
        g.appendChild(
          svgEl('rect', {
            x: midX - labelW / 2,
            y: midY - 10,
            width: labelW,
            height: 20,
            rx: 5,
            class: 'der-edge-label-bg',
          })
        );
        g.appendChild(
          svgEl(
            'text',
            { x: midX, y: midY + 4, 'text-anchor': 'middle', class: 'der-edge-label' },
            rel.label
          )
        );
      }

      edgesLayer.appendChild(g);
    }
  }

  drawEdges();

  for (const box of boxes.values()) {
    const isSel = selectedEntity === box.ent.name;
    const g = svgEl('g', {
      class: isSel ? 'der-entity der-entity-selected' : 'der-entity',
      transform: `translate(${box.x}, ${box.y})`,
    });

    g.appendChild(
      svgEl('rect', {
        x: 0,
        y: 0,
        width: box.w,
        height: box.h,
        rx: 8,
        class: 'der-entity-bg',
      })
    );
    g.appendChild(
      svgEl('rect', {
        x: 0,
        y: 0,
        width: box.w,
        height: HEADER_H,
        rx: 8,
        class: 'der-entity-header',
      })
    );
    g.appendChild(
      svgEl(
        'text',
        { x: 12, y: 21, class: 'der-entity-title' },
        box.ent.name
      )
    );

    if (box.ent.attributes.length === 0) {
      g.appendChild(
        svgEl('text', { x: 12, y: HEADER_H + 18, class: 'der-attr-type' }, '(sem atributos)')
      );
    } else {
      box.ent.attributes.forEach((attr, idx) => {
        const rowY = HEADER_H + 18 + idx * ROW_H;
        const keyBadge = attr.keys.length > 0 ? `[${attr.keys.join(',')}] ` : '';
        if (keyBadge) {
          g.appendChild(
            svgEl('text', { x: 10, y: rowY, class: 'der-attr-key' }, keyBadge)
          );
        }
        const nameX = keyBadge ? 10 + keyBadge.length * 6.5 : 12;
        g.appendChild(
          svgEl('text', { x: nameX, y: rowY, class: 'der-attr-name' }, attr.name)
        );
        g.appendChild(
          svgEl(
            'text',
            { x: box.w - 10, y: rowY, 'text-anchor': 'end', class: 'der-attr-type' },
            attr.type
          )
        );
      });
    }

    // Drag & select interaction
    let dragging = false;
    let moved = false;
    let startClientX = 0;
    let startClientY = 0;
    let origX = box.x;
    let origY = box.y;

    g.addEventListener('pointerdown', (e) => {
      dragging = true;
      moved = false;
      startClientX = e.clientX;
      startClientY = e.clientY;
      origX = box.x;
      origY = box.y;
      g.setPointerCapture?.(e.pointerId);
    });

    g.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startClientX;
      const dy = e.clientY - startClientY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      box.x = Math.max(8, Math.round(origX + dx));
      box.y = Math.max(8, Math.round(origY + dy));
      positions.set(box.ent.name, { x: box.x, y: box.y });
      g.setAttribute('transform', `translate(${box.x}, ${box.y})`);
      drawEdges();
    });

    g.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      if (!moved && typeof onSelectEntity === 'function') {
        onSelectEntity(selectedEntity === box.ent.name ? null : box.ent.name);
      }
    });

    nodesLayer.appendChild(g);
  }

  container.appendChild(svg);
  return svg;
}

function makeBadgeSpan(text) {
  const upper = text.toUpperCase();
  const span = document.createElement('span');
  span.className = 'mer-badge';
  if (upper.includes('PK')) span.classList.add('mer-badge-pk');
  else if (upper.includes('FK')) span.classList.add('mer-badge-fk');
  else if (upper.includes('UK')) span.classList.add('mer-badge-uk');
  span.textContent = text;
  return span;
}

export function renderMerView(
  container,
  merModel,
  { filterText = '', selectedEntity = null, onSelectEntity = null } = {}
) {
  while (container.firstChild) container.removeChild(container.firstChild);

  const entities = merModel?.entities || [];
  const notes = merModel?.notes || [];
  const query = String(filterText || '').trim().toLowerCase();

  if (entities.length === 0 && notes.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'subtitle';
    empty.textContent = 'Nenhuma entidade ou tabela encontrada no código MER.';
    container.appendChild(empty);
    return;
  }

  const filtered = entities.filter((ent) => {
    if (!query) return true;
    if (ent.name.toLowerCase().includes(query)) return true;
    return ent.columns.some(
      (c) => c.name.toLowerCase().includes(query) || c.type.toLowerCase().includes(query)
    );
  });

  for (const ent of filtered) {
    const card = document.createElement('article');
    card.className =
      selectedEntity === ent.name ? 'mer-entity-card mer-entity-selected' : 'mer-entity-card';

    const header = document.createElement('div');
    header.className = 'mer-entity-header';
    const title = document.createElement('strong');
    title.textContent = ent.name;
    header.appendChild(title);

    const countSpan = document.createElement('span');
    countSpan.className = 'subtitle';
    countSpan.textContent = `${ent.columns.length} atributo(s)`;
    header.appendChild(countSpan);

    header.addEventListener('click', () => {
      if (typeof onSelectEntity === 'function') {
        onSelectEntity(selectedEntity === ent.name ? null : ent.name);
      }
    });
    card.appendChild(header);

    const table = document.createElement('table');
    table.className = 'mer-table';
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    for (const h of ['Atributo', 'Tipo', 'Chaves / Restrições', 'Descrição']) {
      const th = document.createElement('th');
      th.textContent = h;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const col of ent.columns) {
      const tr = document.createElement('tr');
      const tdName = document.createElement('td');
      const code = document.createElement('code');
      code.textContent = col.name;
      tdName.appendChild(code);

      const tdType = document.createElement('td');
      tdType.textContent = col.type;

      const tdConst = document.createElement('td');
      const parts = String(col.constraints || '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length === 0) {
        tdConst.textContent = '-';
      } else {
        for (const part of parts) {
          tdConst.appendChild(makeBadgeSpan(part));
        }
      }

      const tdDesc = document.createElement('td');
      tdDesc.textContent = col.description || '-';

      tr.appendChild(tdName);
      tr.appendChild(tdType);
      tr.appendChild(tdConst);
      tr.appendChild(tdDesc);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    card.appendChild(table);
    container.appendChild(card);
  }

  if (notes.length > 0) {
    const notesBox = document.createElement('div');
    notesBox.className = 'mer-notes-card';
    const h4 = document.createElement('h4');
    h4.textContent = 'Relacionamentos, Integridade Referencial e Índices';
    notesBox.appendChild(h4);

    const ul = document.createElement('ul');
    ul.className = 'compact-list';
    for (const n of notes) {
      const li = document.createElement('li');
      li.textContent = n;
      ul.appendChild(li);
    }
    notesBox.appendChild(ul);
    container.appendChild(notesBox);
  }
}

export function exportSvgElement(svgElement, filename = 'der-diagrama.svg') {
  if (!svgElement || typeof XMLSerializer === 'undefined') return false;
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(svgElement);
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}
