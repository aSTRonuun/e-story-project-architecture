workspace "Loja Virtual" "Diagramas C4 da Loja Virtual: Contexto, Container, Componentes (Nginx e 6 serviços) e Código UML (Identidade, Catálogo, Estoque, Pedidos, Pagamento e Notificação)" {

    model {
        visitante = person "Visitante" "Navega e busca produtos sem login"
        cliente = person "Cliente" "Visitante autenticado. Compra e acompanha pedidos"
        admin = person "Administrador" "Gerencia catálogo e estoque"

        loja = softwareSystem "Loja Virtual" "Sistema de e-commerce em arquitetura SOA. Cada serviço segue Clean Architecture + Hexagonal e o acesso externo entra pelo proxy reverso Nginx" {
            front = container "Front-end Web" "Interface de busca, carrinho, checkout, acompanhamento de pedidos e administração. Compõe produto + disponibilidade (RF02, ADR-0006)" "React" "Front-end"
            nginx = container "Nginx" "Proxy reverso e ponto único de entrada (ADR-0006). Roteia requisições, confere acesso com auth_request e protege a borda (limite de requisições, timeouts). Sem regra de negócio" "Proxy Reverso (Nginx 1.27)" {
                nxCheckout = component "Rota de checkout" "location = /checkout. Só POST, limite de 10 req/s por IP (429) e corpo até 64 KB. Reescreve para POST /pedidos (RF05)" "Nginx location" "Entrada"
                nxPedido = component "Rota de consulta de pedido" "location ~ ^/pedidos/[^/]+$. Só GET; Pedidos devolve apenas o pedido do clienteId (RF07)" "Nginx location" "Entrada"
                nxNotificacoes = component "Rota de notificações" "location = /notificacoes. Valida pedidoId e clienteId, chama a verificação de acesso e só então encaminha (RF08)" "Nginx location" "Entrada"
                nxAcesso = component "Verificação de dono do pedido" "location = /_acesso-pedido (internal, auth_request). 204 libera; 403 vira 404 pedido nao encontrado" "Nginx auth_request" "Porta"

                nxToken = component "Validação de token" "auth_request para Identidade antes de rotear. Na demonstração o front envia um clienteId fixo" "Nginx auth_request" "Porta,NaoImplementado"
                nxCatalogo = component "Rotas de catálogo" "Busca, detalhes e administração do catálogo (RF01, RF02, RF09)" "Nginx location" "Entrada,NaoImplementado"
                nxEstoque = component "Rotas de estoque" "Consulta de disponibilidade e ajuste de saldo (RF02, RF10)" "Nginx location" "Entrada,NaoImplementado"
                nxIdentidade = component "Rotas de identidade" "Cadastro e login (RF03)" "Nginx location" "Entrada,NaoImplementado"
                nxCarrinho = component "Rotas de carrinho" "Gerenciar carrinho (RF04)" "Nginx location" "Entrada,NaoImplementado"
            }

            identidade = container "Identidade" "Cadastro, login e emissão de token (RF03). Fora da demonstração" "Node.js, TypeScript" "Serviço" {
                idRest = component "API REST de Identidade" "Expõe cadastro, login e endpoint interno de validação de token usado pelo auth_request do Nginx (RF03, ADR-0006)" "Adaptador de entrada" "Entrada,NaoImplementado"

                idUcCadastrar = component "Cadastrar cliente" "Valida dados, gera hash da senha e registra o novo usuário (RF03)" "Caso de uso" "CasoDeUso,NaoImplementado"
                idUcAutenticar = component "Autenticar usuário" "Confere credenciais e emite token de acesso (RF03)" "Caso de uso" "CasoDeUso,NaoImplementado"
                idUcValidarToken = component "Validar token" "Verifica assinatura, validade e perfil do token para o auth_request do Nginx (ADR-0006)" "Caso de uso" "CasoDeUso,NaoImplementado"

                idUsuario = component "Usuário" "Entidade com credenciais, perfil (cliente ou administrador) e regras de validação" "Domínio" "Dominio,NaoImplementado"

                idPortaRepo = component "Repositório de usuários" "Salvar e buscar usuários por e-mail ou identificador" "Porta de saída" "Porta,NaoImplementado"
                idPortaToken = component "Porta de provedor de token" "Emitir e validar tokens de autenticação (JWT)" "Porta de saída" "Porta,NaoImplementado"
                idPortaHash = component "Porta de hash de senha" "Gerar e comparar hash seguro de credenciais" "Porta de saída" "Porta,NaoImplementado"

                idAdRepo = component "Adaptador de persistência" "Implementa o repositório de usuários em MySQL" "Adaptador de saída" "Saida,NaoImplementado"
                idAdToken = component "Adaptador JWT" "Implementa emissão e validação de tokens JWT" "Adaptador de saída" "Saida,NaoImplementado"
                idAdHash = component "Adaptador de criptografia" "Implementa o hash e verificação de senhas" "Adaptador de saída" "Saida,NaoImplementado"
            }
            catalogo = container "Catálogo" "Produtos, categorias e busca (RF01, RF02, RF09). Fora da demonstração (seed mockado em Pedidos)" "Node.js, TypeScript" "Serviço" {
                catRest = component "API REST de Catálogo" "Expõe busca, detalhes de produto e rotas administrativas de cadastro e ativação (RF01, RF02, RF09)" "Adaptador de entrada" "Entrada,NaoImplementado"

                catUcBuscar = component "Buscar produtos" "Busca e filtra produtos ativos por nome e categoria (RF01)" "Caso de uso" "CasoDeUso,NaoImplementado"
                catUcDetalhar = component "Consultar detalhes do produto" "Retorna dados do produto, preço e URLs de imagens (RF02; também consumido por Pedidos)" "Caso de uso" "CasoDeUso,NaoImplementado"
                catUcGerenciar = component "Gerenciar catálogo" "Cria, edita, ativa/desativa produtos e gerencia categorias e imagens (RF09)" "Caso de uso" "CasoDeUso,NaoImplementado"

                catProduto = component "Produto" "Agregado com nome, descrição, preço, imagens, categoria e status ativo/inativo" "Domínio" "Dominio,NaoImplementado"
                catCategoria = component "Categoria" "Entidade de agrupamento e classificação de produtos" "Domínio" "Dominio,NaoImplementado"

                catPortaRepo = component "Repositório de Catálogo" "Persistir, buscar e filtrar produtos e categorias" "Porta de saída" "Porta,NaoImplementado"
                catPortaStorage = component "Porta de armazenamento de imagens" "Gravar e obter URLs das imagens dos produtos" "Porta de saída" "Porta,NaoImplementado"

                catAdRepo = component "Adaptador de persistência" "Implementa o repositório de produtos e categorias em MySQL" "Adaptador de saída" "Saida,NaoImplementado"
                catAdStorage = component "Adaptador de bucket S3" "Implementa a Porta de armazenamento de imagens no Amazon S3" "Adaptador de saída" "Saida,NaoImplementado"
            }
            estoque = container "Estoque" "Saldo, reserva, baixa e liberação com controle de concorrência (RF10)" "Node.js, TypeScript" "Serviço" {
                estRest = component "API REST de Estoque" "Expõe reserva de estoque (POST /reservas); no desenho completo, consulta de disponibilidade e ajuste de saldo (RF02, RF10)" "Adaptador de entrada" "Entrada"
                estConsumidor = component "Consumidor de eventos de pagamento" "Recebe PagamentoAprovado e PagamentoRecusado com retry e fila de erro (DLQ). Idempotente" "Adaptador de entrada" "Entrada"

                estUcReservar = component "Reservar estoque" "Valida e normaliza a reserva e bloqueia o saldo de forma atômica para o pedido (RF05, RNF03)" "Caso de uso" "CasoDeUso"
                estUcResultado = component "Aplicar resultado do pagamento" "Baixa o saldo em PagamentoAprovado ou libera a reserva em PagamentoRecusado (ADR-0004)" "Caso de uso" "CasoDeUso"
                estUcDisponibilidade = component "Consultar disponibilidade" "Retorna se há saldo disponível para os produtos (RF02, RF04)" "Caso de uso" "CasoDeUso,NaoImplementado"
                estUcAjustar = component "Ajustar saldo" "Permite ao administrador consultar e atualizar saldos de produtos (RF10)" "Caso de uso" "CasoDeUso,NaoImplementado"

                estItem = component "ItemEstoque" "Entidade com saldo, reservado, disponível e regras de reserva, baixa e liberação (RNF03)" "Domínio" "Dominio"
                estReserva = component "Reserva" "Validação e normalização dos itens reservados vinculados ao pedidoId" "Domínio" "Dominio"

                estPortaRepo = component "Repositório de Estoque" "Reservar, aplicar resultado do pagamento, consultar disponibilidade e ajustar saldo" "Porta de saída" "Porta"

                estAdRepo = component "Adaptador de persistência" "Implementa o repositório em MySQL com transações e bloqueio FOR UPDATE" "Adaptador de saída" "Saida"
            }
            pedidos = container "Pedidos" "Carrinho, checkout e ciclo de vida dos pedidos (RF04, RF05, RF07)" "Node.js, TypeScript" "Serviço" {
                pedRest = component "API REST de Pedidos" "Expõe carrinho, checkout, consulta de pedidos e a verificação de dono usada pelo Nginx (GET /pedidos/:id/acesso)" "Adaptador de entrada" "Entrada"
                pedConsumidor = component "Consumidor de eventos de pagamento" "Recebe PagamentoAprovado e PagamentoRecusado. Idempotente" "Adaptador de entrada" "Entrada"

                pedUcCarrinho = component "Gerenciar carrinho" "Adiciona, remove e altera itens. Valida a quantidade e obtém o preço (RF04)" "Caso de uso" "CasoDeUso,NaoImplementado"
                pedUcFinalizar = component "Finalizar compra" "Valida a entrada e o carrinho, reserva estoque, cria o pedido e inicia a cobrança (RF05)" "Caso de uso" "CasoDeUso"
                pedUcConsultar = component "Consultar pedidos" "Consulta o pedido do cliente com o status atual e verifica se pertence ao clienteId para o auth_request do Nginx (RF07)" "Caso de uso" "CasoDeUso"
                pedUcStatus = component "Atualizar status do pedido" "Aplica o resultado do pagamento ao pedido (RF06)" "Caso de uso" "CasoDeUso"

                pedCarrinho = component "Carrinho" "Agregado com itens, quantidades e subtotal" "Domínio" "Dominio,NaoImplementado"
                pedPedido = component "Pedido" "Agregado com itens (nome e preço copiados), status e regras de transição" "Domínio" "Dominio"

                pedPortaRepo = component "Repositórios de Carrinho e Pedido" "Salvar e buscar carrinhos e pedidos" "Porta de saída" "Porta"
                pedPortaEstoque = component "Porta de Estoque" "Consultar disponibilidade e reservar" "Porta de saída" "Porta"
                pedPortaCatalogo = component "Porta de Catálogo" "Obter nome e preço do produto" "Porta de saída" "Porta,NaoImplementado"
                pedPortaPagamento = component "Porta de Pagamento" "Iniciar a cobrança" "Porta de saída" "Porta"
                pedPortaEventos = component "Porta de publicação de eventos" "Publicar PedidoStatusAlterado" "Porta de saída" "Porta"

                pedAdRepo = component "Adaptador de persistência" "Implementa os repositórios" "Adaptador de saída" "Saida"
                pedAdEstoque = component "Cliente REST de Estoque" "Implementa a Porta de Estoque" "Adaptador de saída" "Saida"
                pedAdCatalogo = component "Cliente REST de Catálogo" "Implementa a Porta de Catálogo" "Adaptador de saída" "Saida,NaoImplementado"
                pedAdPagamento = component "Cliente REST de Pagamento" "Implementa a Porta de Pagamento" "Adaptador de saída" "Saida"
                pedAdEventos = component "Publicador de eventos" "Implementa a Porta de eventos" "Adaptador de saída" "Saida"
            }
            pagamento = container "Pagamento" "Cobrança do pedido por porta de saída para o gateway (RF06)" "Node.js, TypeScript" "Serviço" {
                rest = component "API REST de Pagamento" "Recebe o pedido de cobrança vindo de Pedidos" "Adaptador de entrada" "Entrada"

                ucCobrar = component "Iniciar cobrança" "Registra a transação, solicita a cobrança ao gateway, atualiza o resultado e o publica (RF06)" "Caso de uso" "CasoDeUso"

                pgto = component "Pagamento (agregado)" "Agregado da transação com valor, meio de pagamento e status (pendente, aprovado, recusado)" "Domínio" "Dominio"

                portaRepo = component "Repositório de pagamentos" "Salvar e buscar transações" "Porta de saída" "Porta"
                portaGateway = component "Porta do Gateway de pagamento" "Solicitar a cobrança e receber aprovação ou recusa" "Porta de saída" "Porta"
                portaEventos = component "Porta de publicação de eventos" "Publicar PagamentoAprovado e PagamentoRecusado" "Porta de saída" "Porta"

                adRepo = component "Adaptador de persistência" "Implementa o repositório" "Adaptador de saída" "Saida"
                adGateway = component "Adaptador do gateway simulado" "Implementa a Porta do gateway. Substituível (RNF02)" "Adaptador de saída" "Saida"
                adEventos = component "Publicador de eventos" "Implementa a Porta de eventos" "Adaptador de saída" "Saida"
            }
            notificacao = container "Notificação" "Reage a mudanças de status e envia ao cliente (RF08)" "Node.js, TypeScript" "Serviço" {
                notRest = component "API REST de Notificação" "Expõe consulta de notificações enviadas por pedido (GET /notificacoes?pedidoId=)" "Adaptador de entrada" "Entrada"
                notConsumidor = component "Consumidor de mudança de status" "Recebe PedidoStatusAlterado com retry e fila de erro (DLQ). Idempotente" "Adaptador de entrada" "Entrada"

                notUcNotificar = component "Notificar mudança de status" "Valida o evento, garante idempotência por chave estável, dispara o envio e registra (RF08)" "Caso de uso" "CasoDeUso"
                notUcListar = component "Listar notificações" "Consulta as notificações enviadas, filtrando por pedidoId (RF08)" "Caso de uso" "CasoDeUso"

                notEntidade = component "Notificação" "Entidade com pedidoId, canal (email ou push), mensagem e data de envio" "Domínio" "Dominio"

                notPortaRepo = component "Repositório de notificações" "Registrar envios com idempotência e listar notificações" "Porta de saída" "Porta"
                notPortaCanal = component "Porta do canal de envio" "Enviar notificação ao cliente por e-mail ou push" "Porta de saída" "Porta"

                notAdRepo = component "Adaptador de persistência" "Implementa o repositório em MySQL garantindo envio único (FOR UPDATE)" "Adaptador de saída" "Saida"
                notAdCanal = component "Adaptador de canal simulado" "Implementa a Porta do canal de envio. Substituível (RNF02)" "Adaptador de saída" "Saida"
            }

            broker = container "Broker de mensagens" "Eventos entre serviços" "RabbitMQ" "Broker"

            banco = container "Banco de dados" "Armazena os dados dos serviços" "MySQL" "Banco"
            bucket = container "Bucket de arquivos" "Armazena as imagens dos produtos" "Amazon S3" "Bucket"
        }

        pagamentoExt = softwareSystem "Gateway de Pagamento" "Sistema externo simulado. Autoriza ou recusa pagamentos" "Externo"
        notificacaoExt = softwareSystem "Serviço de Notificação" "Sistema externo simulado. Envia e-mail ou push ao cliente" "Externo"

        # Relações de contexto (nível 1)
        visitante -> loja "Busca produtos, vê detalhes e cria conta" "HTTPS"
        cliente -> loja "Gerencia carrinho, finaliza compra, paga e acompanha pedidos" "HTTPS"
        admin -> loja "Gerencia catálogo e controla estoque" "HTTPS"

        loja -> pagamentoExt "Solicita a cobrança do pedido" "HTTPS (simulado)"
        loja -> notificacaoExt "Envia notificações de mudança de status do pedido" "HTTPS (simulado)"

        # Relações de container (nível 2)
        visitante -> front "Usa" "HTTPS"
        cliente -> front "Usa" "HTTPS"
        admin -> front "Usa" "HTTPS"
        front -> nginx "Chama a API" "HTTPS/JSON"

        nginx -> identidade "Valida token e autentica" "REST"
        nginx -> catalogo "Busca produtos e detalhes" "REST"
        nginx -> estoque "Consulta disponibilidade e ajusta estoque" "REST"
        nginx -> pedidos "Carrinho, checkout, consulta de pedidos e verificação de dono" "REST"
        nginx -> notificacao "Consulta notificações do pedido após conferir o dono em Pedidos (auth_request)" "REST"

        pedidos -> estoque "Consulta disponibilidade e reserva estoque" "REST"
        pedidos -> catalogo "Lê nome e preço do produto" "REST"
        pedidos -> pagamento "Inicia a cobrança" "REST"

        pagamento -> pagamentoExt "Solicita a cobrança" "HTTPS (simulado)"
        notificacao -> notificacaoExt "Envia notificações" "HTTPS (simulado)"

        pagamento -> broker "Publica PagamentoAprovado e PagamentoRecusado" "AMQP" "Evento"
        pedidos -> broker "Publica PedidoStatusAlterado" "AMQP" "Evento"
        broker -> pedidos "Entrega resultado do pagamento" "AMQP" "Evento"
        broker -> estoque "Entrega resultado do pagamento (baixa ou libera reserva)" "AMQP" "Evento"
        broker -> notificacao "Entrega mudança de status" "AMQP" "Evento"

        identidade -> banco "Lê e grava usuários" "SQL"
        catalogo -> banco "Lê e grava produtos e categorias" "SQL"
        estoque -> banco "Lê e grava saldo e reservas" "SQL"
        pedidos -> banco "Lê e grava carrinhos e pedidos" "SQL"
        pagamento -> banco "Lê e grava cobranças" "SQL"
        notificacao -> banco "Lê e grava registros de envio" "SQL"

        catalogo -> bucket "Grava e lê imagens dos produtos" "HTTPS"

        # Relações de componente: serviço de Pagamento (nível 3)
        pedidos -> rest "Inicia a cobrança" "REST"
        rest -> ucCobrar "Chama"

        ucCobrar -> pgto "Cria e atualiza"
        ucCobrar -> portaRepo "Persiste"
        ucCobrar -> portaGateway "Solicita cobrança"
        ucCobrar -> portaEventos "Publica resultado"

        adRepo -> portaRepo "Implementa" "" "Implementa"
        adGateway -> portaGateway "Implementa" "" "Implementa"
        adEventos -> portaEventos "Implementa" "" "Implementa"

        adRepo -> banco "Lê e grava cobranças" "SQL"
        adGateway -> pagamentoExt "Solicita a cobrança" "HTTPS (simulado)"
        adEventos -> broker "Publica PagamentoAprovado e PagamentoRecusado" "AMQP" "Evento"

        # Relações de componente: serviço de Pedidos (nível 3)
        nginx -> pedRest "Carrinho, checkout, consulta de pedidos e verificação de dono" "REST"
        broker -> pedConsumidor "Entrega resultado do pagamento" "AMQP" "Evento"

        pedRest -> pedUcCarrinho "Chama"
        pedRest -> pedUcFinalizar "Chama"
        pedRest -> pedUcConsultar "Chama"
        pedConsumidor -> pedUcStatus "Chama"

        pedUcCarrinho -> pedCarrinho "Usa"
        pedUcFinalizar -> pedCarrinho "Usa"
        pedUcFinalizar -> pedPedido "Cria"
        pedUcStatus -> pedPedido "Atualiza"
        pedUcConsultar -> pedPedido "Lê"

        pedUcCarrinho -> pedPortaCatalogo "Obtém preço"
        pedUcCarrinho -> pedPortaEstoque "Consulta disponibilidade"
        pedUcCarrinho -> pedPortaRepo "Persiste"
        pedUcFinalizar -> pedPortaEstoque "Reserva estoque"
        pedUcFinalizar -> pedPortaCatalogo "Confirma nome e preço"
        pedUcFinalizar -> pedPortaPagamento "Inicia cobrança"
        pedUcFinalizar -> pedPortaRepo "Persiste"
        pedUcFinalizar -> pedPortaEventos "Publica status"
        pedUcConsultar -> pedPortaRepo "Busca"
        pedUcStatus -> pedPortaRepo "Persiste"
        pedUcStatus -> pedPortaEventos "Publica status"

        pedAdRepo -> pedPortaRepo "Implementa" "" "Implementa"
        pedAdEstoque -> pedPortaEstoque "Implementa" "" "Implementa"
        pedAdCatalogo -> pedPortaCatalogo "Implementa" "" "Implementa"
        pedAdPagamento -> pedPortaPagamento "Implementa" "" "Implementa"
        pedAdEventos -> pedPortaEventos "Implementa" "" "Implementa"

        pedAdRepo -> banco "Lê e grava carrinhos e pedidos" "SQL"
        pedAdEstoque -> estoque "Consulta disponibilidade e reserva estoque" "REST"
        pedAdCatalogo -> catalogo "Lê nome e preço do produto" "REST"
        pedAdPagamento -> pagamento "Inicia a cobrança" "REST"
        pedAdEventos -> broker "Publica PedidoStatusAlterado" "AMQP" "Evento"

        # Relações de componente: Proxy Reverso Nginx (nível 3, ADR-0006)
        front -> nxCheckout "Finaliza a compra" "HTTPS/JSON"
        front -> nxPedido "Acompanha o pedido" "HTTPS/JSON"
        front -> nxNotificacoes "Consulta notificações" "HTTPS/JSON"
        front -> nxCatalogo "Busca produtos e detalhes" "HTTPS/JSON"
        front -> nxEstoque "Lê disponibilidade (compõe o RF02)" "HTTPS/JSON"
        front -> nxIdentidade "Cadastro e login" "HTTPS/JSON"
        front -> nxCarrinho "Gerencia o carrinho" "HTTPS/JSON"

        nxNotificacoes -> nxAcesso "Subrequisição antes de encaminhar"
        nxCheckout -> nxToken "Exige token"
        nxPedido -> nxToken "Exige token"
        nxNotificacoes -> nxToken "Exige token"
        nxCarrinho -> nxToken "Exige token"
        nxCatalogo -> nxToken "Exige token (rotas administrativas)"
        nxEstoque -> nxToken "Exige token (ajuste de saldo)"

        nxCheckout -> pedidos "POST /pedidos" "REST"
        nxPedido -> pedidos "GET /pedidos/:id" "REST"
        nxAcesso -> pedidos "GET /pedidos/:id/acesso" "REST"
        nxNotificacoes -> notificacao "GET /notificacoes?pedidoId=" "REST"
        nxToken -> identidade "Valida token" "REST"
        nxIdentidade -> identidade "Cadastro e login" "REST"
        nxCatalogo -> catalogo "Busca, detalhes e administração" "REST"
        nxEstoque -> estoque "Consulta disponibilidade e ajusta estoque" "REST"
        nxCarrinho -> pedidos "Carrinho" "REST"

        # Relações de componente: serviço de Estoque (nível 3)
        pedidos -> estRest "Consulta disponibilidade e reserva estoque (POST /reservas)" "REST"
        nginx -> estRest "Consulta disponibilidade e ajusta estoque" "REST"
        broker -> estConsumidor "Entrega PagamentoAprovado e PagamentoRecusado" "AMQP" "Evento"

        estRest -> estUcReservar "Chama"
        estRest -> estUcDisponibilidade "Chama"
        estRest -> estUcAjustar "Chama"
        estConsumidor -> estUcResultado "Chama"

        estUcReservar -> estReserva "Valida e normaliza"
        estUcReservar -> estItem "Verifica disponibilidade e reserva"
        estUcResultado -> estItem "Baixa ou libera reserva"
        estUcDisponibilidade -> estItem "Lê disponível"
        estUcAjustar -> estItem "Atualiza saldo"

        estUcReservar -> estPortaRepo "Persiste reserva"
        estUcResultado -> estPortaRepo "Atualiza saldo e status da reserva"
        estUcDisponibilidade -> estPortaRepo "Consulta"
        estUcAjustar -> estPortaRepo "Persiste"

        estAdRepo -> estPortaRepo "Implementa" "" "Implementa"
        estAdRepo -> banco "Lê e grava saldo e reservas" "SQL"

        # Relações de componente: serviço de Notificação (nível 3)
        nginx -> notRest "Consulta notificações do pedido após auth_request" "REST"
        broker -> notConsumidor "Entrega PedidoStatusAlterado" "AMQP" "Evento"

        notRest -> notUcListar "Chama"
        notConsumidor -> notUcNotificar "Chama"

        notUcNotificar -> notEntidade "Cria"
        notUcListar -> notEntidade "Lê"

        notUcNotificar -> notPortaRepo "Garante idempotência e registra"
        notUcNotificar -> notPortaCanal "Solicita envio"
        notUcListar -> notPortaRepo "Busca"

        notAdRepo -> notPortaRepo "Implementa" "" "Implementa"
        notAdCanal -> notPortaCanal "Implementa" "" "Implementa"

        notAdRepo -> banco "Lê e grava registros de envio" "SQL"
        notAdCanal -> notificacaoExt "Envia e-mail ou push" "HTTPS (simulado)"

        # Relações de componente: serviço de Catálogo (nível 3)
        nginx -> catRest "Busca, detalhes e administração do catálogo" "REST"
        pedidos -> catRest "Lê nome e preço do produto" "REST"

        catRest -> catUcBuscar "Chama"
        catRest -> catUcDetalhar "Chama"
        catRest -> catUcGerenciar "Chama"

        catUcBuscar -> catProduto "Lê"
        catUcBuscar -> catCategoria "Filtra por"
        catUcDetalhar -> catProduto "Lê"
        catUcGerenciar -> catProduto "Cria, atualiza e ativa/desativa"
        catUcGerenciar -> catCategoria "Usa"

        catUcBuscar -> catPortaRepo "Consulta"
        catUcDetalhar -> catPortaRepo "Busca"
        catUcDetalhar -> catPortaStorage "Obtém URLs de imagens"
        catUcGerenciar -> catPortaRepo "Persiste"
        catUcGerenciar -> catPortaStorage "Grava imagens"

        catAdRepo -> catPortaRepo "Implementa" "" "Implementa"
        catAdStorage -> catPortaStorage "Implementa" "" "Implementa"

        catAdRepo -> banco "Lê e grava produtos e categorias" "SQL"
        catAdStorage -> bucket "Grava e lê imagens dos produtos" "HTTPS"

        # Relações de componente: serviço de Identidade (nível 3)
        nginx -> idRest "Cadastro, login e validação de token (auth_request)" "REST"

        idRest -> idUcCadastrar "Chama"
        idRest -> idUcAutenticar "Chama"
        idRest -> idUcValidarToken "Chama"

        idUcCadastrar -> idUsuario "Cria"
        idUcAutenticar -> idUsuario "Verifica"

        idUcCadastrar -> idPortaHash "Gera hash da senha"
        idUcCadastrar -> idPortaRepo "Persiste"
        idUcAutenticar -> idPortaRepo "Busca usuário"
        idUcAutenticar -> idPortaHash "Confere senha"
        idUcAutenticar -> idPortaToken "Emite token"
        idUcValidarToken -> idPortaToken "Valida token"

        idAdRepo -> idPortaRepo "Implementa" "" "Implementa"
        idAdToken -> idPortaToken "Implementa" "" "Implementa"
        idAdHash -> idPortaHash "Implementa" "" "Implementa"

        idAdRepo -> banco "Lê e grava usuários" "SQL"

        # =====================================================================
        # Código UML (nível 4) — todos os 6 serviços
        # O Structurizr não tem view nativa de código; as classes, interfaces,
        # enums, DTOs e módulos são modelados como elementos customizados (element)
        # e exibidos em views custom alinhadas aos arquivos docs/c4/codigo-*.md.
        # =====================================================================

        # ---------------------------------------------------------------------
        # 1. Código: Serviço de Pagamento (src/pagamento/, codigo-pagamento.md)
        # ---------------------------------------------------------------------
        pagCobranca = element "Cobranca" "<<class>>" "+ id?: number\n+ pedidoId: number\n+ valor: number\n+ status?: StatusCobranca\n+ criadoEm?: Date\n+ aprovar(): void\n+ recusar(): void" "Dominio" {
            properties {
                "servico" "Pagamento"
                "componente" "Pagamento (agregado)"
            }
        }
        pagStatus = element "StatusCobranca" "<<enumeration>>" "aprovada, recusada" "Dominio" {
            properties {
                "servico" "Pagamento"
                "componente" "Pagamento (agregado)"
            }
        }
        pagRouting = element "RoutingPagamento" "<<enumeration>>" "pagamento.aprovado, pagamento.recusado" "Dominio" {
            properties {
                "servico" "Pagamento"
                "componente" "Porta de publicação de eventos"
            }
        }

        pagCobrarPorta = element "CobrarPedidoPorta" "<<interface>>" "+ executar(dados: unknown): Promise<ResultadoCobranca>" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Iniciar cobrança"
            }
        }
        pagOutbox = element "PersistenciaOutbox" "<<interface>>" "+ publicarPendentes(publicador: EventosPublicador): Promise<void>" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Repositório de pagamentos"
            }
        }
        pagRepoPorta = element "CobrancaRepositorio" "<<interface>>" "+ obterOuCriar(cobranca, simularRecusa, autorizar): Promise<CobrancaPersistida>" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Repositório de pagamentos"
            }
        }
        pagGatewayPorta = element "GatewayPagamento" "<<interface>>" "+ autorizar(valor: number, opcoes?: OpcoesAutorizacao): Promise<ResultadoAutorizacao>" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Porta do Gateway de pagamento"
            }
        }
        pagEventosPorta = element "EventosPublicador (Pagamento)" "<<interface>>" "+ publicar(routingKey: RoutingPagamento, mensagem: EventoPagamento): Promise<void>" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Porta de publicação de eventos"
            }
        }
        pagResultado = element "ResultadoCobranca" "<<DTO>>" "+ cobrancaId: number\n+ status: string" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Iniciar cobrança"
            }
        }
        pagPersistida = element "CobrancaPersistida" "<<DTO>>" "+ id, pedido_id, valor, status, simular_recusa, criado_em" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Repositório de pagamentos"
            }
        }
        pagEvento = element "EventoPagamento (Pagamento)" "<<DTO>>" "+ evento: string\n+ pedidoId: number\n+ valor: number\n+ data: string" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Porta de publicação de eventos"
            }
        }
        pagOpcoesAuth = element "OpcoesAutorizacao" "<<DTO>>" "+ simularRecusa?: boolean" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Porta do Gateway de pagamento"
            }
        }
        pagResAuth = element "ResultadoAutorizacao" "<<DTO>>" "+ aprovado: boolean" "Porta" {
            properties {
                "servico" "Pagamento"
                "componente" "Porta do Gateway de pagamento"
            }
        }

        pagCobrarUc = element "CobrarPedido" "<<class>>" "- cobrancaRepositorio, gatewayPagamento, eventosPublicador\n+ executar(dados: unknown): Promise<ResultadoCobranca>\n+ republicarPendentes(): Promise<void>" "CasoDeUso" {
            properties {
                "servico" "Pagamento"
                "componente" "Iniciar cobrança"
            }
        }

        pagRota = element "RotaPagamento" "<<module>>" "- cobrarPedido: CobrarPedidoPorta\n+ POST /cobrancas(req, res, next)" "Entrada" {
            properties {
                "servico" "Pagamento"
                "componente" "API REST de Pagamento"
            }
        }
        pagRepoMysql = element "CobrancaRepositorioMysql" "<<class>>" "- pool: Pool\n+ obterOuCriar(...)\n+ publicarPendentes(publicador)" "Saida" {
            properties {
                "servico" "Pagamento"
                "componente" "Adaptador de persistência"
            }
        }
        pagGatewayMock = element "GatewayPagamentoMock" "<<class>>" "+ autorizar(valor, opcoes?): Promise<ResultadoAutorizacao>" "Saida" {
            properties {
                "servico" "Pagamento"
                "componente" "Adaptador do gateway simulado"
            }
        }
        pagPubRabbit = element "EventosPublicadorRabbit (Pagamento)" "<<class>>" "- exchange: string\n- publicarMensagem: PublicarMensagem\n+ publicar(routingKey, mensagem)" "Saida" {
            properties {
                "servico" "Pagamento"
                "componente" "Publicador de eventos"
            }
        }
        pagContainer = element "ContainerPagamento" "<<module>>" "- workerOutbox: Timer\n+ criarApp(): Promise<Express>" "Composicao" {
            properties {
                "servico" "Pagamento"
                "componente" "Nenhum (composição)"
            }
        }
        pagRabbit = element "ConectarRabbit (Pagamento)" "<<module>>" "+ conectarRabbit(config, instalar): Promise<RabbitClient>" "Composicao" {
            properties {
                "servico" "Pagamento"
                "componente" "Nenhum (composição)"
            }
        }

        # Relações UML — Pagamento
        pagCobranca -> pagStatus "Usa"
        pagPersistida -> pagStatus "Usa"
        pagRepoPorta -> pagOutbox "Estende"
        pagCobrarUc -> pagCobrarPorta "Implementa" "" "Implementa"
        pagCobrarUc -> pagRepoPorta "Usa"
        pagCobrarUc -> pagGatewayPorta "Usa"
        pagCobrarUc -> pagEventosPorta "Usa"
        pagCobrarUc -> pagCobranca "Instancia"
        pagCobrarUc -> pagResultado "Retorna"
        pagCobrarPorta -> pagResultado "Retorna"
        pagRepoPorta -> pagCobranca "Recebe"
        pagRepoPorta -> pagPersistida "Retorna"
        pagOutbox -> pagEventosPorta "Usa"
        pagGatewayPorta -> pagOpcoesAuth "Recebe"
        pagGatewayPorta -> pagResAuth "Retorna"
        pagEventosPorta -> pagRouting "Usa"
        pagEventosPorta -> pagEvento "Publica"

        pagRota -> pagCobrarPorta "Chama"
        pagRepoMysql -> pagRepoPorta "Implementa" "" "Implementa"
        pagRepoMysql -> pagEventosPorta "Drena outbox via"
        pagGatewayMock -> pagGatewayPorta "Implementa" "" "Implementa"
        pagPubRabbit -> pagEventosPorta "Implementa" "" "Implementa"
        pagContainer -> pagRabbit "Inicializa"
        pagContainer -> pagRepoMysql "Cria"
        pagContainer -> pagGatewayMock "Cria"
        pagContainer -> pagPubRabbit "Cria"
        pagContainer -> pagCobrarPorta "Compõe CobrarPedido"
        pagContainer -> pagRota "Injeta porta"

        # ---------------------------------------------------------------------
        # 2. Código: Serviço de Pedidos (src/pedidos/, codigo-pedidos.md)
        # ---------------------------------------------------------------------
        pedCPedido = element "Pedido" "<<class>>" "+ id?, clienteId, itens, total, status, criadoEm?\n+ criar(dados): Pedido\n+ pagar(): void\n+ cancelar(): void" "Dominio" {
            properties {
                "servico" "Pedidos"
                "componente" "Pedido"
            }
        }
        pedCItemPedido = element "ItemPedido" "<<valueObject>>" "+ produtoId: number\n+ nomeProduto: string\n+ precoUnitario: number\n+ quantidade: number" "Dominio" {
            properties {
                "servico" "Pedidos"
                "componente" "Pedido"
            }
        }
        pedCStatus = element "StatusPedido" "<<enumeration>>" "AGUARDANDO_PAGAMENTO, PAGO, CANCELADO" "Dominio" {
            properties {
                "servico" "Pedidos"
                "componente" "Pedido"
            }
        }
        pedCValidador = element "ValidadorCheckout" "<<module>>" "+ normalizarCheckout(dados: unknown): CheckoutValido" "Dominio" {
            properties {
                "servico" "Pedidos"
                "componente" "Finalizar compra"
            }
        }
        pedCCheckoutValido = element "CheckoutValido" "<<DTO>>" "+ clienteId: string\n+ itens: ItemReserva[]\n+ simularRecusa: boolean" "Dominio" {
            properties {
                "servico" "Pedidos"
                "componente" "Finalizar compra"
            }
        }

        pedCFinalizarPorta = element "FinalizarCompraPorta" "<<interface>>" "+ executar(dados: Checkout): Promise<ResultadoCheckout>" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Finalizar compra"
            }
        }
        pedCConsultarPorta = element "ConsultarPedidoPorta" "<<interface>>" "+ executar(id, clienteId): Promise<PedidoConsultado>\n+ verificarAcesso(id, clienteId): Promise<boolean>" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Consultar pedidos"
            }
        }
        pedCProcessarPorta = element "ProcessarResultadoPagamentoPorta" "<<interface>>" "+ executar(dados: EventoPagamento): Promise<void>" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Atualizar status do pedido"
            }
        }
        pedCRepoPorta = element "PedidoRepositorio" "<<interface>>" "+ inserir, inserirItens, buscarPorId, buscarPorIdDoCliente\n+ pertenceAoCliente, atualizarStatus, buscarProdutos, remover" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Repositórios de Carrinho e Pedido"
            }
        }
        pedCEstoquePorta = element "EstoqueApi" "<<interface>>" "+ reservar(pedidoId: number, itens: ItemReserva[]): Promise<ResultadoReserva>" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Porta de Estoque"
            }
        }
        pedCPagamentoPorta = element "PagamentoApi" "<<interface>>" "+ cobrar(pedidoId, valor, opcoes?): Promise<ResultadoCobranca>" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Porta de Pagamento"
            }
        }
        pedCEventosPorta = element "EventosPublicador (Pedidos)" "<<interface>>" "+ publicar(routingKey: string, mensagem: EventoStatus): Promise<void>" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Porta de publicação de eventos"
            }
        }
        pedCCheckoutDto = element "Checkout" "<<DTO>>" "+ clienteId: string\n+ itens: ItemCheckout[]\n+ simularRecusa?: boolean" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Finalizar compra"
            }
        }
        pedCResultadoCheckout = element "ResultadoCheckout" "<<DTO>>" "+ pedidoId, status, total, pagamentoSolicitado" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Finalizar compra"
            }
        }
        pedCPedidoConsultado = element "PedidoConsultado" "<<DTO>>" "+ pedidoId, clienteId, status, total, itens" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Consultar pedidos"
            }
        }
        pedCEventoPag = element "EventoPagamento (Pedidos)" "<<DTO>>" "+ evento, pedidoId, valor?, data?" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Atualizar status do pedido"
            }
        }
        pedCEventoStatus = element "EventoStatus" "<<DTO>>" "+ evento, pedidoId, status, motivo?, data" "Porta" {
            properties {
                "servico" "Pedidos"
                "componente" "Porta de publicação de eventos"
            }
        }

        pedCFinalizarUc = element "FinalizarCompra" "<<class>>" "- pedidoRepositorio, estoqueApi, pagamentoApi\n+ executar(dados: Checkout): Promise<ResultadoCheckout>" "CasoDeUso" {
            properties {
                "servico" "Pedidos"
                "componente" "Finalizar compra"
            }
        }
        pedCConsultarUc = element "ConsultarPedido" "<<class>>" "- pedidoRepositorio\n+ executar(id, clienteId): Promise<PedidoConsultado>\n+ verificarAcesso(id, clienteId): Promise<boolean>" "CasoDeUso" {
            properties {
                "servico" "Pedidos"
                "componente" "Consultar pedidos"
            }
        }
        pedCProcessarUc = element "ProcessarResultadoPagamento" "<<class>>" "- pedidoRepositorio, eventosPublicador, processados: Set<string>\n+ executar(dados: EventoPagamento): Promise<void>" "CasoDeUso" {
            properties {
                "servico" "Pedidos"
                "componente" "Atualizar status do pedido"
            }
        }

        pedCRota = element "RotaPedidos" "<<module>>" "- finalizarCompra, consultarPedido\n+ POST /pedidos, GET /pedidos/:pedidoId, GET /pedidos/:pedidoId/acesso" "Entrada" {
            properties {
                "servico" "Pedidos"
                "componente" "API REST de Pedidos"
            }
        }
        pedCConsumidor = element "ConsumidorResultadoPagamento (Pedidos)" "<<module>>" "- processarResultadoPagamento\n+ consumir(canal, fila): Promise<void>" "Entrada" {
            properties {
                "servico" "Pedidos"
                "componente" "Consumidor de eventos de pagamento"
            }
        }
        pedCRepoMysql = element "PedidoRepositorioMysql" "<<class>>" "- pool: Pool\n+ inserir, inserirItens, buscarPorId, buscarPorIdDoCliente\n+ pertenceAoCliente, atualizarStatus, buscarProdutos, remover" "Saida" {
            properties {
                "servico" "Pedidos"
                "componente" "Adaptador de persistência"
            }
        }
        pedCEstoqueHttp = element "EstoqueApiHttp" "<<class>>" "- baseUrl: string\n+ reservar(pedidoId, itens): Promise<ResultadoReserva>" "Saida" {
            properties {
                "servico" "Pedidos"
                "componente" "Cliente REST de Estoque"
            }
        }
        pedCPagamentoHttp = element "PagamentoApiHttp" "<<class>>" "- baseUrl: string\n+ cobrar(pedidoId, valor, opcoes?): Promise<ResultadoCobranca>" "Saida" {
            properties {
                "servico" "Pedidos"
                "componente" "Cliente REST de Pagamento"
            }
        }
        pedCPubRabbit = element "EventosPublicadorRabbit (Pedidos)" "<<class>>" "- exchange: string\n- publicarMensagem: PublicarMensagem\n+ publicar(routingKey, mensagem)" "Saida" {
            properties {
                "servico" "Pedidos"
                "componente" "Publicador de eventos"
            }
        }
        pedCContainer = element "ContainerPedidos" "<<module>>" "+ criarApp(): Promise<Express>" "Composicao" {
            properties {
                "servico" "Pedidos"
                "componente" "Nenhum (composição)"
            }
        }

        # Relações UML — Pedidos
        pedCPedido -> pedCItemPedido "Compõe (1..*)"
        pedCPedido -> pedCStatus "Usa"
        pedCValidador -> pedCCheckoutValido "Retorna"

        pedCFinalizarUc -> pedCFinalizarPorta "Implementa" "" "Implementa"
        pedCConsultarUc -> pedCConsultarPorta "Implementa" "" "Implementa"
        pedCProcessarUc -> pedCProcessarPorta "Implementa" "" "Implementa"

        pedCFinalizarUc -> pedCRepoPorta "Usa"
        pedCFinalizarUc -> pedCEstoquePorta "Reserva"
        pedCFinalizarUc -> pedCPagamentoPorta "Cobra"
        pedCFinalizarUc -> pedCValidador "Normaliza entrada"
        pedCFinalizarUc -> pedCPedido "Cria"
        pedCFinalizarUc -> pedCCheckoutDto "Recebe"
        pedCFinalizarUc -> pedCResultadoCheckout "Retorna"

        pedCConsultarUc -> pedCRepoPorta "Consulta"
        pedCConsultarUc -> pedCPedidoConsultado "Retorna"

        pedCProcessarUc -> pedCRepoPorta "Atualiza"
        pedCProcessarUc -> pedCEventosPorta "Publica status"
        pedCProcessarUc -> pedCEventoPag "Recebe"
        pedCProcessarUc -> pedCEventoStatus "Emite"

        pedCRota -> pedCFinalizarPorta "Chama"
        pedCRota -> pedCConsultarPorta "Chama"
        pedCConsumidor -> pedCProcessarPorta "Chama"

        pedCRepoMysql -> pedCRepoPorta "Implementa" "" "Implementa"
        pedCEstoqueHttp -> pedCEstoquePorta "Implementa" "" "Implementa"
        pedCPagamentoHttp -> pedCPagamentoPorta "Implementa" "" "Implementa"
        pedCPubRabbit -> pedCEventosPorta "Implementa" "" "Implementa"

        pedCContainer -> pedCRepoMysql "Cria"
        pedCContainer -> pedCEstoqueHttp "Cria"
        pedCContainer -> pedCPagamentoHttp "Cria"
        pedCContainer -> pedCPubRabbit "Cria"
        pedCContainer -> pedCFinalizarPorta "Compõe FinalizarCompra"
        pedCContainer -> pedCConsultarPorta "Compõe ConsultarPedido"
        pedCContainer -> pedCProcessarPorta "Compõe ProcessarResultadoPagamento"
        pedCContainer -> pedCRota "Injeta portas"
        pedCContainer -> pedCConsumidor "Instala consumidor"

        # ---------------------------------------------------------------------
        # 3. Código: Serviço de Estoque (src/estoque/, codigo-estoque.md)
        # ---------------------------------------------------------------------
        estCItem = element "ItemEstoque" "<<class>>" "+ produtoId, saldo, reservado, disponivel\n+ podeReservar(qtd): boolean\n+ reservar(qtd), baixar(qtd), liberar(qtd), validarMovimento(qtd)" "Dominio" {
            properties {
                "servico" "Estoque"
                "componente" "ItemEstoque"
            }
        }
        estCReserva = element "Reserva" "<<valueObject>>" "+ pedidoId: number\n+ itens: ItemReserva[]" "Dominio" {
            properties {
                "servico" "Estoque"
                "componente" "Reserva"
            }
        }
        estCItemReserva = element "ItemReserva" "<<valueObject>>" "+ produtoId: number\n+ quantidade: number" "Dominio" {
            properties {
                "servico" "Estoque"
                "componente" "Reserva"
            }
        }
        estCValidador = element "ValidadorReserva" "<<module>>" "+ validarId(id: unknown): boolean\n+ normalizarReserva(dados: unknown): Reserva" "Dominio" {
            properties {
                "servico" "Estoque"
                "componente" "Reserva"
            }
        }
        estCTipoResultado = element "TipoResultadoPagamento" "<<enumeration>>" "PagamentoAprovado, PagamentoRecusado" "Dominio" {
            properties {
                "servico" "Estoque"
                "componente" "Aplicar resultado do pagamento"
            }
        }

        estCReservarPorta = element "ReservarEstoquePorta" "<<interface>>" "+ executar(dados: unknown): Promise<ResultadoReserva>" "Porta" {
            properties {
                "servico" "Estoque"
                "componente" "Reservar estoque"
            }
        }
        estCAplicarPorta = element "AplicarResultadoPagamentoPorta" "<<interface>>" "+ executar(dados: unknown): Promise<void>" "Porta" {
            properties {
                "servico" "Estoque"
                "componente" "Aplicar resultado do pagamento"
            }
        }
        estCRepoPorta = element "EstoqueRepositorio" "<<interface>>" "+ reservar(pedidoId, itens): Promise<ResultadoReserva>\n+ aplicarResultado(pedidoId, evento): Promise<void>" "Porta" {
            properties {
                "servico" "Estoque"
                "componente" "Repositório de Estoque"
            }
        }
        estCResultadoReserva = element "ResultadoReserva" "<<DTO>>" "+ ok: boolean\n+ motivo?: string" "Porta" {
            properties {
                "servico" "Estoque"
                "componente" "Reservar estoque"
            }
        }

        estCReservarUc = element "ReservarEstoque" "<<class>>" "- estoqueRepositorio: EstoqueRepositorio\n+ executar(dados: unknown): Promise<ResultadoReserva>" "CasoDeUso" {
            properties {
                "servico" "Estoque"
                "componente" "Reservar estoque"
            }
        }
        estCAplicarUc = element "AplicarResultadoPagamento" "<<class>>" "- estoqueRepositorio: EstoqueRepositorio\n+ executar(dados: unknown): Promise<void>" "CasoDeUso" {
            properties {
                "servico" "Estoque"
                "componente" "Aplicar resultado do pagamento"
            }
        }

        estCRota = element "RotaEstoque" "<<module>>" "- reservarEstoque: ReservarEstoquePorta\n+ POST /reservas(req, res, next)" "Entrada" {
            properties {
                "servico" "Estoque"
                "componente" "API REST de Estoque"
            }
        }
        estCConsumidor = element "ConsumidorResultadoPagamento (Estoque)" "<<module>>" "- aplicarResultadoPagamento\n+ consumir(canal, fila): Promise<void>" "Entrada" {
            properties {
                "servico" "Estoque"
                "componente" "Consumidor de eventos de pagamento"
            }
        }
        estCRepoMysql = element "EstoqueRepositorioMysql" "<<class>>" "- pool: Pool\n+ transacao(operacao)\n+ reservar(pedidoId, itens)\n+ aplicarResultado(pedidoId, evento)" "Saida" {
            properties {
                "servico" "Estoque"
                "componente" "Adaptador de persistência"
            }
        }
        estCContainer = element "ContainerEstoque" "<<module>>" "+ criarApp(): Promise<Express>" "Composicao" {
            properties {
                "servico" "Estoque"
                "componente" "Nenhum (composição)"
            }
        }
        estCRabbit = element "ConectarRabbit (Estoque)" "<<module>>" "+ conectarRabbit(config, instalar): Promise<RabbitClient>" "Composicao" {
            properties {
                "servico" "Estoque"
                "componente" "Nenhum (composição)"
            }
        }

        # Relações UML — Estoque
        estCReserva -> estCItemReserva "Compõe (1..*)"
        estCValidador -> estCReserva "Retorna"

        estCReservarUc -> estCReservarPorta "Implementa" "" "Implementa"
        estCAplicarUc -> estCAplicarPorta "Implementa" "" "Implementa"

        estCReservarUc -> estCRepoPorta "Usa"
        estCReservarUc -> estCValidador "Normaliza entrada"
        estCReservarUc -> estCResultadoReserva "Retorna"
        estCReservarPorta -> estCResultadoReserva "Retorna"

        estCAplicarUc -> estCRepoPorta "Usa"
        estCAplicarUc -> estCValidador "Valida pedidoId"
        estCAplicarUc -> estCTipoResultado "Verifica evento"

        estCRepoPorta -> estCItemReserva "Recebe"
        estCRepoPorta -> estCTipoResultado "Recebe"
        estCRepoPorta -> estCResultadoReserva "Retorna"

        estCRota -> estCReservarPorta "Chama"
        estCConsumidor -> estCAplicarPorta "Chama"
        estCRepoMysql -> estCRepoPorta "Implementa" "" "Implementa"

        estCContainer -> estCRepoMysql "Cria"
        estCContainer -> estCReservarPorta "Compõe ReservarEstoque"
        estCContainer -> estCAplicarPorta "Compõe AplicarResultadoPagamento"
        estCContainer -> estCRota "Injeta porta"
        estCContainer -> estCRabbit "Inicializa"
        estCContainer -> estCConsumidor "Instala consumidor"

        # ---------------------------------------------------------------------
        # 4. Código: Serviço de Notificação (src/notificacao/, codigo-notificacao.md)
        # ---------------------------------------------------------------------
        notCNotificacao = element "Notificacao" "<<class>>" "+ id?: number\n+ pedidoId: number\n+ canal: CanalNotificacao\n+ mensagem: string\n+ enviadoEm: Date" "Dominio" {
            properties {
                "servico" "Notificação"
                "componente" "Notificação"
            }
        }
        notCCanalEnum = element "CanalNotificacao" "<<enumeration>>" "email, push" "Dominio" {
            properties {
                "servico" "Notificação"
                "componente" "Notificação"
            }
        }

        notCNotificarPorta = element "NotificarMudancaStatusPorta" "<<interface>>" "+ executar(dados: unknown): Promise<void>" "Porta" {
            properties {
                "servico" "Notificação"
                "componente" "Notificar mudança de status"
            }
        }
        notCListarPorta = element "ListarNotificacoesPorta" "<<interface>>" "+ executar(pedidoId?: number): Promise<Notificacao[]>" "Porta" {
            properties {
                "servico" "Notificação"
                "componente" "Listar notificações"
            }
        }
        notCRepoPorta = element "NotificacaoRepositorio" "<<interface>>" "+ enviarUmaVez(chave, notificacao, enviar): Promise<void>\n+ listar(pedidoId?: number): Promise<Notificacao[]>" "Porta" {
            properties {
                "servico" "Notificação"
                "componente" "Repositório de notificações"
            }
        }
        notCCanalPorta = element "CanalEnvio" "<<interface>>" "+ enviar(notificacao: Aviso): Promise<ResultadoEnvio>" "Porta" {
            properties {
                "servico" "Notificação"
                "componente" "Porta do canal de envio"
            }
        }
        notCAviso = element "Aviso" "<<DTO>>" "+ pedidoId, canal, mensagem, enviadoEm" "Porta" {
            properties {
                "servico" "Notificação"
                "componente" "Porta do canal de envio"
            }
        }
        notCResultadoEnvio = element "ResultadoEnvio" "<<DTO>>" "+ ok: boolean" "Porta" {
            properties {
                "servico" "Notificação"
                "componente" "Porta do canal de envio"
            }
        }

        notCNotificarUc = element "NotificarMudancaStatus" "<<class>>" "- notificacaoRepositorio, canalEnvio\n+ executar(dados: unknown): Promise<void>" "CasoDeUso" {
            properties {
                "servico" "Notificação"
                "componente" "Notificar mudança de status"
            }
        }
        notCListarUc = element "ListarNotificacoes" "<<class>>" "- notificacaoRepositorio\n+ executar(pedidoId?: number): Promise<Notificacao[]>" "CasoDeUso" {
            properties {
                "servico" "Notificação"
                "componente" "Listar notificações"
            }
        }

        notCRota = element "RotaNotificacao" "<<module>>" "- listarNotificacoes: ListarNotificacoesPorta\n+ GET /notificacoes(req, res, next)" "Entrada" {
            properties {
                "servico" "Notificação"
                "componente" "API REST de Notificação"
            }
        }
        notCConsumidor = element "ConsumidorMudancaStatus" "<<module>>" "- notificarMudancaStatus: NotificarMudancaStatusPorta\n+ consumir(canal, fila): Promise<void>" "Entrada" {
            properties {
                "servico" "Notificação"
                "componente" "Consumidor de mudança de status"
            }
        }
        notCRepoMysql = element "NotificacaoRepositorioMysql" "<<class>>" "- pool: Pool\n+ enviarUmaVez(chave, notificacao, enviar)\n+ listar(pedidoId?)" "Saida" {
            properties {
                "servico" "Notificação"
                "componente" "Adaptador de persistência"
            }
        }
        notCCanalMock = element "CanalEnvioMock" "<<class>>" "+ enviar(notificacao: Aviso): Promise<ResultadoEnvio>" "Saida" {
            properties {
                "servico" "Notificação"
                "componente" "Adaptador de canal simulado"
            }
        }
        notCContainer = element "ContainerNotificacao" "<<module>>" "+ criarApp(): Promise<Express>" "Composicao" {
            properties {
                "servico" "Notificação"
                "componente" "Nenhum (composição)"
            }
        }
        notCRabbit = element "ConectarRabbit (Notificação)" "<<module>>" "+ conectarRabbit(config, instalar): Promise<RabbitClient>" "Composicao" {
            properties {
                "servico" "Notificação"
                "componente" "Nenhum (composição)"
            }
        }

        # Relações UML — Notificação
        notCNotificacao -> notCCanalEnum "Usa"
        notCAviso -> notCCanalEnum "Usa"

        notCNotificarUc -> notCNotificarPorta "Implementa" "" "Implementa"
        notCListarUc -> notCListarPorta "Implementa" "" "Implementa"

        notCNotificarUc -> notCRepoPorta "Usa"
        notCNotificarUc -> notCCanalPorta "Envia por"
        notCNotificarUc -> notCAviso "Monta"

        notCListarUc -> notCRepoPorta "Consulta"
        notCListarUc -> notCNotificacao "Retorna"
        notCListarPorta -> notCNotificacao "Retorna"

        notCRepoPorta -> notCAviso "Recebe"
        notCRepoPorta -> notCNotificacao "Retorna"
        notCCanalPorta -> notCAviso "Recebe"
        notCCanalPorta -> notCResultadoEnvio "Retorna"

        notCRota -> notCListarPorta "Chama"
        notCConsumidor -> notCNotificarPorta "Chama"
        notCRepoMysql -> notCRepoPorta "Implementa" "" "Implementa"
        notCCanalMock -> notCCanalPorta "Implementa" "" "Implementa"

        notCContainer -> notCRepoMysql "Cria"
        notCContainer -> notCCanalMock "Cria"
        notCContainer -> notCNotificarPorta "Compõe NotificarMudancaStatus"
        notCContainer -> notCListarPorta "Compõe ListarNotificacoes"
        notCContainer -> notCRota "Injeta porta"
        notCContainer -> notCRabbit "Inicializa"
        notCContainer -> notCConsumidor "Instala consumidor"

        # ---------------------------------------------------------------------
        # 5. Código: Serviço de Catálogo (desenho arquitetural, codigo-catalogo.md)
        # ---------------------------------------------------------------------
        catCProduto = element "Produto" "<<class>>" "+ id?, nome, descricao, preco, categoriaId, imagens, ativo\n+ ativar(), desativar(), atualizarPreco(novoPreco)" "Dominio,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Produto"
            }
        }
        catCCategoria = element "Categoria" "<<class>>" "+ id?: number\n+ nome: string\n+ slug: string" "Dominio,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Categoria"
            }
        }

        catCBuscarPorta = element "BuscarProdutosPorta" "<<interface>>" "+ executar(filtro: FiltroBusca): Promise<Produto[]>" "Porta,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Buscar produtos"
            }
        }
        catCConsultarPorta = element "ConsultarProdutoPorta" "<<interface>>" "+ executar(produtoId: number): Promise<Produto>" "Porta,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Consultar detalhes do produto"
            }
        }
        catCGerenciarPorta = element "GerenciarCatalogoPorta" "<<interface>>" "+ criar(dados), atualizar(id, dados), alterarStatus(id, ativo)" "Porta,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Gerenciar catálogo"
            }
        }
        catCRepoPorta = element "CatalogoRepositorio" "<<interface>>" "+ buscar(filtro), buscarPorId(id), salvar(produto), atualizar(produto), listarCategorias()" "Porta,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Repositório de Catálogo"
            }
        }
        catCStoragePorta = element "ArmazenamentoImagensPorta" "<<interface>>" "+ gravarImagem(produtoId, arquivo, tipoMime)\n+ obterUrls(produtoId): Promise<string[]>" "Porta,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Porta de armazenamento de imagens"
            }
        }
        catCFiltro = element "FiltroBusca" "<<DTO>>" "+ termo?: string\n+ categoriaId?: number\n+ apenasAtivos?: boolean" "Porta,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Buscar produtos"
            }
        }
        catCDadosProduto = element "DadosProduto" "<<DTO>>" "+ nome, descricao, preco, categoriaId, ativo?" "Porta,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Gerenciar catálogo"
            }
        }

        catCBuscarUc = element "BuscarProdutos" "<<class>>" "- catalogoRepositorio\n+ executar(filtro: FiltroBusca): Promise<Produto[]>" "CasoDeUso,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Buscar produtos"
            }
        }
        catCConsultarUc = element "ConsultarDetalhesProduto" "<<class>>" "- catalogoRepositorio, armazenamentoImagens\n+ executar(produtoId: number): Promise<Produto>" "CasoDeUso,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Consultar detalhes do produto"
            }
        }
        catCGerenciarUc = element "GerenciarCatalogo" "<<class>>" "- catalogoRepositorio, armazenamentoImagens\n+ criar(dados), atualizar(id, dados), alterarStatus(id, ativo)" "CasoDeUso,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Gerenciar catálogo"
            }
        }

        catCRota = element "RotaCatalogo" "<<module>>" "- buscarProdutos, consultarProduto, gerenciarCatalogo\n+ GET /produtos, GET /produtos/:id, POST /produtos, PATCH /produtos/:id/status" "Entrada,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "API REST de Catálogo"
            }
        }
        catCRepoMysql = element "CatalogoRepositorioMysql" "<<class>>" "- pool: Pool\n+ buscar, buscarPorId, salvar, atualizar, listarCategorias" "Saida,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Adaptador de persistência"
            }
        }
        catCStorageS3 = element "ArmazenamentoImagensS3" "<<class>>" "- bucket: string\n- clienteS3: S3Client\n+ gravarImagem, obterUrls" "Saida,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Adaptador de bucket S3"
            }
        }
        catCContainer = element "ContainerCatalogo" "<<module>>" "+ criarApp(): Promise<Express>" "Composicao,NaoImplementado" {
            properties {
                "servico" "Catálogo"
                "componente" "Nenhum (composição)"
            }
        }

        # Relações UML — Catálogo
        catCProduto -> catCCategoria "Pertence a"
        catCBuscarUc -> catCBuscarPorta "Implementa" "" "Implementa"
        catCConsultarUc -> catCConsultarPorta "Implementa" "" "Implementa"
        catCGerenciarUc -> catCGerenciarPorta "Implementa" "" "Implementa"

        catCBuscarUc -> catCRepoPorta "Consulta"
        catCBuscarUc -> catCFiltro "Recebe"
        catCBuscarUc -> catCProduto "Retorna"

        catCConsultarUc -> catCRepoPorta "Busca"
        catCConsultarUc -> catCStoragePorta "Obtém URLs"
        catCConsultarUc -> catCProduto "Retorna"

        catCGerenciarUc -> catCRepoPorta "Persiste"
        catCGerenciarUc -> catCStoragePorta "Grava imagens"
        catCGerenciarUc -> catCDadosProduto "Recebe"
        catCGerenciarUc -> catCProduto "Cria e atualiza"

        catCRepoPorta -> catCProduto "Persiste"
        catCRepoPorta -> catCCategoria "Lista"
        catCRepoPorta -> catCFiltro "Filtra"

        catCRota -> catCBuscarPorta "Chama"
        catCRota -> catCConsultarPorta "Chama"
        catCRota -> catCGerenciarPorta "Chama"
        catCRepoMysql -> catCRepoPorta "Implementa" "" "Implementa"
        catCStorageS3 -> catCStoragePorta "Implementa" "" "Implementa"

        catCContainer -> catCRepoMysql "Cria"
        catCContainer -> catCStorageS3 "Cria"
        catCContainer -> catCBuscarPorta "Compõe BuscarProdutos"
        catCContainer -> catCConsultarPorta "Compõe ConsultarDetalhesProduto"
        catCContainer -> catCGerenciarPorta "Compõe GerenciarCatalogo"
        catCContainer -> catCRota "Injeta portas"

        # ---------------------------------------------------------------------
        # 6. Código: Serviço de Identidade (desenho arquitetural, codigo-identidade.md)
        # ---------------------------------------------------------------------
        idCUsuario = element "Usuario" "<<class>>" "+ id?, nome, email, senhaHash, perfil, criadoEm?\n+ criar(dados): Usuario\n+ ehAdministrador(): boolean" "Dominio,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Usuário"
            }
        }
        idCPerfil = element "PerfilUsuario" "<<enumeration>>" "CLIENTE, ADMIN" "Dominio,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Usuário"
            }
        }

        idCCadastrarPorta = element "CadastrarClientePorta" "<<interface>>" "+ executar(dados: DadosCadastro): Promise<UsuarioPublico>" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Cadastrar cliente"
            }
        }
        idCAutenticarPorta = element "AutenticarUsuarioPorta" "<<interface>>" "+ executar(credenciais: Credenciais): Promise<TokenAcesso>" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Autenticar usuário"
            }
        }
        idCValidarPorta = element "ValidarTokenPorta" "<<interface>>" "+ executar(token: string): Promise<ClaimsToken>" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Validar token"
            }
        }
        idCRepoPorta = element "UsuarioRepositorio" "<<interface>>" "+ buscarPorEmail(email), buscarPorId(id), salvar(usuario)" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Repositório de usuários"
            }
        }
        idCTokenPorta = element "ProvedorToken" "<<interface>>" "+ gerar(claims: ClaimsToken): Promise<string>\n+ verificar(token: string): Promise<ClaimsToken>" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Porta de provedor de token"
            }
        }
        idCHashPorta = element "HashSenha" "<<interface>>" "+ gerar(senhaPlana): Promise<string>\n+ comparar(senhaPlana, hash): Promise<boolean>" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Porta de hash de senha"
            }
        }
        idCDadosCadastro = element "DadosCadastro" "<<DTO>>" "+ nome, email, senha" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Cadastrar cliente"
            }
        }
        idCUsuarioPublico = element "UsuarioPublico" "<<DTO>>" "+ id, nome, email, perfil" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Cadastrar cliente"
            }
        }
        idCCredenciais = element "Credenciais" "<<DTO>>" "+ email, senha" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Autenticar usuário"
            }
        }
        idCTokenAcesso = element "TokenAcesso" "<<DTO>>" "+ token, expiraEm" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Autenticar usuário"
            }
        }
        idCClaims = element "ClaimsToken" "<<DTO>>" "+ sub, perfil, exp" "Porta,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Validar token"
            }
        }

        idCCadastrarUc = element "CadastrarCliente" "<<class>>" "- usuarioRepositorio, hashSenha\n+ executar(dados: DadosCadastro): Promise<UsuarioPublico>" "CasoDeUso,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Cadastrar cliente"
            }
        }
        idCAutenticarUc = element "AutenticarUsuario" "<<class>>" "- usuarioRepositorio, hashSenha, provedorToken\n+ executar(credenciais: Credenciais): Promise<TokenAcesso>" "CasoDeUso,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Autenticar usuário"
            }
        }
        idCValidarUc = element "ValidarToken" "<<class>>" "- provedorToken\n+ executar(token: string): Promise<ClaimsToken>" "CasoDeUso,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Validar token"
            }
        }

        idCRota = element "RotaIdentidade" "<<module>>" "- cadastrarCliente, autenticarUsuario, validarToken\n+ POST /usuarios, POST /auth/login, GET /auth/validar" "Entrada,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "API REST de Identidade"
            }
        }
        idCRepoMysql = element "UsuarioRepositorioMysql" "<<class>>" "- pool: Pool\n+ buscarPorEmail, buscarPorId, salvar" "Saida,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Adaptador de persistência"
            }
        }
        idCTokenJwt = element "ProvedorTokenJwt" "<<class>>" "- segredo, expiracaoSegundos\n+ gerar(claims), verificar(token)" "Saida,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Adaptador JWT"
            }
        }
        idCHashBcrypt = element "HashSenhaBcrypt" "<<class>>" "- custoSalt: number\n+ gerar(senhaPlana), comparar(senhaPlana, hash)" "Saida,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Adaptador de criptografia"
            }
        }
        idCContainer = element "ContainerIdentidade" "<<module>>" "+ criarApp(): Promise<Express>" "Composicao,NaoImplementado" {
            properties {
                "servico" "Identidade"
                "componente" "Nenhum (composição)"
            }
        }

        # Relações UML — Identidade
        idCUsuario -> idCPerfil "Usa"
        idCUsuarioPublico -> idCPerfil "Usa"
        idCClaims -> idCPerfil "Usa"

        idCCadastrarUc -> idCCadastrarPorta "Implementa" "" "Implementa"
        idCAutenticarUc -> idCAutenticarPorta "Implementa" "" "Implementa"
        idCValidarUc -> idCValidarPorta "Implementa" "" "Implementa"

        idCCadastrarUc -> idCRepoPorta "Persiste"
        idCCadastrarUc -> idCHashPorta "Gera hash"
        idCCadastrarUc -> idCUsuario "Cria"
        idCCadastrarUc -> idCDadosCadastro "Recebe"
        idCCadastrarUc -> idCUsuarioPublico "Retorna"

        idCAutenticarUc -> idCRepoPorta "Busca"
        idCAutenticarUc -> idCHashPorta "Confere"
        idCAutenticarUc -> idCTokenPorta "Emite"
        idCAutenticarUc -> idCCredenciais "Recebe"
        idCAutenticarUc -> idCTokenAcesso "Retorna"
        idCAutenticarUc -> idCClaims "Monta"

        idCValidarUc -> idCTokenPorta "Verifica"
        idCValidarUc -> idCClaims "Retorna"

        idCRepoPorta -> idCUsuario "Persiste"
        idCTokenPorta -> idCClaims "Assina e valida"

        idCRota -> idCCadastrarPorta "Chama"
        idCRota -> idCAutenticarPorta "Chama"
        idCRota -> idCValidarPorta "Chama"

        idCRepoMysql -> idCRepoPorta "Implementa" "" "Implementa"
        idCTokenJwt -> idCTokenPorta "Implementa" "" "Implementa"
        idCHashBcrypt -> idCHashPorta "Implementa" "" "Implementa"

        idCContainer -> idCRepoMysql "Cria"
        idCContainer -> idCTokenJwt "Cria"
        idCContainer -> idCHashBcrypt "Cria"
        idCContainer -> idCCadastrarPorta "Compõe CadastrarCliente"
        idCContainer -> idCAutenticarPorta "Compõe AutenticarUsuario"
        idCContainer -> idCValidarPorta "Compõe ValidarToken"
        idCContainer -> idCRota "Injeta portas"
    }

    views {
        systemContext loja "Contexto" "Diagrama de Contexto - Loja Virtual" {
            include *
            autolayout tb
        }

        container loja "Containers" "Diagrama de Container - Loja Virtual" {
            include *
            autolayout lr
        }

        component nginx "Componentes-Nginx" "Diagrama de Componentes - Nginx (borda tracejada = só desenho)" {
            include *
            autolayout tb
        }

        component identidade "Componentes-Identidade" "Diagrama de Componentes - Serviço de Identidade (borda tracejada = só desenho)" {
            include *
            autolayout tb
        }

        component catalogo "Componentes-Catalogo" "Diagrama de Componentes - Serviço de Catálogo (borda tracejada = só desenho)" {
            include *
            autolayout tb
        }

        component estoque "Componentes-Estoque" "Diagrama de Componentes - Serviço de Estoque (borda tracejada = só desenho)" {
            include *
            autolayout tb
        }

        component pedidos "Componentes-Pedidos" "Diagrama de Componentes - Serviço de Pedidos (borda tracejada = só desenho)" {
            include *
            autolayout tb
        }

        component pagamento "Componentes-Pagamento" "Diagrama de Componentes - Serviço de Pagamento" {
            include *
            autolayout tb
        }

        component notificacao "Componentes-Notificacao" "Diagrama de Componentes - Serviço de Notificação" {
            include *
            autolayout tb
        }

        custom "Codigo-Identidade-Nucleo" "Diagrama de Código UML - Identidade (núcleo: domínio, portas e casos de uso; borda tracejada = só desenho)" {
            include idCUsuario idCPerfil
            include idCCadastrarPorta idCAutenticarPorta idCValidarPorta idCRepoPorta idCTokenPorta idCHashPorta
            include idCDadosCadastro idCUsuarioPublico idCCredenciais idCTokenAcesso idCClaims
            include idCCadastrarUc idCAutenticarUc idCValidarUc
            autolayout tb
        }

        custom "Codigo-Identidade-Adaptadores" "Diagrama de Código UML - Identidade (adaptadores e composição; borda tracejada = só desenho)" {
            include idCCadastrarPorta idCAutenticarPorta idCValidarPorta idCRepoPorta idCTokenPorta idCHashPorta
            include idCRota idCRepoMysql idCTokenJwt idCHashBcrypt idCContainer
            autolayout tb
        }

        custom "Codigo-Catalogo-Nucleo" "Diagrama de Código UML - Catálogo (núcleo: domínio, portas e casos de uso; borda tracejada = só desenho)" {
            include catCProduto catCCategoria
            include catCBuscarPorta catCConsultarPorta catCGerenciarPorta catCRepoPorta catCStoragePorta catCFiltro catCDadosProduto
            include catCBuscarUc catCConsultarUc catCGerenciarUc
            autolayout tb
        }

        custom "Codigo-Catalogo-Adaptadores" "Diagrama de Código UML - Catálogo (adaptadores e composição; borda tracejada = só desenho)" {
            include catCBuscarPorta catCConsultarPorta catCGerenciarPorta catCRepoPorta catCStoragePorta
            include catCRota catCRepoMysql catCStorageS3 catCContainer
            autolayout tb
        }

        custom "Codigo-Estoque-Nucleo" "Diagrama de Código UML - Estoque (núcleo: domínio, portas e casos de uso)" {
            include estCItem estCReserva estCItemReserva estCValidador estCTipoResultado
            include estCReservarPorta estCAplicarPorta estCRepoPorta estCResultadoReserva
            include estCReservarUc estCAplicarUc
            autolayout tb
        }

        custom "Codigo-Estoque-Adaptadores" "Diagrama de Código UML - Estoque (adaptadores e composição)" {
            include estCReservarPorta estCAplicarPorta estCRepoPorta
            include estCRota estCConsumidor estCRepoMysql estCContainer estCRabbit
            autolayout tb
        }

        custom "Codigo-Pedidos-Nucleo" "Diagrama de Código UML - Pedidos (núcleo: domínio, portas e casos de uso)" {
            include pedCPedido pedCItemPedido pedCStatus pedCValidador pedCCheckoutValido
            include pedCFinalizarPorta pedCConsultarPorta pedCProcessarPorta pedCRepoPorta pedCEstoquePorta pedCPagamentoPorta pedCEventosPorta
            include pedCCheckoutDto pedCResultadoCheckout pedCPedidoConsultado pedCEventoPag pedCEventoStatus
            include pedCFinalizarUc pedCConsultarUc pedCProcessarUc
            autolayout tb
        }

        custom "Codigo-Pedidos-Adaptadores" "Diagrama de Código UML - Pedidos (adaptadores e composição)" {
            include pedCFinalizarPorta pedCConsultarPorta pedCProcessarPorta pedCRepoPorta pedCEstoquePorta pedCPagamentoPorta pedCEventosPorta
            include pedCRota pedCConsumidor pedCRepoMysql pedCEstoqueHttp pedCPagamentoHttp pedCPubRabbit pedCContainer
            autolayout tb
        }

        custom "Codigo-Pagamento-Nucleo" "Diagrama de Código UML - Pagamento (núcleo: domínio, portas e caso de uso)" {
            include pagCobranca pagStatus pagRouting
            include pagCobrarPorta pagOutbox pagRepoPorta pagGatewayPorta pagEventosPorta
            include pagResultado pagPersistida pagEvento pagOpcoesAuth pagResAuth
            include pagCobrarUc
            autolayout tb
        }

        custom "Codigo-Pagamento-Adaptadores" "Diagrama de Código UML - Pagamento (adaptadores e composição)" {
            include pagCobrarPorta pagRepoPorta pagGatewayPorta pagEventosPorta
            include pagRota pagRepoMysql pagGatewayMock pagPubRabbit pagContainer pagRabbit
            autolayout tb
        }

        custom "Codigo-Notificacao-Nucleo" "Diagrama de Código UML - Notificação (núcleo: domínio, portas e casos de uso)" {
            include notCNotificacao notCCanalEnum
            include notCNotificarPorta notCListarPorta notCRepoPorta notCCanalPorta notCAviso notCResultadoEnvio
            include notCNotificarUc notCListarUc
            autolayout tb
        }

        custom "Codigo-Notificacao-Adaptadores" "Diagrama de Código UML - Notificação (adaptadores e composição)" {
            include notCNotificarPorta notCListarPorta notCRepoPorta notCCanalPorta
            include notCRota notCConsumidor notCRepoMysql notCCanalMock notCContainer notCRabbit
            autolayout tb
        }

        styles {
            element "Person" {
                shape Person
                background #08427b
                color #ffffff
            }
            element "Software System" {
                background #1168bd
                color #ffffff
            }
            element "Externo" {
                background #999999
                color #ffffff
            }
            element "Container" {
                background #438dd5
                color #ffffff
            }
            element "Serviço" {
                shape Hexagon
            }
            element "Front-end" {
                shape WebBrowser
            }
            element "Broker" {
                shape Pipe
            }
            element "Banco" {
                shape Cylinder
            }
            element "Bucket" {
                shape Folder
                background #e8a33d
                color #000000
            }
            element "Component" {
                background #85bbf0
                color #000000
            }
            element "Entrada" {
                background #7fb069
            }
            element "CasoDeUso" {
                background #f2c14e
            }
            element "Dominio" {
                background #e07a5f
            }
            element "Porta" {
                background #b8b8d1
            }
            element "Saida" {
                background #9ad1d4
            }
            element "Composicao" {
                background #c9b1ff
                color #000000
            }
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
