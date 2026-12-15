import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseClassDiagramMermaid,
  parseSequenceMermaid,
  parseStateMermaid,
  parseUseCaseMermaid,
} from '../studio/public/uml-viewer.js';

describe('Visualizador UML (Parsers de Casos de Uso, Classes, Sequência e Estados)', () => {
  it('interpreta diagrama de Casos de Uso com atores, fronteira e <<include>>', () => {
    const code = `flowchart LR
    Usuario(["Ator: Usuário"])
    subgraph Sistema["Sistema de Vendas"]
        UC01(("UC-01: Realizar Pedido"))
        UC02(("UC-02: Validar Estoque"))
    end
    Usuario --> UC01
    UC01 -. "<<include>>" .-> UC02`;

    const model = parseUseCaseMermaid(code);
    assert.equal(model.systemName, 'Sistema de Vendas');
    assert.equal(model.actors.length, 1);
    assert.equal(model.actors[0].label, 'Usuário');
    assert.equal(model.useCases.length, 2);
    assert.equal(model.links.length, 2);
    assert.equal(model.links[1].type, 'stereotype');
    assert.equal(model.links[1].label, '<<include>>');
  });

  it('interpreta Diagrama de Classes, Sequência e Estados', () => {
    const cls = parseClassDiagramMermaid(`classDiagram
    class Pedido {
        +UUID id
        +validar() Boolean
    }
    Usuario "1" --> "0..*" Pedido : realiza`);
    assert.equal(cls.classes.length, 2);
    assert.equal(cls.relationships.length, 1);

    const seq = parseSequenceMermaid(`sequenceDiagram
    actor Usuario
    participant API as Controlador
    Usuario->>API: Enviar
    API-->>Usuario: 200 OK`);
    assert.equal(seq.participants.length, 2);
    assert.equal(seq.messages.length, 2);
    assert.equal(seq.messages[1].dashed, true);

    const st = parseStateMermaid(`stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> Aprovado : aprovar
    Aprovado --> [*]`);
    assert.deepEqual(st.states, ['Rascunho', 'Aprovado']);
    assert.equal(st.transitions.length, 3);
  });
});
