import type { ConfirmChannel } from 'amqplib';
import type {
  EventoPagamento,
  ProcessarResultadoPagamentoPorta,
} from '../../application/ports';
import { mensagemErro } from '../../domain/erro';
// Adaptador de entrada: consumidor de eventos do RabbitMQ.
// Traduz a mensagem em chamada ao caso de uso ProcessarResultadoPagamento.
async function consumidorResultadoPagamento({
  canal,
  fila,
  processarResultadoPagamento,
}: {
  canal: ConfirmChannel;
  fila: string;
  processarResultadoPagamento: ProcessarResultadoPagamentoPorta;
}) {
  await canal.assertQueue(fila, { durable: true });
  await canal.bindQueue(fila, 'loja.eventos', 'pagamento.aprovado');
  await canal.bindQueue(fila, 'loja.eventos', 'pagamento.recusado');
  await canal.assertQueue(fila + '.erro', { durable: true });
  await canal.assertQueue(fila + '.retry', {
    durable: true,
    arguments: {
      'x-message-ttl': 2000,
      'x-dead-letter-exchange': '',
      'x-dead-letter-routing-key': fila,
    },
  });
  await canal.prefetch(1);

  return canal.consume(fila, async (msg) => {
    if (!msg) return;
    try {
      const conteudo: EventoPagamento = JSON.parse(msg.content.toString());
      await processarResultadoPagamento.executar(conteudo);
      canal.ack(msg);
    } catch (erro) {
      console.error('[pedidos] falha ao processar evento:', mensagemErro(erro));
      const tentativas = Number(msg.properties.headers?.tentativas || 0);
      const destino =
        erro instanceof SyntaxError || tentativas >= 3
          ? fila + '.erro'
          : fila + '.retry';
      try {
        await new Promise<void>((resolve, reject) =>
          canal.sendToQueue(
            destino,
            msg.content,
            {
              persistent: true,
              contentType: 'application/json',
              headers: { tentativas: tentativas + 1, erro: mensagemErro(erro) },
            },
            (err) => (err ? reject(err) : resolve())
          )
        );
        canal.ack(msg);
      } catch (falha) {
        console.error(
          '[pedidos] falha ao preservar mensagem:',
          mensagemErro(falha)
        );
        try {
          canal.nack(msg, false, true);
        } catch (_) {
          /* conexao fechada devolve mensagens sem ack */
        }
      }
    }
  });
}

export = consumidorResultadoPagamento;
