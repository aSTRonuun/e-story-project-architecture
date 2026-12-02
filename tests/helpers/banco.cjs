const mysql = require('/app/node_modules/mysql2/promise');
const { readFileSync, readdirSync } = require('node:fs');
module.exports = async function criarBancoTeste(prefixo = 'uow') {
  const nome = `${prefixo}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const config = {
    host: 'mysql',
    user: 'root',
    password: 'root',
    multipleStatements: true,
    timezone: 'Z',
  };
  const admin = await mysql.createConnection(config);
  try {
    await admin.query(`CREATE DATABASE ${nome}`);
  } finally {
    await admin.end();
  }
  const pool = mysql.createPool({ ...config, database: nome });
  for (const arq of readdirSync('/projeto/src/mysql/init')
    .filter((n) => n.endsWith('.sql'))
    .sort())
    await pool.query(readFileSync('/projeto/src/mysql/init/' + arq, 'utf8'));
  return pool;
};
