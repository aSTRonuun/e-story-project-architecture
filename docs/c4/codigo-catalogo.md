# C4 — Diagrama de Código: serviço de Catálogo (nível 4)

> **Status na demonstração:** **desenho arquitetural (não implementado na demonstração)**. Conforme o [ADR-0002](../adr/0002-fronteiras-dos-servicos.md), o serviço de Catálogo (RF01, RF02, RF09) fica apenas no modelo C4; na demonstração, nome e preço vêm de uma tabela `produtos` seed lida como mock por Pedidos.

Detalha em **UML (diagrama de classes)** a estrutura prevista para o serviço de **Catálogo**, alinhada ao [workspace.dsl](workspace.dsl) e ao padrão Clean Architecture + Hexagonal ([ADR-0001](../adr/0001-estilo-arquitetural.md)).

## Visão 1 — Núcleo (`domain`, `ports`, `usecases`)

```mermaid
classDiagram
    namespace domain {
        class Produto {
            +id?: number
            +nome: string
            +descricao: string
            +preco: number
            +categoriaId: number
            +imagens: string[]
            +ativo: boolean
            +ativar() void
            +desativar() void
            +atualizarPreco(novoPreco: number) void
        }
        class Categoria {
            +id?: number
            +nome: string
            +slug: string
        }
    }

    namespace ports {
        class BuscarProdutosPorta {
            <<interface>>
            +executar(filtro: FiltroBusca) Promise~Produto[]~
        }
        class ConsultarProdutoPorta {
            <<interface>>
            +executar(produtoId: number) Promise~Produto~
        }
        class GerenciarCatalogoPorta {
            <<interface>>
            +criar(dados: DadosProduto) Promise~Produto~
            +atualizar(produtoId: number, dados: DadosProduto) Promise~Produto~
            +alterarStatus(produtoId: number, ativo: boolean) Promise~void~
        }
        class CatalogoRepositorio {
            <<interface>>
            +buscar(filtro: FiltroBusca) Promise~Produto[]~
            +buscarPorId(id: number) Promise~Produto~
            +salvar(produto: Produto) Promise~number~
            +atualizar(produto: Produto) Promise~void~
            +listarCategorias() Promise~Categoria[]~
        }
        class ArmazenamentoImagensPorta {
            <<interface>>
            +gravarImagem(produtoId: number, arquivo: Buffer, tipoMime: string) Promise~string~
            +obterUrls(produtoId: number) Promise~string[]~
        }
        class FiltroBusca {
            <<DTO>>
            +termo?: string
            +categoriaId?: number
            +apenasAtivos?: boolean
        }
        class DadosProduto {
            <<DTO>>
            +nome: string
            +descricao: string
            +preco: number
            +categoriaId: number
            +ativo?: boolean
        }
    }

    namespace usecases {
        class BuscarProdutos {
            -catalogoRepositorio: CatalogoRepositorio
            +executar(filtro: FiltroBusca) Promise~Produto[]~
        }
        class ConsultarDetalhesProduto {
            -catalogoRepositorio: CatalogoRepositorio
            -armazenamentoImagens: ArmazenamentoImagensPorta
            +executar(produtoId: number) Promise~Produto~
        }
        class GerenciarCatalogo {
            -catalogoRepositorio: CatalogoRepositorio
            -armazenamentoImagens: ArmazenamentoImagensPorta
            +criar(dados: DadosProduto) Promise~Produto~
            +atualizar(produtoId: number, dados: DadosProduto) Promise~Produto~
            +alterarStatus(produtoId: number, ativo: boolean) Promise~void~
        }
    }

    Produto --> Categoria : pertence a

    BuscarProdutos ..|> BuscarProdutosPorta : implementa
    ConsultarDetalhesProduto ..|> ConsultarProdutoPorta : implementa
    GerenciarCatalogo ..|> GerenciarCatalogoPorta : implementa

    BuscarProdutos --> CatalogoRepositorio : consulta
    BuscarProdutos ..> FiltroBusca : recebe
    BuscarProdutos ..> Produto : retorna

    ConsultarDetalhesProduto --> CatalogoRepositorio : busca
    ConsultarDetalhesProduto --> ArmazenamentoImagensPorta : obtem URLs
    ConsultarDetalhesProduto ..> Produto : retorna

    GerenciarCatalogo --> CatalogoRepositorio : persiste
    GerenciarCatalogo --> ArmazenamentoImagensPorta : grava imagens
    GerenciarCatalogo ..> DadosProduto : recebe
    GerenciarCatalogo ..> Produto : cria e atualiza

    CatalogoRepositorio ..> Produto : persiste
    CatalogoRepositorio ..> Categoria : lista
    CatalogoRepositorio ..> FiltroBusca : filtra
```

## Visão 2 — Adaptadores e Composição (`ports`, `adapters_in`, `adapters_out`, `infrastructure`)

