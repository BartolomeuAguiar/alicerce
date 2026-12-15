const STOP_WORDS = new Set([
  'para', 'como', 'sistema', 'usuario', 'usuário', 'usuarios', 'usuários', 'deve', 'fazer',
  'com', 'sem', 'uma', 'uns', 'umas', 'dos', 'das', 'que', 'por', 'entre', 'sobre', 'mais',
  'dados', 'controle', 'gestao', 'gestão', 'cadastro', 'listagem', 'relatorio', 'relatório',
  'validacao', 'validação', 'seguranca', 'segurança', 'acesso', 'login', 'autenticacao',
  'autenticação', 'principal', 'funcionalidade', 'obrigatorio', 'obrigatório', 'opcional',
]);

function toIdentifier(raw, fallback = 'Item') {
  const ascii = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9\s_-]/g, ' ')
    .trim();
  const parts = ascii.split(/[\s_-]+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  return parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join('')
    .slice(0, 28);
}

function toUpperSnake(pascalOrText) {
  return String(pascalOrText || 'ENTIDADE')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

function extractActors(audienceText) {
  const raw = String(audienceText || '').trim();
  if (!raw) return ['Usuario', 'Administrador'];

  const candidates = raw
    .split(/[,;/\n]|\be\b/i)
    .map((s) => s.replace(/^[-*]\s*/, '').trim())
    .filter((s) => s.length >= 3 && s.length <= 36);

  const actors = [];
  for (const c of candidates) {
    const firstWords = c.split(/\s+/).slice(0, 2).join(' ');
    const id = toIdentifier(firstWords, '');
    if (id && !actors.includes(id)) actors.push(id);
    if (actors.length >= 3) break;
  }
  return actors.length > 0 ? actors : ['Usuario', 'Administrador'];
}

function extractUseCaseTitles(spec) {
  const reqs = Array.isArray(spec?.requirements) ? spec.requirements : [];
  const titles = [];

  for (const r of reqs) {
    if (r.category === 'RNF') continue;
    const t = String(r.title || '').trim();
    if (t) titles.push({ id: r.id || `REQ-${titles.length + 1}`, title: t, optional: r.obligation === 'Opcional' });
  }

  const mustDoLines = String(spec?.blocks?.whatMustDo || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*]\s*/, '').trim())
    .filter(Boolean);

  for (const line of mustDoLines) {
    if (titles.length >= 5) break;
    if (!titles.some((x) => x.title.toLowerCase() === line.toLowerCase())) {
      titles.push({ id: `CAP-${titles.length + 1}`, title: line, optional: false });
    }
  }

  if (titles.length === 0) {
    titles.push({ id: 'REQ-01', title: 'Executar Operação Principal', optional: false });
  }
  return titles.slice(0, 6);
}

function extractDomainEntities(spec, useCases) {
  const entities = ['Usuario'];
  const combinedText = [
    spec?.projectName || '',
    spec?.blocks?.purposeAndPain || '',
    spec?.blocks?.whatMustDo || '',
    ...useCases.map((u) => u.title),
  ].join(' ');

  const words = combinedText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w.length >= 4);

  for (const w of words) {
    const lower = w.toLowerCase();
    if (STOP_WORDS.has(lower)) continue;
    if (/^(criar|listar|editar|excluir|validar|gerar|enviar|aprovar|buscar|calcular|exportar|gerenciar)$/i.test(lower)) {
      continue;
    }
    const singular = lower.endsWith('s') && lower.length > 5 ? lower.slice(0, -1) : lower;
    const pascal = toIdentifier(singular);
    if (pascal && !entities.includes(pascal)) {
      entities.push(pascal);
    }
    if (entities.length >= 4) break;
  }

  if (entities.length === 1) {
    entities.push(toIdentifier(spec?.projectName || 'Registro', 'Registro'));
  }
  return entities;
}

