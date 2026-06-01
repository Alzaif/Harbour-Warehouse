export interface MessageBusPort {
  publish<T extends { type: string }>(message: T): Promise<void>;
}
