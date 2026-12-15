# Modelagem de Sistema (Padrão Sommerville)

> Artefato complementar a `docs/specs/00-spec.md`, seguindo as perspectivas de modelagem de sistema de Ian Sommerville (Contexto/Interação, Estrutura e Dados) e melhores práticas de coesão, baixo acoplamento, normalização (3FN) e rastreabilidade com `REQ-xx`.

## 1. Diagrama de Casos de Uso (Interação e Fronteira do Sistema)

> Boas práticas: delimite claramente a fronteira do sistema (`subgraph`), identifique todos os atores externos (humanos e sistemas integrados), use verbos no infinitivo nos casos de uso e aplique `<<include>>` para comportamento obrigatório compartilhado e `<<extend>>` para extensões opcionais.

```mermaid
flowchart LR
    Usuario(["Ator: Usuário Principal"])
    Admin(["Ator: Administrador"])

    subgraph Sistema["Fronteira do Sistema"]
        UC01(("UC-01: Autenticar / Acessar"))
        UC02(("UC-02: Executar Ação Principal"))
        UC03(("UC-03: Validar Regras"))
        UC04(("UC-04: Exportar Relatório"))
    end

    Usuario --> UC01
    Usuario --> UC02
    Admin --> UC04
    UC02 -. "<<include>>" .-> UC03
    UC04 -. "<<extend>>" .-> UC02
```

## 2. Diagrama de Classes (Estrutura e Responsabilidades)

> Boas práticas: separe entidades de domínio, serviços de aplicação e repositórios/interfaces; explicite visibilidade (`+` público, `-` privado, `#` protegido), tipos, métodos coesos e multiplicidades nos relacionamentos.

```mermaid
classDiagram
    class Usuario {
        +UUID id
        +String nome
        +String email
        -String senhaHash
        +autenticar() Boolean
    }

    class Pedido {
        +UUID id
        +DateTime criadoEm
        +String status
        +calcularTotal() Decimal
        +confirmar() void
    }

    class ItemPedido {
        +UUID id
        +Integer quantidade
        +Decimal precoUnitario
        +subtotal() Decimal
    }

    Usuario "1" --> "0..*" Pedido : realiza
    Pedido "1" *-- "1..*" ItemPedido : contem
```

## 3. Diagrama Entidade-Relacionamento — DER (Modelo Conceitual / Lógico)

> Boas práticas: aplique normalização até a 3ª Forma Normal (3FN), explicite chaves primárias (`PK`), chaves estrangeiras (`FK`) e chaves únicas (`UK`), e utilize cardinalidades exatas em notação Crow's Foot.

```mermaid
erDiagram
    USUARIO ||--o{ PEDIDO : "realiza"
    PEDIDO ||--|{ ITEM_PEDIDO : "possui"

    USUARIO {
        uuid id PK
        string nome
        string email UK
        timestamp criado_em
    }

    PEDIDO {
        uuid id PK
        uuid usuario_id FK
        string status
        decimal total
        timestamp criado_em
    }

    ITEM_PEDIDO {
        uuid id PK
        uuid pedido_id FK
        string descricao
        integer quantidade
        decimal preco_unitario
    }
```

## 4. Modelo Entidade-Relacionamento — MER (Dicionário de Dados e Restrições)

> Boas práticas: documente tipos exatos, nulabilidade, valores padrão, regras de integridade referencial (`ON DELETE` / `ON UPDATE`) e índices recomendados para consultas críticas.

### Entidade: `USUARIO`
| Atributo | Tipo | Chave / Restrições | Descrição |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Identificador único do usuário |
| `nome` | `VARCHAR(120)` | `NOT NULL` | Nome completo |
| `email` | `VARCHAR(180)` | `UK, NOT NULL` | E-mail único de acesso |
| `criado_em` | `TIMESTAMP` | `NOT NULL, DEFAULT NOW()` | Data de criação do registro |

### Entidade: `PEDIDO`
| Atributo | Tipo | Chave / Restrições | Descrição |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, NOT NULL` | Identificador único do pedido |
| `usuario_id` | `UUID` | `FK -> USUARIO(id), NOT NULL, ON DELETE RESTRICT` | Autor do pedido |
| `status` | `VARCHAR(30)` | `NOT NULL, CHECK (status IN ('ABERTO','CONFIRMADO','CANCELADO'))` | Estado atual do pedido |
| `total` | `DECIMAL(12,2)` | `NOT NULL, CHECK (total >= 0)` | Valor total consolidado |

### Relacionamentos e Índices
- **`USUARIO` (1) ── (0..N) `PEDIDO`**: um usuário pode realizar zero ou muitos pedidos; exclusão de usuário bloqueada se houver pedidos (`ON DELETE RESTRICT`).
- **`PEDIDO` (1) ── (1..N) `ITEM_PEDIDO`**: composição forte; exclusão em cascata (`ON DELETE CASCADE`).
- **Índices recomendados**: `idx_pedido_usuario_id` em `PEDIDO(usuario_id)` e índice único em `USUARIO(email)`.

## 5. Diagrama de Sequência (UML — Interação)

> Boas práticas: represente o fluxo principal do caso de uso núcleo entre ator, camada de controle/API, serviço de domínio e persistência, incluindo tratamento explícito de falha.

```mermaid
sequenceDiagram
    actor Usuario
    participant API as Controlador / API
    participant Svc as ServicoDominio
    participant Repo as Repositorio

    Usuario->>API: Enviar solicitação (payload)
    API->>Svc: validarEntrada(payload)
    alt Dados válidos
        Svc->>Repo: persistir(entidade)
        Repo-->>Svc: registroSalvo
        Svc-->>API: sucesso(200)
        API-->>Usuario: Confirmação
    else Dados inválidos
        Svc-->>API: erroEstruturado(400)
        API-->>Usuario: Erro sem expor detalhes internos
    end
```

## 6. Diagrama de Estados (UML — Comportamento)

> Boas práticas: documente o ciclo de vida da entidade principal com estado inicial, transições válidas, eventos gatilho e estado terminal.

```mermaid
stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> EmValidacao : submeter
    EmValidacao --> Aprovado : validarRegras
    EmValidacao --> Rejeitado : falhaValidacao
    Rejeitado --> Rascunho : corrigir
    Aprovado --> Arquivado : concluir
    Arquivado --> [*]
```

