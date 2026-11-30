// Backend integration boundary. Endpoint contracts will be added only after approval.
export const api = {
  request: async () => {
    throw new Error('Backend integration is not configured for Phase 8A.');
  },
};
