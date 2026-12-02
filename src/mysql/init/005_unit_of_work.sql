-- Aplicável também a volumes existentes, sem reclassificar dados históricos.
CREATE TABLE IF NOT EXISTS pedidos_eventos (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, pedido_id INT NOT NULL UNIQUE,
 routing_key VARCHAR(64) NOT NULL, mensagem JSON NOT NULL,
 publicado BOOLEAN NOT NULL DEFAULT FALSE,
 criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (pedido_id) REFERENCES pedidos(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS pagamento_processamentos (
 pedido_id INT PRIMARY KEY, valor DECIMAL(10,2) NOT NULL,
 simular_recusa BOOLEAN NOT NULL, estado VARCHAR(16) NOT NULL, token VARCHAR(36) NOT NULL,
 atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CHECK (estado IN ('processando','concluido','incerto'))
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS notificacao_entregas (
 chave VARCHAR(255) PRIMARY KEY, versao INT NOT NULL DEFAULT 0,
 bloqueado_ate DATETIME(3) NULL
) ENGINE=InnoDB;
