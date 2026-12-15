import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseMermaidEr, parseMerMarkdown } from '../studio/public/er-viewer.js';

describe('Visualizador DER & MER (Parsers)', () => {
  it('interpreta entidades, atributos PK/FK/UK e cardinalidades do erDiagram', () => {
    const der = `erDiagram
    USUARIO ||--o{ PEDIDO : "realiza"
    PEDIDO ||--|{ ITEM_PEDIDO : "possui"

    USUARIO {
        uuid id PK
        string email UK
    }

    PEDIDO {
        uuid id PK
        uuid usuario_id FK
        decimal total
    }

    ITEM_PEDIDO {
        uuid id PK
        uuid pedido_id FK
    }`;

    const model = parseMermaidEr(der);
    assert.equal(model.entities.length, 3);
    assert.equal(model.relationships.length, 2);

    const usuario = model.entities.find((e) => e.name === 'USUARIO');
    assert.equal(usuario.attributes.length, 2);
    assert.deepEqual(usuario.attributes[0].keys, ['PK']);
    assert.deepEqual(usuario.attributes[1].keys, ['UK']);

    assert.equal(model.relationships[0].from, 'USUARIO');
    assert.equal(model.relationships[0].to, 'PEDIDO');
    assert.equal(model.relationships[0].leftCard, '1');
    assert.equal(model.relationships[0].rightCard, '0..N');
    assert.equal(model.relationships[0].label, 'realiza');
    assert.equal(model.relationships[1].rightCard, '1..N');
  });

  it('interpreta entidades, colunas e notas de relacionamentos/índices do MER Markdown', () => {
    const mer = `### Entidade: \`USUARIO\`
| Atributo | Tipo | Chave / Restrições | Descrição |
| :--- | :--- | :--- | :--- |
| \`id\` | \`UUID\` | \`PK, NOT NULL\` | Identificador único |
| \`email\` | \`VARCHAR(180)\` | \`UK, NOT NULL\` | E-mail de acesso |

### Entidade: \`PEDIDO\`
| Atributo | Tipo | Chave / Restrições | Descrição |
| :--- | :--- | :--- | :--- |
| \`id\` | \`UUID\` | \`PK, NOT NULL\` | Identificador do pedido |
| \`usuario_id\` | \`UUID\` | \`FK -> USUARIO(id), ON DELETE RESTRICT\` | Autor |

### Relacionamentos e Índices
- **USUARIO (1) -- (0..N) PEDIDO**: restrição ON DELETE RESTRICT.
- **Índice recomendado**: idx_pedido_usuario_id em PEDIDO(usuario_id).
`;

    const parsed = parseMerMarkdown(mer);
    assert.equal(parsed.entities.length, 2);
    assert.equal(parsed.entities[0].name, 'USUARIO');
    assert.equal(parsed.entities[0].columns.length, 2);
    assert.equal(parsed.entities[0].columns[1].name, 'email');
    assert.equal(parsed.entities[1].name, 'PEDIDO');
    assert.equal(parsed.notes.length, 2);
  });
});
