/* Pure draw rules shared by the page and its checks. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CinemaCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX = 1000000;
  function initial(pool) {
    return {version: 1, poolId: pool.id, mode: 'votes', films: pool.films.map(f => ({id: f.id, votes: 0, coefficient: 1})), history: []};
  }
  function validate(input, pool) {
    if (!input || input.version !== 1 || input.poolId !== pool.id || !['votes', 'manual'].includes(input.mode)) throw Error('Файл относится к другому списку фильмов или имеет неверный формат.');
    if (!Array.isArray(input.films) || input.films.length !== pool.films.length || !Array.isArray(input.history) || input.history.length >= pool.films.length) throw Error('Неверное число фильмов или результатов.');
    const ids = new Set(pool.films.map(f => f.id)), seen = new Set();
    const films = input.films.map(f => {
      if (!f || !ids.has(f.id) || seen.has(f.id) || !Number.isSafeInteger(f.votes) || f.votes < 0 || f.votes > MAX || typeof f.coefficient !== 'number' || !Number.isFinite(f.coefficient) || f.coefficient < 0.000001 || f.coefficient > MAX) throw Error('Голоса должны быть целыми от 0 до 1 000 000, коэффициенты — от 0,000001 до 1 000 000.');
      seen.add(f.id); return {id: f.id, votes: f.votes, coefficient: f.coefficient};
    });
    const out = {version: 1, poolId: pool.id, mode: input.mode, films, history: []};
    const eliminated = new Set();
    for (const item of input.history) {
      if (!item || !ids.has(item.id) || eliminated.has(item.id)) throw Error('Фильм не может выбыть дважды.');
      const segment = segments(out).find(s => s.id === item.id);
      eliminated.add(item.id);
      out.history.push({id: item.id, probability: segment.probability, time: typeof item.time === 'string' ? item.time.slice(0, 40) : ''});
    }
    return out;
  }
  function segments(state) {
    const removed = new Set(state.history.map(h => h.id));
    const films = state.films.filter(f => !removed.has(f.id));
    const weights = films.map(f => state.mode === 'votes' ? 1 / (f.votes + 1) : f.coefficient);
    const total = weights.reduce((sum, w) => sum + w, 0);
    let start = 0;
    return films.map((f, index) => {
      const probability = weights[index] / total;
      const end = index === films.length - 1 ? 1 : start + probability;
      const segment = {id: f.id, weight: weights[index], probability, start, end};
      start = end; return segment;
    });
  }
  function choose(parts, unit) {
    if (!parts.length || !Number.isFinite(unit) || unit < 0 || unit >= 1) throw Error('Неверный случайный выбор.');
    return parts.find(s => unit >= s.start && unit < s.end) || parts[parts.length - 1];
  }
  function rotationFor(part, current, unit) {
    if (!part || unit < 0 || unit >= 1 || !Number.isFinite(unit)) throw Error('Неверное положение колеса.');
    const position = part.start + (part.end - part.start) * (0.2 + 0.6 * unit);
    const target = ((360 - position * 360) % 360 + 360) % 360;
    const normal = ((current % 360) + 360) % 360;
    return current + 6 * 360 + ((target - normal + 360) % 360);
  }
  return {initial, validate, segments, choose, rotationFor};
});