export function proposeModelsFromSpec(spec = {}) {
  const actors = extractActors(spec?.blocks?.audienceAndSuccess);
  const useCaseItems = extractUseCaseTitles(spec);
  const entities = extractDomainEntities(spec, useCaseItems);
  const primaryEntity = entities[1] || entities[0];
  const secondaryEntity = entities[2] || null;
  const hasRnf = (spec?.requirements || []).some((r) => r.category === 'RNF');

  // 1. Diagrama de Casos de Uso
  const actorLines = actors.map((a) => `    ${a}(["Ator: ${a}"])`);
  const ucNodes = useCaseItems.map((uc, idx) => {
    const code = `UC${String(idx + 1).padStart(2, '0')}`;
    const shortLabel = uc.title.length > 36 ? `${uc.title.slice(0, 33)}...` : uc.title;
    return `        ${code}(("${code}: ${shortLabel}"))`;
  });
  if (hasRnf) {
    ucNodes.push('        UC99(("UC-99: Validar Segurança e Borda"))');
  }
  const ucLinks = useCaseItems.map((uc, idx) => {
    const code = `UC${String(idx + 1).padStart(2, '0')}`;
    const actor = idx === useCaseItems.length - 1 && actors.length > 1 ? actors[1] : actors[0];
    return `    ${actor} --> ${code}`;
  });
  if (hasRnf && useCaseItems.length > 0) {
    ucLinks.push('    UC01 -. "<<include>>" .-> UC99');
  }

  const useCases = [
    'flowchart LR',
    ...actorLines,
    '    subgraph Sistema["Fronteira do Sistema"]',
    ...ucNodes,
    '    end',
    ...ucLinks,
  ].join('\n');

  // 2. Diagrama de Classes
  const classBlocks = entities.map((ent, idx) => {
    if (idx === 0) {
      return `    class ${ent} {
        +UUID id
        +String nome
        +String email
        +autenticar() Boolean
    }`;
    }
    return `    class ${ent} {
        +UUID id
        +String titulo
        +String status
        +DateTime criadoEm
        +validar() Boolean
        +salvar() void
    }`;
  });

  const classRels = [`    ${entities[0]} "1" --> "0..*" ${primaryEntity} : gerencia`];
  if (secondaryEntity) {
    classRels.push(`    ${primaryEntity} "1" *-- "0..*" ${secondaryEntity} : contem`);
  }

  const classDiagram = ['classDiagram', ...classBlocks, ...classRels].join('\n');

  // 3. Diagrama de Sequência (UML - Interação)
  const mainUcLabel = useCaseItems[0]?.title || 'Executar Operação Principal';
  const sequenceDiagram = `sequenceDiagram
    actor ${actors[0]}
    participant API as Controlador / API
    participant Svc as Servico${primaryEntity}
    participant Repo as Repositorio${primaryEntity}

    ${actors[0]}->>API: Solicitar (${mainUcLabel.slice(0, 34)})
    API->>Svc: validarEntrada(payload)
    alt Dados válidos
        Svc->>Repo: persistir(${primaryEntity})
        Repo-->>Svc: registroSalvo
        Svc-->>API: sucesso(200)
        API-->>${actors[0]}: Confirmação
    else Dados inválidos
        Svc-->>API: erroEstruturado(400)
        API-->>${actors[0]}: Mensagem de erro segura
    end`;

  // 4. Diagrama de Estados (UML - Comportamento)
  const stateDiagram = `stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> EmValidacao : submeter
    EmValidacao --> Aprovado : validarRegras
    EmValidacao --> Rejeitado : falhaValidacao
    Rejeitado --> Rascunho : corrigir
    Aprovado --> Arquivado : concluir
    Arquivado --> [*]`;

  // 5. DER (erDiagram)
  const uTable = toUpperSnake(entities[0]);
  const pTable = toUpperSnake(primaryEntity);
  const sTable = secondaryEntity ? toUpperSnake(secondaryEntity) : null;

  const derRels = [`    ${uTable} ||--o{ ${pTable} : "possui"`];
  if (sTable) {
    derRels.push(`    ${pTable} ||--o{ ${sTable} : "agrupa"`);
  }

  const derEntities = [
    `    ${uTable} {
        uuid id PK
        string nome
        string email UK
        timestamp criado_em
    }`,
    `    ${pTable} {
        uuid id PK
        uuid ${uTable.toLowerCase()}_id FK
        string titulo
        string status
        timestamp criado_em
    }`,
  ];

  if (sTable) {
    derEntities.push(`    ${sTable} {
        uuid id PK
        uuid ${pTable.toLowerCase()}_id FK
        string descricao
        timestamp criado_em
    }`);
  }

  const der = ['erDiagram', ...derRels, '', ...derEntities].join('\n');

  // 6. MER (Dicionário de Dados Markdown)
  const merSections = [
    `### Entidade: \`${uTable}\`
| Atributo | Tipo | Chave / Restrições | Descrição |
| :--- | :--- | :--- | :--- |
| \`id\` | \`UUID\` | \`PK, NOT NULL\` | Identificador único |
| \`nome\` | \`VARCHAR(120)\` | \`NOT NULL\` | Nome completo |
| \`email\` | \`VARCHAR(180)\` | \`UK, NOT NULL\` | E-mail único de identificação |
| \`criado_em\` | \`TIMESTAMP\` | \`NOT NULL, DEFAULT NOW()\` | Data de criação |`,
    `### Entidade: \`${pTable}\`
| Atributo | Tipo | Chave / Restrições | Descrição |
| :--- | :--- | :--- | :--- |
| \`id\` | \`UUID\` | \`PK, NOT NULL\` | Identificador único |
| \`${uTable.toLowerCase()}_id\` | \`UUID\` | \`FK -> ${uTable}(id), NOT NULL, ON DELETE RESTRICT\` | Referência ao responsável |
| \`titulo\` | \`VARCHAR(160)\` | \`NOT NULL\` | Título / nome principal |
| \`status\` | \`VARCHAR(30)\` | \`NOT NULL, CHECK (status IN ('RASCUNHO','EM_VALIDACAO','APROVADO','REJEITADO','ARQUIVADO'))\` | Estado atual |
| \`criado_em\` | \`TIMESTAMP\` | \`NOT NULL, DEFAULT NOW()\` | Data de criação |`,
  ];

  if (sTable) {
    merSections.push(`### Entidade: \`${sTable}\`
| Atributo | Tipo | Chave / Restrições | Descrição |
| :--- | :--- | :--- | :--- |
| \`id\` | \`UUID\` | \`PK, NOT NULL\` | Identificador único |
| \`${pTable.toLowerCase()}_id\` | \`UUID\` | \`FK -> ${pTable}(id), NOT NULL, ON DELETE CASCADE\` | Vínculo com ${pTable} |
| \`descricao\` | \`TEXT\` | \`NOT NULL\` | Detalhamento do item |
| \`criado_em\` | \`TIMESTAMP\` | \`NOT NULL, DEFAULT NOW()\` | Data de criação |`);
  }

  const relNotes = [
    '### Relacionamentos e Índices',
    `- **\`${uTable}\` (1) ── (0..N) \`${pTable}\`**: integridade referencial com \`ON DELETE RESTRICT\`.`,
  ];
  if (sTable) {
    relNotes.push(`- **\`${pTable}\` (1) ── (0..N) \`${sTable}\`**: composição com \`ON DELETE CASCADE\`.`);
  }
  relNotes.push(`- **Índices recomendados**: \`idx_${pTable.toLowerCase()}_${uTable.toLowerCase()}_id\` e índice único em \`${uTable}(email)\`.`);

  const mer = [...merSections, '', ...relNotes].join('\n\n');

  return {
    useCases,
    classDiagram,
    sequenceDiagram,
    stateDiagram,
    der,
    mer,
  };
}
