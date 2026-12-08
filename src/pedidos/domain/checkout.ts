import { erro, registro } from './erro';
// Validação da entrada do checkout (RF05). Ficava no API Gateway em Node;
// com o Nginx como gateway (ADR-0006), Pedidos valida a própria entrada.
export interface CheckoutValido {
  clienteId: string;
  itens: { produtoId: number; quantidade: number }[];
  simularRecusa: boolean;
}
function inteiroPositivo(valor: unknown): valor is number {
  return (
    typeof valor === 'number' &&
    Number.isInteger(valor) &&
    valor > 0 &&
    valor <= 2147483647
  );
}
function parseQuantidade(valor: unknown): number {
  if (typeof valor === 'number') return valor;
  if (typeof valor === 'string' && valor.trim() !== '') return Number(valor);
  return NaN;
}
export function normalizarCheckout(dados: unknown): CheckoutValido {
  if (!registro(dados)) throw erro(400, 'corpo do checkout invalido');
  const { clienteId, itens, simularRecusa } = dados;
  if (typeof clienteId !== 'string' || !clienteId.trim())
    throw erro(400, 'clienteId e obrigatorio');
  const clienteIdLimpo = clienteId.trim();
  if (clienteIdLimpo.length > 64)
    throw erro(400, 'clienteId excede o limite de 64 caracteres');
  if (!Array.isArray(itens) || itens.length === 0)
    throw erro(400, 'itens e obrigatorio');
  if (simularRecusa !== undefined && typeof simularRecusa !== 'boolean')
    throw erro(400, 'simularRecusa deve ser booleano');
  return {
    clienteId: clienteIdLimpo,
    itens: (itens as unknown[]).map((item) => {
      const quantidade = registro(item) ? parseQuantidade(item.quantidade) : NaN;
      if (
        !registro(item) ||
        !inteiroPositivo(item.produtoId) ||
        !inteiroPositivo(quantidade)
      )
        throw erro(
          400,
          'cada item precisa de produtoId e quantidade inteira maior que zero'
        );
      return { produtoId: item.produtoId, quantidade };
    }),
    simularRecusa: simularRecusa ?? false,
  };
}
