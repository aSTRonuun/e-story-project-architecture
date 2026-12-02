// Executar apenas em stack isolado: esta verificação pressupõe o broker desligado na fase offline.
const mysql = require('/app/node_modules/mysql2/promise');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const pool = mysql.createPool({
  host: 'mysql',
  user: 'root',
  password: 'root',
  database: 'loja_virtual',
});
const sql = async (q, p = []) => (await pool.execute(q, p))[0];
const arquivo = '/tmp/uow-recuperacao.json';
(async () => {
  if (process.argv[2] === 'offline') {
    const produtoId = 1800000000 + Math.floor(Math.random() * 10000000);
    await sql('INSERT INTO produtos (id,nome,preco) VALUES (?,?,10)', [
      produtoId,
      'TESTE UOW recuperação',
    ]);
    await sql('INSERT INTO estoque (produto_id,saldo) VALUES (?,10)', [
      produtoId,
    ]);
    const r = await fetch('http://gateway:3000/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        clienteId: 'uow-recuperacao-' + produtoId,
        itens: [{ produtoId, quantidade: 2 }],
      }),
    });
    assert.equal(r.status, 201);
    const body = await r.json();
    const id = body.pedidoId;
    fs.writeFileSync(arquivo, JSON.stringify({ id, produtoId }));
    assert.equal(
      (await sql('SELECT status FROM pedidos WHERE id=?', [id]))[0].status,
      'Aguardando pagamento'
    );
    assert.equal(
      (
        await sql('SELECT publicado FROM pagamento_eventos WHERE pedido_id=?', [
          id,
        ])
      )[0].publicado,
      0
    );
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produtoId,
        ])
      )[0],
      { saldo: 10, reservado: 2 }
    );
    console.log(
      'Broker offline: pedido preservado, reserva pendente, cobrança aprovada e outbox não publicada.',
      JSON.stringify({ id, produtoId })
    );
  } else if (process.argv[2] === 'recuperado') {
    const { id, produtoId } = JSON.parse(fs.readFileSync(arquivo));
    let pronto = false;
    for (let i = 0; i < 300; i++) {
      const [pedido] = await sql('SELECT status FROM pedidos WHERE id=?', [id]);
      const n = await sql(
        'SELECT * FROM notificacoes WHERE pedido_id=? AND enviado_em IS NOT NULL',
        [id]
      );
      if (pedido?.status === 'Pago' && n.length === 1) {
        pronto = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal(pronto, true);
    assert.equal(
      (
        await sql('SELECT publicado FROM pagamento_eventos WHERE pedido_id=?', [
          id,
        ])
      )[0].publicado,
      1
    );
    assert.equal(
      (
        await sql('SELECT publicado FROM pedidos_eventos WHERE pedido_id=?', [
          id,
        ])
      )[0].publicado,
      1
    );
    assert.deepEqual(
      (
        await sql('SELECT saldo,reservado FROM estoque WHERE produto_id=?', [
          produtoId,
        ])
      )[0],
      { saldo: 8, reservado: 0 }
    );
    console.log(
      'Recuperação automática: duas outboxes publicadas, pedido Pago, estoque baixado e notificação única.',
      JSON.stringify({ id, produtoId })
    );
  } else throw new Error('Use offline ou recuperado');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
