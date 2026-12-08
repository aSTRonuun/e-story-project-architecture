import type { UnidadeDeTrabalho } from '../ports/unidade-de-trabalho';
import type { Checkout, ResultadoCheckout } from '../ports';
import type { FinalizarCompraPorta, EstoqueApi, PagamentoApi } from '../ports';
import { Pedido, STATUS } from '../../domain/pedido';
import { normalizarCheckout } from '../../domain/checkout';

// RF05 - Finalizar compra:
// 1. le nome e preco dos produtos (mock, sem servico de Catalogo na demo)
// 2. cria o pedido para obter o id
// 3. reserva estoque (REST, precisa de resposta imediata - ADR-0003);
//    se a reserva falhar o pedido e apagado, como manda o RF05
// 4. dispara a cobranca no Pagamento
class FinalizarCompra implements FinalizarCompraPorta {
  private readonly unidadeDeTrabalho: UnidadeDeTrabalho;
  private readonly estoqueApi: EstoqueApi;
  private readonly pagamentoApi: PagamentoApi;

  constructor({
    unidadeDeTrabalho,
    estoqueApi,
    pagamentoApi,
  }: {
    unidadeDeTrabalho: UnidadeDeTrabalho;
    estoqueApi: EstoqueApi;
    pagamentoApi: PagamentoApi;
  }) {
    this.unidadeDeTrabalho = unidadeDeTrabalho;
    this.estoqueApi = estoqueApi;
    this.pagamentoApi = pagamentoApi;
  }

  async executar(dados: Checkout): Promise<ResultadoCheckout> {
    // 0. valida e normaliza a entrada (antes feito no API Gateway em Node)
    const { clienteId, itens, simularRecusa } = normalizarCheckout(dados);
    const { pedidoId, total } = await this.unidadeDeTrabalho.executar(
      async ({ pedidos }) => {
        const produtos = await pedidos.buscarProdutos(
          itens.map((i) => i.produtoId)
        );
        const porId = new Map(produtos.map((p) => [p.id, p]));

        const itensDoPedido = itens.map((item) => {
          const produto = porId.get(item.produtoId);
          if (!produto) {
            throw Pedido.erro(404, `produto ${item.produtoId} nao encontrado`);
          }
          // copia de nome e preco no momento da compra (ADR-0002)
          return {
            produtoId: produto.id,
            nomeProduto: produto.nome,
            precoUnitario: produto.preco,
            quantidade: item.quantidade,
          };
        });

        // 2. cria o pedido para ter o id (a reserva fica vinculada a ele)
        const pedido = Pedido.criar({ clienteId, itens: itensDoPedido });
        const pedidoId = await pedidos.inserir(pedido);
        await pedidos.inserirItens(pedidoId, itensDoPedido);

        return { pedidoId, total: pedido.total };
      }
    );

    // 3. reserva de estoque com o id do pedido (RF05/ADR-0003)
    // Nenhuma transação aberta durante HTTP. Erro técnico mantém o registro,
    // pois a reserva ou cobrança podem ter sido efetivadas remotamente.
    const reserva = await this.estoqueApi.reservar(
      pedidoId,
      itens.map(({ produtoId, quantidade }) => ({ produtoId, quantidade }))
    );
    if (!reserva.ok) {
      // RF05: item esgotou -> o pedido nao e criado e o cliente e informado
      await this.unidadeDeTrabalho.executar(({ pedidos }) =>
        pedidos.remover(pedidoId)
      );
      throw Pedido.erro(409, reserva.motivo || 'estoque insuficiente');
    }

    // 4. cobranca sincrona; o Pagamento publica o resultado como evento (ADR-0003)
    const cobranca = await this.pagamentoApi.cobrar(pedidoId, total, {
      simularRecusa,
    });

    return {
      pedidoId,
      status: STATUS.AGUARDANDO_PAGAMENTO,
      total,
      pagamentoSolicitado: cobranca.status,
    };
  }
}

export = FinalizarCompra;
