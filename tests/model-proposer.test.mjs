import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { proposeModelsFromSpec } from '../core/model-proposer.mjs';

describe('Proposição Automática de Modelos (DER, MER e UML)', () => {
  it('gera versões iniciais coerentes de Casos de Uso, Classes, Sequência, Estados, DER e MER a partir dos requisitos', () => {
    const models = proposeModelsFromSpec({
      projectName: 'Sistema Clinica',
      blocks: {
        purposeAndPain: 'Gerenciar consultas médicas e pacientes sem planilhas manuais.',
        audienceAndSuccess: 'Recepcionista, Medico e Paciente',
        whatMustDo: 'Agendar consultas\nEmitir prontuario',
      },
      requirements: [
        { id: 'REQ-01', category: 'RF', obligation: 'Obrigatório', priority: 'MUST', title: 'Agendar consulta médica' },
        { id: 'REQ-02', category: 'RNF', obligation: 'Obrigatório', priority: 'MUST', title: 'Proteger dados de pacientes (LGPD)' },
      ],
    });

    assert.ok(models.useCases.includes('flowchart LR'));
    assert.ok(models.useCases.includes('Recepcionista'));
    assert.ok(models.useCases.includes('UC01: Agendar consulta'));
    assert.ok(models.useCases.includes('<<include>>'));

    assert.ok(models.classDiagram.includes('classDiagram'));
    assert.ok(models.sequenceDiagram.includes('sequenceDiagram'));
    assert.ok(models.stateDiagram.includes('stateDiagram-v2'));
    assert.ok(models.der.includes('erDiagram'));
    assert.ok(models.mer.includes('### Entidade:'));
    assert.ok(models.mer.includes('PK, NOT NULL'));
  });
});
