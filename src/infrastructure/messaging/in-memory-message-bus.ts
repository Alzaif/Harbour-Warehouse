import type { MessageBusPort } from '../../domain/ports/message-bus.port.js';

type Handler = (message: { type: string }) => void | Promise<void>;

export class InMemoryMessageBus implements MessageBusPort {
  private readonly handlers = new Map<string, Set<Handler>>();

  async publish<T extends { type: string }>(message: T): Promise<void> {
    const set = this.handlers.get(message.type);
    if (!set) return;
    await Promise.all([...set].map((h) => h(message)));
  }
}
