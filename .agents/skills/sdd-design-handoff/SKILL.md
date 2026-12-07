---
name: sdd-design-handoff
description: Organiza a fase de design antes da implementação: gera prompts para ferramentas visuais (Google Stitch/assets), documenta tokens e garante checklist de acessibilidade/responsividade em docs/design/.
---

# Design Handoff e Contratos Visuais

Use esta skill quando o projeto possuir interface gráfica (Web, Desktop ou Mobile) antes de implementar telas em código.

## Passos

1. **Ler `docs/specs/00-spec.md`** (bloco 5 — visual, público e plataformas-alvo).
2. **Gerar especificação visual e prompts estruturados**:
   - Crie `docs/design/design-brief.md` com: paleta (tokens de cor com contraste >= 4.5:1), tipografia, espaçamentos, estados vazios/erro/carregamento e breakpoints (`360px`, `768px`, `1280px`).
   - Gere prompts prontos e objetivos para ferramentas como Google Stitch / geradores de logo/assets, ligados às telas dos `REQ-xx`.
3. **Receber artefatos visuais**:
   - Salve referências, wireframes ou exports em `docs/design/` (nunca deixe lixo temporário na raiz).
4. **Checklist pré-código**:
   - Contraste WCAG 2.1 AA validado nos tokens.
   - Navegação por teclado e foco visível planejados.
   - Nenhuma tela inventada fora do escopo negativo da spec.
5. Mova o card de design no Kanban para `done` antes de liberar a fase `sdd-implement`.
