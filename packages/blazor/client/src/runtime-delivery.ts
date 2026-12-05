import { createDelivery, type Delivery, type DeliveryOptions } from "./delivery";

/** All component kinds share the same dispatcher and ordered queue for each Blazor runtime. */
export function createRuntimeDelivery(
  output: DeliveryOptions["console"], transportDeadline?: DeliveryOptions["transportDeadline"],
  editStreams?: DeliveryOptions["editStreams"],
): typeof createDelivery {
  const routes = new Map<string, { connectionId: string; options: DeliveryOptions }>();
  const shared = createDelivery({
    console: output,
    transportDeadline,
    editStreams,
    onMessage(message, id) {
      routes.get(id)?.options.onMessage(message, id);
    },
    canRecoverCommands(id, connectionId) {
      const route = routes.get(id);
      return route?.connectionId === connectionId && route.options.canRecoverCommands?.(id, connectionId) === true;
    },
    onEditAdmitted(id, connectionId, isCurrent) {
      const route = routes.get(id);
      if (route?.connectionId === connectionId) route.options.onEditAdmitted?.(id, connectionId, isCurrent);
    },
    onEditSize(id, connectionId, exceeded) {
      const route = routes.get(id);
      if (route?.connectionId === connectionId) route.options.onEditSize?.(id, connectionId, exceeded);
    },
    onEditStopped(id, connectionId) {
      const route = routes.get(id);
      if (route?.connectionId === connectionId) route.options.onEditStopped?.(id, connectionId);
    },
  });

  return function bind(options: DeliveryOptions): Delivery {
    return {
      ...shared,
      module: {
        connect(id, connectionId, endpoint, message, runtime) {
          const previous = routes.get(id);
          const current = { connectionId, options };
          routes.set(id, current);
          try {
            shared.module.connect(id, connectionId, endpoint, message, runtime);
          } catch (error) {
            if (routes.get(id) === current) {
              if (previous) routes.set(id, previous);
              else routes.delete(id);
            }
            throw error;
          }
        },
        receive(id, connectionId, message) {
          const route = routes.get(id);
          if (route?.options !== options || route.connectionId !== connectionId) return "ignored";
          return shared.module.receive(id, connectionId, message);
        },
        disconnect(id, connectionId) {
          const route = routes.get(id);
          if (route?.options !== options || route.connectionId !== connectionId) return;
          routes.delete(id);
          shared.module.disconnect(id, connectionId);
        },
      },
    };
  };
}
