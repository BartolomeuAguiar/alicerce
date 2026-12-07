---
name: a11y-perf-check
description: Verifica acessibilidade WCAG 2.1 AA (semântica, labels, contraste, teclado) e regressões de performance (bundle, imagens, render-blocking, queries N+1) em aplicações web.
---

# Acessibilidade (WCAG 2.1 AA) e Performance

Use esta skill em qualquer projeto com interface web ou componentes de UI antes da validação final.

## Checklist de Acessibilidade (WCAG 2.1 AA)

1. HTML semântico (`<header>`, `<nav>`, `<main>`, `<button>` em vez de `<div onclick>`).
2. Todos os inputs possuem `<label for="...">` ou `aria-label` válido; imagens possuem `alt` descritivo (ou `alt=""` se decorativas).
3. Contraste mínimo de `4.5:1` para texto normal e `3:1` para texto grande/ícones.
4. Fluxo completo navegável apenas com teclado (`Tab`, `Shift+Tab`, `Enter`, `Esc`) e foco visível preservado.
5. Atributos `lang` em `<html>` e `<meta name="viewport">` presentes (validado também por `alicerce check compat`).

## Checklist de Performance

1. Evite dependências pesadas desnecessárias no frontend (bundle enxuto).
2. Imagens otimizadas com `width`/`height` explícitos e `loading="lazy"` quando fora da dobra.
3. Sem loops bloqueantes na thread principal e sem queries N+1 no backend.
4. Quando o projeto tiver Playwright/Axe configurado, execute a suíte E2E + A11y antes de liberar a release.