```mermaid
classDiagram
    namespace ports {
        class BuscarProdutosPorta {
            <<interface>>
            +executar(filtro: FiltroBusca) Promise~Produto[]~
        }
        class ConsultarProdutoPorta {
            <<interface>>
            +executar(produtoId: number) Promise~Produto~
        }
        class GerenciarCatalogoPorta {
            <<interface>>
            +criar(dados: DadosProduto) Promise~Produto~
            +atualizar(produtoId: number, dados: DadosProduto) Promise~Produto~
            +alterarStatus(produtoId: number, ativo: boolean) Promise~void~
        }
        class CatalogoRepositorio {
            <<interface>>
            +buscar(filtro: FiltroBusca) Promise~Produto[]~
            +buscarPorId(id: number) Promise~Produto~
            +salvar(produto: Produto) Promise~number~
            +atualizar(produto: Produto) Promise~void~
            +listarCategorias() Promise~Categoria[]~
        }
        class ArmazenamentoImagensPorta {
            <<interface>>
            +gravarImagem(produtoId: number, arquivo: Buffer, tipoMime: string) Promise~string~
            +obterUrls(produtoId: number) Promise~string[]~
        }
    }

    namespace adapters_in {
        class RotaCatalogo {
            <<module>>
            -buscarProdutos: BuscarProdutosPorta
            -consultarProduto: ConsultarProdutoPorta
            -gerenciarCatalogo: GerenciarCatalogoPorta
            +GET_produtos(req, res, next) Promise~void~
            +GET_produto(req, res, next) Promise~void~
            +POST_produtos(req, res, next) Promise~void~
            +PATCH_produtoStatus(req, res, next) Promise~void~
        }
    }

    namespace adapters_out {
        class CatalogoRepositorioMysql {
            -pool: Pool
            +buscar(filtro: FiltroBusca) Promise~Produto[]~
            +buscarPorId(id: number) Promise~Produto~
            +salvar(produto: Produto) Promise~number~
            +atualizar(produto: Produto) Promise~void~
            +listarCategorias() Promise~Categoria[]~
        }
        class ArmazenamentoImagensS3 {
            -bucket: string
            -clienteS3: S3Client
            +gravarImagem(produtoId: number, arquivo: Buffer, tipoMime: string) Promise~string~
            +obterUrls(produtoId: number) Promise~string[]~
        }
    }

    namespace infrastructure {
        class ContainerCatalogo {
            <<module>>
            +criarApp() Promise~Express~
        }
    }

    RotaCatalogo --> BuscarProdutosPorta : chama
    RotaCatalogo --> ConsultarProdutoPorta : chama
    RotaCatalogo --> GerenciarCatalogoPorta : chama

    CatalogoRepositorioMysql ..|> CatalogoRepositorio : implementa
    ArmazenamentoImagensS3 ..|> ArmazenamentoImagensPorta : implementa

    ContainerCatalogo ..> CatalogoRepositorioMysql : cria
    ContainerCatalogo ..> ArmazenamentoImagensS3 : cria
    ContainerCatalogo ..> BuscarProdutosPorta : compoe BuscarProdutos
    ContainerCatalogo ..> ConsultarProdutoPorta : compoe ConsultarDetalhesProduto
    ContainerCatalogo ..> GerenciarCatalogoPorta : compoe GerenciarCatalogo
    ContainerCatalogo ..> RotaCatalogo : injeta portas
```

## Estrutura prevista (quando implementado)

| Classe / Interface / Módulo | Camada | Caminho previsto |
|---|---|---|
| `Produto`, `Categoria` | Domínio | `src/catalogo/domain/` |
| Portas (`BuscarProdutosPorta`, `ConsultarProdutoPorta`, `GerenciarCatalogoPorta`, `CatalogoRepositorio`, `ArmazenamentoImagensPorta`) e DTOs | Aplicação (portas) | `src/catalogo/application/ports/` |
| `BuscarProdutos`, `ConsultarDetalhesProduto`, `GerenciarCatalogo` | Aplicação (casos de uso) | `src/catalogo/application/usecases/` |
| `RotaCatalogo` | Adaptador de entrada (HTTP) | `src/catalogo/adapters/in/` |
| `CatalogoRepositorioMysql`, `ArmazenamentoImagensS3` | Adaptadores de saída (MySQL / S3) | `src/catalogo/adapters/out/` |
| `ContainerCatalogo` | Infraestrutura / Composição | `src/catalogo/infrastructure/` |

## Observações

- **Composição de disponibilidade (RF02, ADR-0006):** `Catálogo` não consulta `Estoque` diretamente para não criar acoplamento entre os dois serviços; o Front-end Web compõe os dados do produto (via `/produtos`) com a disponibilidade (via `/estoque`) passando pelo Nginx.
- **Armazenamento de imagens:** as imagens dos produtos ficam em bucket S3 acessado exclusivamente pela porta `ArmazenamentoImagensPorta`.
