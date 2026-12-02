import type Notificacao = require('../../domain/notificacao');
export interface Aviso {
  pedidoId: number;
  canal: 'email' | 'push';
  mensagem: string;
  enviadoEm: string;
}
export interface NotificacaoRepositorio {
  prepararEnvio(
    chave: string,
    notificacao: Aviso
  ): Promise<{ id: number; versao: number } | null>;
  confirmarEnvio(
    chave: string,
    versao: number,
    enviadoEm: string
  ): Promise<void>;
  liberarEnvio(chave: string, versao: number): Promise<void>;
  listar(pedidoId?: number): Promise<Notificacao[]>;
}
export interface CanalEnvio {
  enviar(notificacao: Aviso & { chave?: string }): Promise<{ ok: boolean }>;
}
export interface NotificarMudancaStatusPorta {
  executar(dados: unknown): Promise<void>;
}
export interface ListarNotificacoesPorta {
  executar(pedidoId?: number): Promise<Notificacao[]>;
}
