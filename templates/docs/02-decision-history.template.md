# Histórico de Mudanças e Decisões Validadas

> **Regra obrigatória para agentes e desenvolvedores**: consulte este arquivo **antes** de propor novas soluções arquiteturais, refatorações ou mudanças de requisitos. Nunca reutilize abordagens registradas na seção de **Mudanças Rejeitadas / Que Não Deram Certo**.

## 1. Mudanças Aceitas e Validadas pelo Usuário (Boas Práticas Confirmadas)

| Data | Contexto / Requisito | Solução / Mudança Aplicada | Motivo da Aprovação / Evidência |
| :--- | :--- | :--- | :--- |
| _YYYY-MM-DD_ | _Ex.: REQ-01 / Autenticação_ | _Ex.: Validação de sessão com cookie HttpOnly + SameSite=Lax_ | _Testado e aprovado pelo usuário em QA guiado_ |

## 2. Mudanças Rejeitadas / Práticas que Não Deram Certo (NÃO Reutilizar)

> Registre aqui qualquer solução tentada que falhou, gerou regressão, violou restrições ou foi explicitamente rejeitada pelo usuário, para impedir que agentes repitam o mesmo erro em ciclos futuros.

| Data | Contexto / Requisito | Solução Tentada / Rejeitada | Motivo da Falha ou Rejeição | Alternativa Adotada |
| :--- | :--- | :--- | :--- | :--- |
| _YYYY-MM-DD_ | _Ex.: REQ-03 / Persistência_ | _Ex.: Armazenamento em localStorage sem validação_ | _Rejeitado por risco de XSS e perda de integridade_ | _Persistência via API local validada na borda_ |
