CREATE TABLE IF NOT EXISTS sessao (id TEXT PRIMARY KEY, criada TEXT NOT NULL, expira TEXT NOT NULL, aparelho TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS codigo_usado (passo INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS auditoria (id INTEGER PRIMARY KEY AUTOINCREMENT, quando TEXT NOT NULL, origem TEXT NOT NULL, acao TEXT NOT NULL, detalhe TEXT);
CREATE INDEX IF NOT EXISTS auditoria_origem ON auditoria (origem, id);
CREATE TRIGGER IF NOT EXISTS auditoria_sem_edicao BEFORE UPDATE ON auditoria BEGIN SELECT RAISE(ABORT, 'auditoria nao pode ser alterada'); END;
CREATE TRIGGER IF NOT EXISTS auditoria_sem_apagar BEFORE DELETE ON auditoria WHEN OLD.quando > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-180 days') BEGIN SELECT RAISE(ABORT, 'auditoria guardada por 180 dias'); END;
CREATE TABLE IF NOT EXISTS pedido_titular (protocolo TEXT PRIMARY KEY, quando TEXT NOT NULL, prazo TEXT NOT NULL, tipo TEXT NOT NULL, contato TEXT NOT NULL, mensagem TEXT NOT NULL, situacao TEXT NOT NULL DEFAULT 'aberto', encerrado TEXT);
