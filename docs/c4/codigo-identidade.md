# C4 — Diagrama de Código: serviço de Identidade (nível 4)

> **Status na demonstração:** **desenho arquitetural (não implementado na demonstração)**. Conforme o [ADR-0002](../adr/0002-fronteiras-dos-servicos.md) e o [ADR-0006](../adr/0006-api-gateway-nginx.md), cadastro, login e validação de token (RF03) ficam fora da demonstração (que usa `clienteId` enviado pelo front-end).

Detalha em **UML (diagrama de classes)** a estrutura prevista para o serviço de **Identidade**, alinhada ao [workspace.dsl](workspace.dsl) e ao padrão Clean Architecture + Hexagonal ([ADR-0001](../adr/0001-estilo-arquitetural.md)).

## Visão 1 — Núcleo (`domain`, `ports`, `usecases`)

```mermaid
classDiagram
    namespace domain {
        class Usuario {
            +id?: number
            +nome: string
            +email: string
            +senhaHash: string
            +perfil: PerfilUsuario
            +criadoEm?: Date
            +criar(dados) Usuario$
            +ehAdministrador() boolean
        }
        class PerfilUsuario {
            <<enumeration>>
            CLIENTE
            ADMIN
        }
    }

    namespace ports {
        class CadastrarClientePorta {
            <<interface>>
            +executar(dados: DadosCadastro) Promise~UsuarioPublico~
        }
        class AutenticarUsuarioPorta {
            <<interface>>
            +executar(credenciais: Credenciais) Promise~TokenAcesso~
        }
        class ValidarTokenPorta {
            <<interface>>
            +executar(token: string) Promise~ClaimsToken~
        }
        class UsuarioRepositorio {
            <<interface>>
            +buscarPorEmail(email: string) Promise~Usuario~
            +buscarPorId(id: number) Promise~Usuario~
            +salvar(usuario: Usuario) Promise~number~
        }
        class ProvedorToken {
            <<interface>>
            +gerar(claims: ClaimsToken) Promise~string~
            +verificar(token: string) Promise~ClaimsToken~
        }
        class HashSenha {
            <<interface>>
            +gerar(senhaPlana: string) Promise~string~
            +comparar(senhaPlana: string, hash: string) Promise~boolean~
        }
        class DadosCadastro {
            <<DTO>>
            +nome: string
            +email: string
            +senha: string
        }
        class UsuarioPublico {
            <<DTO>>
            +id: number
            +nome: string
            +email: string
            +perfil: PerfilUsuario
        }
        class Credenciais {
            <<DTO>>
            +email: string
            +senha: string
        }
        class TokenAcesso {
            <<DTO>>
            +token: string
            +expiraEm: number
        }
        class ClaimsToken {
            <<DTO>>
            +sub: string
            +perfil: PerfilUsuario
            +exp: number
        }
    }

    namespace usecases {
        class CadastrarCliente {
            -usuarioRepositorio: UsuarioRepositorio
            -hashSenha: HashSenha
            +executar(dados: DadosCadastro) Promise~UsuarioPublico~
        }
        class AutenticarUsuario {
            -usuarioRepositorio: UsuarioRepositorio
            -hashSenha: HashSenha
            -provedorToken: ProvedorToken
            +executar(credenciais: Credenciais) Promise~TokenAcesso~
        }
        class ValidarToken {
            -provedorToken: ProvedorToken
            +executar(token: string) Promise~ClaimsToken~
        }
    }

    Usuario --> PerfilUsuario
    UsuarioPublico --> PerfilUsuario
    ClaimsToken --> PerfilUsuario

    CadastrarCliente ..|> CadastrarClientePorta : implementa
    AutenticarUsuario ..|> AutenticarUsuarioPorta : implementa
    ValidarToken ..|> ValidarTokenPorta : implementa

    CadastrarCliente --> UsuarioRepositorio : persiste
    CadastrarCliente --> HashSenha : gera hash
    CadastrarCliente ..> Usuario : cria
    CadastrarCliente ..> DadosCadastro : recebe
    CadastrarCliente ..> UsuarioPublico : retorna

    AutenticarUsuario --> UsuarioRepositorio : busca
    AutenticarUsuario --> HashSenha : confere
    AutenticarUsuario --> ProvedorToken : emite
    AutenticarUsuario ..> Credenciais : recebe
    AutenticarUsuario ..> TokenAcesso : retorna
    AutenticarUsuario ..> ClaimsToken : monta

    ValidarToken --> ProvedorToken : verifica
    ValidarToken ..> ClaimsToken : retorna

    UsuarioRepositorio ..> Usuario : persiste
    ProvedorToken ..> ClaimsToken : assina e valida
```

## Visão 2 — Adaptadores e Composição (`ports`, `adapters_in`, `adapters_out`, `infrastructure`)

