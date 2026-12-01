workspace "Loja Virtual" "Diagramas C4 da Loja Virtual: Contexto, Container, Componentes (Pagamento e Pedidos) e Código (Pagamento)" {
workspace "Loja Virtual" "Diagramas C4 da Loja Virtual: Contexto, Container, Componentes (todos os serviços e o API Gateway) e Código (Pagamento)" {

    model {
        visitante = person "Visitante" "Navega e busca produtos sem login"
        cliente = person "Cliente" "Visitante autenticado. Compra e acompanha pedidos"
        admin = person "Administrador" "Gerencia catálogo e estoque"

        loja = softwareSystem "Loja Virtual" "Sistema de e-commerce em arquitetura SOA. Cada serviço segue Clean Architecture + Hexagonal e o acesso externo entra por um API Gateway" {
            front = container "Front-end Web" "Interface de busca, carrinho, checkout, acompanhamento de pedidos e administração" "React" "Front-end"
            gateway = container "API Gateway" "Ponto único de entrada. Valida o token, roteia e compõe produto + disponibilidade (RF02)" "Node.js, TypeScript"
            gateway = container "API Gateway" "Ponto único de entrada. Valida o token, roteia e compõe produto + disponibilidade (RF02)" "Node.js, TypeScript" {
                gwRest = component "API REST do Gateway" "Recebe as chamadas do front-end: checkout, consulta de pedido e de notificações (implementados) e as demais rotas do desenho" "Adaptador de entrada" "Entrada"

            identidade = container "Identidade" "Cadastro, login e emissão de token (RF03). Fora da demonstração" "Node.js, TypeScript" "Serviço"
            catalogo = container "Catálogo" "Produtos, categorias e busca (RF01, RF02, RF09). Mínimo na demonstração" "Node.js, TypeScript" "Serviço"
            estoque = container "Estoque" "Saldo, reserva, baixa e liberação com controle de concorrência (RF10)" "Node.js, TypeScript" "Serviço"
                gwUcValidarToken = component "Validar token" "Valida o token emitido por Identidade antes de rotear. Na demonstração o front envia um clienteId fixo" "Caso de uso" "CasoDeUso,NaoImplementado"
                gwUcCheckout = component "Encaminhar checkout" "Valida a requisição e repassa o checkout a Pedidos, sem regra de negócio (RF05)" "Caso de uso" "CasoDeUso"
                gwUcPedido = component "Consultar pedido" "Busca o pedido do cliente em Pedidos (RF07)" "Caso de uso" "CasoDeUso"
                gwUcNotificacoes = component "Consultar notificações" "Confirma em Pedidos que o pedido é do cliente e lista as notificações dele (RF08)" "Caso de uso" "CasoDeUso"
                gwUcProduto = component "Compor produto + disponibilidade" "Junta os detalhes do Catálogo com a disponibilidade do Estoque (RF02)" "Caso de uso" "CasoDeUso,NaoImplementado"
                gwUcRotear = component "Rotear requisições" "Encaminha busca de produtos, carrinho, cadastro e login, e a administração de catálogo e estoque, sem regra de negócio" "Caso de uso" "CasoDeUso,NaoImplementado"

                gwRequisicao = component "Requisição de checkout" "Valida clienteId e itens (produtoId e quantidade maior que zero) e normaliza a entrada" "Domínio" "Dominio"

                gwPortaPedidos = component "Porta de Pedidos" "Criar pedido e buscar pedido do cliente" "Porta de saída" "Porta"
                gwPortaNotificacoes = component "Porta de Notificações" "Listar notificações de um pedido" "Porta de saída" "Porta"
                gwPortaIdentidade = component "Porta de Identidade" "Validar token, cadastrar e autenticar" "Porta de saída" "Porta,NaoImplementado"
                gwPortaCatalogo = component "Porta de Catálogo" "Buscar produtos, ler detalhes e administrar o catálogo" "Porta de saída" "Porta,NaoImplementado"
                gwPortaEstoque = component "Porta de Estoque" "Consultar disponibilidade e ajustar saldo" "Porta de saída" "Porta,NaoImplementado"

                gwAdPedidos = component "Cliente REST de Pedidos" "Implementa a Porta de Pedidos" "Adaptador de saída" "Saida"
                gwAdNotificacoes = component "Cliente REST de Notificação" "Implementa a Porta de Notificações" "Adaptador de saída" "Saida"
                gwAdIdentidade = component "Cliente REST de Identidade" "Implementa a Porta de Identidade" "Adaptador de saída" "Saida,NaoImplementado"
                gwAdCatalogo = component "Cliente REST de Catálogo" "Implementa a Porta de Catálogo" "Adaptador de saída" "Saida,NaoImplementado"
                gwAdEstoque = component "Cliente REST de Estoque" "Implementa a Porta de Estoque" "Adaptador de saída" "Saida,NaoImplementado"
            }

            identidade = container "Identidade" "Cadastro, login e emissão de token (RF03). Fora da demonstração" "Node.js, TypeScript" "Serviço" {
                idRest = component "API REST de Identidade" "Expõe cadastro, login e validação de token" "Adaptador de entrada" "Entrada,NaoImplementado"

                idUcCadastrar = component "Cadastrar cliente" "Valida os dados, garante e-mail único e grava a credencial com senha em hash (RF03)" "Caso de uso" "CasoDeUso,NaoImplementado"
                idUcAutenticar = component "Autenticar" "Confere e-mail e senha e emite o token de acesso (RF03)" "Caso de uso" "CasoDeUso,NaoImplementado"
                idUcValidar = component "Validar token" "Verifica assinatura e validade do token e devolve o cliente" "Caso de uso" "CasoDeUso,NaoImplementado"

                idUsuario = component "Usuário" "Agregado com dados do cliente, credencial e papel (cliente ou administrador)" "Domínio" "Dominio,NaoImplementado"

                idPortaRepo = component "Repositório de usuários" "Salvar e buscar usuários por e-mail ou id" "Porta de saída" "Porta,NaoImplementado"
                idPortaHash = component "Porta de hash de senha" "Gerar e conferir o hash da senha" "Porta de saída" "Porta,NaoImplementado"
                idPortaToken = component "Porta de emissão de token" "Assinar e verificar tokens" "Porta de saída" "Porta,NaoImplementado"

                idAdRepo = component "Adaptador de persistência" "Implementa o repositório" "Adaptador de saída" "Saida,NaoImplementado"
                idAdHash = component "Adaptador de hash" "Implementa a porta de hash com um algoritmo lento (ex.: bcrypt)" "Adaptador de saída" "Saida,NaoImplementado"
                idAdToken = component "Emissor de tokens" "Implementa a porta de token (ex.: JWT). Própria ou delegada ainda em aberto" "Adaptador de saída" "Saida,NaoImplementado"
            }
            catalogo = container "Catálogo" "Produtos, categorias e busca (RF01, RF02, RF09). Mínimo na demonstração" "Node.js, TypeScript" "Serviço" {
                catRest = component "API REST de Catálogo" "Expõe busca, detalhes do produto e administração do catálogo" "Adaptador de entrada" "Entrada,NaoImplementado"

                catUcBuscar = component "Buscar produtos" "Busca por texto e filtra por categoria, só produtos ativos (RF01)" "Caso de uso" "CasoDeUso,NaoImplementado"
                catUcDetalhar = component "Ver detalhes do produto" "Devolve nome, descrição, preço e imagens. Também atende Pedidos (nome e preço) (RF02)" "Caso de uso" "CasoDeUso,NaoImplementado"
                catUcGerenciar = component "Gerenciar catálogo" "Cria e edita produtos e categorias, ativa e desativa produtos e envia imagens (RF09)" "Caso de uso" "CasoDeUso,NaoImplementado"

                catProduto = component "Produto" "Agregado com nome, descrição, preço, categoria, imagens e situação (ativo ou inativo). Não guarda quantidade" "Domínio" "Dominio,NaoImplementado"
                catCategoria = component "Categoria" "Agrupamento de produtos" "Domínio" "Dominio,NaoImplementado"

                catPortaRepo = component "Repositórios de Produto e Categoria" "Salvar, buscar e pesquisar produtos e categorias" "Porta de saída" "Porta,NaoImplementado"
                catPortaImagens = component "Porta de armazenamento de imagens" "Gravar imagem e obter a URL" "Porta de saída" "Porta,NaoImplementado"

                catAdRepo = component "Adaptador de persistência" "Implementa os repositórios" "Adaptador de saída" "Saida,NaoImplementado"
                catAdImagens = component "Cliente do bucket" "Implementa a porta de imagens sobre o S3" "Adaptador de saída" "Saida,NaoImplementado"
            }
            estoque = container "Estoque" "Saldo, reserva, baixa e liberação com controle de concorrência (RF10)" "Node.js, TypeScript" "Serviço" {
                estRest = component "API REST de Estoque" "POST /reservas (implementado). Consulta de disponibilidade e ajuste de saldo no desenho" "Adaptador de entrada" "Entrada"
                estConsumidor = component "Consumidor de eventos de pagamento" "Recebe PagamentoAprovado e PagamentoRecusado. Idempotente, com novas tentativas e fila de erro" "Adaptador de entrada" "Entrada"

                estUcReservar = component "Reservar estoque" "Valida e agrupa os itens e reserva tudo ou nada para o pedido. Sem saldo, responde estoque insuficiente (RF05, ADR-0004)" "Caso de uso" "CasoDeUso"
                estUcAplicar = component "Aplicar resultado do pagamento" "Aprovado: baixa definitiva. Recusado: libera a reserva (RF06, ADR-0004)" "Caso de uso" "CasoDeUso"
                estUcConsultar = component "Consultar disponibilidade" "Informa a quantidade disponível dos produtos (RF02, RF04)" "Caso de uso" "CasoDeUso,NaoImplementado"
                estUcAjustar = component "Ajustar saldo" "Entrada e correção de saldo pelo administrador (RF10)" "Caso de uso" "CasoDeUso,NaoImplementado"

                estItem = component "Item de estoque" "Saldo e reservado de um produto. Disponível = saldo - reservado; nunca reserva além do disponível (RNF03)" "Domínio" "Dominio"
                estReserva = component "Reserva" "Itens reservados para um pedido e o tipo de resultado do pagamento" "Domínio" "Dominio"

                estPortaRepo = component "Repositório de estoque" "Reservar, aplicar resultado, consultar e ajustar saldo de forma atômica" "Porta de saída" "Porta"

                estAdRepo = component "Adaptador de persistência" "Implementa o repositório com transação, SELECT ... FOR UPDATE e UPDATE condicional (saldo - reservado >= quantidade)" "Adaptador de saída" "Saida"
            }
            pedidos = container "Pedidos" "Carrinho, checkout e ciclo de vida dos pedidos (RF04, RF05, RF07)" "Node.js, TypeScript" "Serviço" {
                pedRest = component "API REST de Pedidos" "Expõe carrinho, checkout e consulta de pedidos" "Adaptador de entrada" "Entrada"
                pedConsumidor = component "Consumidor de eventos de pagamento" "Recebe PagamentoAprovado e PagamentoRecusado. Idempotente" "Adaptador de entrada" "Entrada"
                adGateway = component "Adaptador do gateway simulado" "Implementa a Porta do gateway. Substituível (RNF02)" "Adaptador de saída" "Saida"
                adEventos = component "Publicador de eventos" "Implementa a Porta de eventos" "Adaptador de saída" "Saida"
            }
            notificacao = container "Notificação" "Reage a mudanças de status e envia ao cliente (RF08)" "Node.js, TypeScript" "Serviço"
            notificacao = container "Notificação" "Reage a mudanças de status e envia ao cliente (RF08)" "Node.js, TypeScript" "Serviço" {
                notRest = component "API REST de Notificação" "GET /notificacoes: lista as notificações, opcionalmente de um pedido" "Adaptador de entrada" "Entrada"
                notConsumidor = component "Consumidor de mudança de status" "Recebe PedidoStatusAlterado. Novas tentativas e fila de erro" "Adaptador de entrada" "Entrada"

                notUcNotificar = component "Notificar mudança de status" "Valida o evento, monta o aviso e envia uma única vez por mudança (RF08)" "Caso de uso" "CasoDeUso"
                notUcListar = component "Listar notificações" "Lista as notificações registradas (RF08)" "Caso de uso" "CasoDeUso"

                notNotificacao = component "Notificação" "Aviso enviado: pedido, canal (e-mail ou push), mensagem e data de envio" "Domínio" "Dominio"

                notPortaRepo = component "Repositório de notificações" "Registrar o envio uma única vez por chave e listar" "Porta de saída" "Porta"
                notPortaCanal = component "Porta de canal de envio" "Enviar o aviso ao cliente" "Porta de saída" "Porta"

                notAdRepo = component "Adaptador de persistência" "Implementa o repositório. Chave única + SELECT ... FOR UPDATE garantem o envio único" "Adaptador de saída" "Saida"
                notAdCanal = component "Canal de envio simulado" "Implementa a porta de canal. Substituível (RNF02)" "Adaptador de saída" "Saida"
            }

            broker = container "Broker de mensagens" "Eventos entre serviços" "RabbitMQ" "Broker"

        estoque -> banco "Lê e grava saldo e reservas" "SQL"
        pedidos -> banco "Lê e grava carrinhos e pedidos" "SQL"
        pagamento -> banco "Lê e grava cobranças" "SQL"
        notificacao -> banco "Lê e grava o registro de envios" "SQL"

        catalogo -> bucket "Grava e lê imagens dos produtos" "HTTPS"

        pedAdPagamento -> pagamento "Inicia a cobrança" "REST"
        pedAdEventos -> broker "Publica PedidoStatusAlterado" "AMQP" "Evento"

        # Relações de componente: API Gateway (nível 3)
        front -> gwRest "Chama a API" "HTTPS/JSON"

        gwRest -> gwUcValidarToken "Chama"
        gwRest -> gwUcCheckout "Chama"
        gwRest -> gwUcPedido "Chama"
        gwRest -> gwUcNotificacoes "Chama"
        gwRest -> gwUcProduto "Chama"
        gwRest -> gwUcRotear "Chama"

        gwUcCheckout -> gwRequisicao "Cria"

        gwUcValidarToken -> gwPortaIdentidade "Valida token"
        gwUcCheckout -> gwPortaPedidos "Cria pedido"
        gwUcPedido -> gwPortaPedidos "Busca pedido"
        gwUcNotificacoes -> gwPortaPedidos "Confirma o dono do pedido"
        gwUcNotificacoes -> gwPortaNotificacoes "Lista notificações"
        gwUcProduto -> gwPortaCatalogo "Lê detalhes"
        gwUcProduto -> gwPortaEstoque "Lê disponibilidade"
        gwUcRotear -> gwPortaIdentidade "Cadastro e login"
        gwUcRotear -> gwPortaCatalogo "Busca e administração"
        gwUcRotear -> gwPortaEstoque "Ajuste de saldo"
        gwUcRotear -> gwPortaPedidos "Carrinho"

        gwAdPedidos -> gwPortaPedidos "Implementa" "" "Implementa"
        gwAdNotificacoes -> gwPortaNotificacoes "Implementa" "" "Implementa"
        gwAdIdentidade -> gwPortaIdentidade "Implementa" "" "Implementa"
        gwAdCatalogo -> gwPortaCatalogo "Implementa" "" "Implementa"
        gwAdEstoque -> gwPortaEstoque "Implementa" "" "Implementa"

        gwAdPedidos -> pedidos "Checkout, carrinho e consulta de pedidos" "REST"
        gwAdNotificacoes -> notificacao "Lista notificações do pedido" "REST"
        gwAdIdentidade -> identidade "Valida token e autentica" "REST"
        gwAdCatalogo -> catalogo "Busca produtos e detalhes" "REST"
        gwAdEstoque -> estoque "Consulta disponibilidade e ajusta estoque" "REST"

        # Relações de componente: serviço de Estoque (nível 3)
        pedidos -> estRest "Reserva estoque" "REST"
        gateway -> estRest "Consulta disponibilidade e ajusta estoque" "REST"
        broker -> estConsumidor "Entrega resultado do pagamento" "AMQP" "Evento"

        estRest -> estUcReservar "Chama"
        estRest -> estUcConsultar "Chama"
        estRest -> estUcAjustar "Chama"
        estConsumidor -> estUcAplicar "Chama"

        estUcReservar -> estReserva "Valida e normaliza"
        estUcReservar -> estItem "Reserva"
        estUcAplicar -> estItem "Baixa ou libera"
        estUcConsultar -> estItem "Lê disponível"
        estUcAjustar -> estItem "Ajusta saldo"

        estUcReservar -> estPortaRepo "Reserva"
        estUcAplicar -> estPortaRepo "Aplica resultado"
        estUcConsultar -> estPortaRepo "Busca"
        estUcAjustar -> estPortaRepo "Persiste"

        estAdRepo -> estPortaRepo "Implementa" "" "Implementa"
        estAdRepo -> banco "Lê e grava saldo e reservas" "SQL"

        # Relações de componente: serviço de Notificação (nível 3)
        gateway -> notRest "Consulta notificações do pedido" "REST"
        broker -> notConsumidor "Entrega mudança de status" "AMQP" "Evento"

        notRest -> notUcListar "Chama"
        notConsumidor -> notUcNotificar "Chama"

        notUcNotificar -> notNotificacao "Cria"
        notUcListar -> notNotificacao "Lê"

        notUcNotificar -> notPortaRepo "Registra o envio uma única vez"
        notUcNotificar -> notPortaCanal "Envia"
        notUcListar -> notPortaRepo "Busca"

        notAdRepo -> notPortaRepo "Implementa" "" "Implementa"
        notAdCanal -> notPortaCanal "Implementa" "" "Implementa"

        notAdRepo -> banco "Lê e grava o registro de envios" "SQL"
        notAdCanal -> notificacaoExt "Envia e-mail ou push" "HTTPS (simulado)"

        # Relações de componente: serviço de Catálogo (nível 3, só desenho)
        gateway -> catRest "Busca produtos, detalhes e administração" "REST"
        pedidos -> catRest "Lê nome e preço do produto" "REST"

        catRest -> catUcBuscar "Chama"
        catRest -> catUcDetalhar "Chama"
        catRest -> catUcGerenciar "Chama"

        catUcBuscar -> catProduto "Lê"
        catUcDetalhar -> catProduto "Lê"
        catUcGerenciar -> catProduto "Cria e altera"
        catUcGerenciar -> catCategoria "Cria e altera"
        catProduto -> catCategoria "Pertence a"

        catUcBuscar -> catPortaRepo "Pesquisa"
        catUcDetalhar -> catPortaRepo "Busca"
        catUcGerenciar -> catPortaRepo "Persiste"
        catUcGerenciar -> catPortaImagens "Grava imagens"

        catAdRepo -> catPortaRepo "Implementa" "" "Implementa"
        catAdImagens -> catPortaImagens "Implementa" "" "Implementa"

        catAdRepo -> banco "Lê e grava produtos e categorias" "SQL"
        catAdImagens -> bucket "Grava e lê imagens dos produtos" "HTTPS"

        # Relações de componente: serviço de Identidade (nível 3, só desenho)
        gateway -> idRest "Valida token, cadastro e login" "REST"

        idRest -> idUcCadastrar "Chama"
        idRest -> idUcAutenticar "Chama"
        idRest -> idUcValidar "Chama"

        idUcCadastrar -> idUsuario "Cria"
        idUcAutenticar -> idUsuario "Lê"

        idUcCadastrar -> idPortaRepo "Persiste"
        idUcCadastrar -> idPortaHash "Gera hash"
        idUcAutenticar -> idPortaRepo "Busca por e-mail"
        idUcAutenticar -> idPortaHash "Confere senha"
        idUcAutenticar -> idPortaToken "Emite token"
        idUcValidar -> idPortaToken "Verifica token"

        idAdRepo -> idPortaRepo "Implementa" "" "Implementa"
        idAdHash -> idPortaHash "Implementa" "" "Implementa"
        idAdToken -> idPortaToken "Implementa" "" "Implementa"

        idAdRepo -> banco "Lê e grava usuários" "SQL"

        # Código: serviço de Pagamento (nível 4)
        # O Structurizr não tem view de código. As classes são modeladas como elementos customizados
        # (element) e exibidas em views custom. Os nomes seguem codigo-pagamento.md, em português.
            autolayout tb
        }

        component gateway "Componentes-Gateway" "Diagrama de Componentes - API Gateway (borda tracejada = só desenho)" {
            include *
            autolayout tb
        }

        component estoque "Componentes-Estoque" "Diagrama de Componentes - Serviço de Estoque (borda tracejada = só desenho)" {
            include *
            autolayout tb
        }

        component notificacao "Componentes-Notificacao" "Diagrama de Componentes - Serviço de Notificação" {
            include *
            autolayout tb
        }

        component catalogo "Componentes-Catalogo" "Diagrama de Componentes - Serviço de Catálogo (só desenho, fora da demonstração)" {
            include *
            autolayout tb
        }

        component identidade "Componentes-Identidade" "Diagrama de Componentes - Serviço de Identidade (só desenho, fora da demonstração)" {
            include *
            autolayout tb
        }

        custom "Codigo-Pagamento-Nucleo" "Diagrama de Código - Serviço de Pagamento (núcleo: domínio, caso de uso e portas)" {
            include cPagamento cStatus cMeio cDinheiro cPagamentoId cPedidoId cEvento cAprovado cRecusado
            include cIniciarCobranca cIniciarCobrancaService cComando cResultado
            element "Element" {
                color #000000
            }
            element "NaoImplementado" {
                border dashed
                opacity 70
            }
            relationship "Implementa" {
                style dashed
                color #555555
            }
            relationship "Relationship" {
                thickness 2
            }
            relationship "Evento" {
                style dashed
            }
        }
    }

}
