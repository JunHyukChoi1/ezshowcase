// network.js — Phase 2에서 구현
const Network = (() => {
  async function isOnline() { return true; }
  function addListener(callback) {}
  return { isOnline, addListener };
})();