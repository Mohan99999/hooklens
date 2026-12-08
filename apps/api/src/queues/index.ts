import { Queue } from "bullmq";
import { Redis } from "ioredis";

export const DELIVERY_QUEUE = "webhook-deliveries";

export function createRedis(url: string) {
  // BullMQ requires maxRetriesPerRequest: null on its connections.
  return new Redis(url, { maxRetriesPerRequest: null, lazyConnect: true });
}

export function createDeliveryQueue(connection: Redis) {
  return new Queue(DELIVERY_QUEUE, { connection });
}
