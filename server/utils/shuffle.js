/**
 * Fisher-Yates shuffle — cryptographically unbiased
 * @param {Array} array - Array to shuffle (mutates a copy)
 * @returns {Array} New shuffled array
 */
function shuffle(array) {
  const arr = [...array]; // Don't mutate original
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generate a random short ID (6 uppercase chars)
 * @returns {string}
 */
function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  for (let i = 0; i < 6; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

module.exports = { shuffle, generateRoomId };
