---
name: test-strategy-tdd
description: Mapeia critérios de aceitação REQ-xx para testes unitários, integração e contrato, executa alicerce check tests multi-stack e garante ausência de mocks frágeis ou falsos verdes.
---

# Estratégia de Testes e Rastreabilidade (`REQ-xx`)

Use esta skill antes e durante a implementação (`sdd-implement`) para garantir que todo requisito crítico tenha cobertura real.

## Passos

1. **Mapear requisitos para testes**:
   - Para cada `REQ-xx` em `docs/specs/00-spec.md`, defina: cenário feliz, casos de borda, entradas inválidas e falhas esperadas.
2. **Pirâmide equilibrada**:
   - **Unitários**: lógica pura, regras de negócio, validadores e parsers (rápidos, sem rede).
   - **Integração/Contrato**: CLI, API REST/endpoints, leitura/escrita em arquivos temporários ou banco de teste.
   - **E2E (sob demanda/CI)**: fluxos principais de navegador com Playwright quando aplicável.
3. **Executar suíte unificada multi-stack**:
   ```bash
   alicerce check tests
   ```
4. **Anti-padrões proibidos**:
   - Nunca silenciar exceções em `catch` para o teste passar.
   - Nunca escrever testes que apenas replicam o mock sem exercitar o código real.
   - Sempre limpar diretórios temporários em blocos `finally` / `after`.