```mermaid
classDiagram
    namespace ports {
        class CadastrarClientePorta {
            <<interface>>
            +executar(dados: DadosCadastro) Promise~UsuarioPublico~
        }
        class AutenticarUsuarioPorta {
            <<interface>>
            +executar(credenciais: Credenciais) Promise~TokenAcesso~
        }
        class ValidarTokenPorta {
            <<interface>>
            +executar(token: string) Promise~ClaimsToken~
        }
        class UsuarioRepositorio {
            <<interface>>
            +buscarPorEmail(email: string) Promise~Usuario~
            +buscarPorId(id: number) Promise~Usuario~
            +salvar(usuario: Usuario) Promise~number~
        }
        class ProvedorToken {
            <<interface>>
            +gerar(claims: ClaimsToken) Promise~string~
            +verificar(token: string) Promise~ClaimsToken~
        }
        class HashSenha {
            <<interface>>
            +gerar(senhaPlana: string) Promise~string~
            +comparar(senhaPlana: string, hash: string) Promise~boolean~
        }
    }

    namespace adapters_in {
        class RotaIdentidade {
            <<module>>
            -cadastrarCliente: CadastrarClientePorta
            -autenticarUsuario: AutenticarUsuarioPorta
            -validarToken: ValidarTokenPorta
            +POST_usuarios(req, res, next) Promise~void~
            +POST_login(req, res, next) Promise~void~
            +GET_validarToken(req, res, next) Promise~void~
        }
    }

    namespace adapters_out {
        class UsuarioRepositorioMysql {
            -pool: Pool
            +buscarPorEmail(email: string) Promise~Usuario~
            +buscarPorId(id: number) Promise~Usuario~
            +salvar(usuario: Usuario) Promise~number~
        }
        class ProvedorTokenJwt {
            -segredo: string
            -expiracaoSegundos: number
            +gerar(claims: ClaimsToken) Promise~string~
            +verificar(token: string) Promise~ClaimsToken~
        }
        class HashSenhaBcrypt {
            -custoSalt: number
            +gerar(senhaPlana: string) Promise~string~
            +comparar(senhaPlana: string, hash: string) Promise~boolean~
        }
    }

    namespace infrastructure {
        class ContainerIdentidade {
            <<module>>
            +criarApp() Promise~Express~
        }
    }

    RotaIdentidade --> CadastrarClientePorta : chama
    RotaIdentidade --> AutenticarUsuarioPorta : chama
    RotaIdentidade --> ValidarTokenPorta : chama

    UsuarioRepositorioMysql ..|> UsuarioRepositorio : implementa
    ProvedorTokenJwt ..|> ProvedorToken : implementa
    HashSenhaBcrypt ..|> HashSenha : implementa

    ContainerIdentidade ..> UsuarioRepositorioMysql : cria
    ContainerIdentidade ..> ProvedorTokenJwt : cria
    ContainerIdentidade ..> HashSenhaBcrypt : cria
    ContainerIdentidade ..> CadastrarClientePorta : compoe CadastrarCliente
    ContainerIdentidade ..> AutenticarUsuarioPorta : compoe AutenticarUsuario
    ContainerIdentidade ..> ValidarTokenPorta : compoe ValidarToken
    ContainerIdentidade ..> RotaIdentidade : injeta portas
```

## Estrutura prevista (quando implementado)

| Classe / Interface / Módulo | Camada | Caminho previsto |
|---|---|---|
| `Usuario`, `PerfilUsuario` | Domínio | `src/identidade/domain/` |
| Portas (`CadastrarClientePorta`, `AutenticarUsuarioPorta`, `ValidarTokenPorta`, `UsuarioRepositorio`, `ProvedorToken`, `HashSenha`) e DTOs | Aplicação (portas) | `src/identidade/application/ports/` |
| `CadastrarCliente`, `AutenticarUsuario`, `ValidarToken` | Aplicação (casos de uso) | `src/identidade/application/usecases/` |
| `RotaIdentidade` | Adaptador de entrada (HTTP) | `src/identidade/adapters/in/` |
| `UsuarioRepositorioMysql`, `ProvedorTokenJwt`, `HashSenhaBcrypt` | Adaptadores de saída (MySQL / JWT / Hash) | `src/identidade/adapters/out/` |
| `ContainerIdentidade` | Infraestrutura / Composição | `src/identidade/infrastructure/` |

## Observações

- **Integração com o Nginx (`auth_request`, ADR-0006):** o Nginx open source não valida JWT nativamente; a rota interna `GET /auth/validar` chama `ValidarToken` e retorna `204` (com cabeçalhos de usuário/perfil para repasse) ou `401`/`403` para o Nginx liberar ou barrar a requisição antes de encaminhar aos serviços.
- **Substituição de provedor:** como emissão e verificação de token estão atrás da porta `ProvedorToken`, uma futura integração com OAuth2/OIDC externo substitui apenas o adaptador em `adapters/out/`.
