// Походы: кто ушёл, что принесёт и когда вернётся. Время считается по часам, поэтому поход идёт и при закрытой игре.
import { CHARACTERS, FIND_INCOME, PARTY_SIZE, TRIP_POWER, TRIPS } from './config.js';
import { foreverTeam } from './forever.js';

export const tripById = Object.fromEntries(TRIPS.map((t) => [t.id, t]));
export const FINDS = TRIPS.flatMap((t) => t.finds);
const rankOf = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.rank]));

/** Персонаж в походе: не кликает, и его способность не работает. */
export function isAway(state, id) {
  for (const key in state.trips) if (!state.trips[key].home && state.trips[key].party.includes(id)) return true;
  return false;
}

/** Кто сейчас кликает. */
export const activeTeam = (state) => Object.keys(state.team).filter((id) => !isAway(state, id));

/** Кого сейчас можно отправить: в походы ходят только персонажи навсегда. */
export const readyToGo = (state) => foreverTeam(state).filter((id) => !isAway(state, id));

/** Во сколько раз находки увеличивают доход. */
export const findsMultiplier = (state) => 1 + FIND_INCOME * Object.keys(state.finds).length;

export const isSuited = (tripId, character) => tripById[tripId].suited.includes(character);

/** Сила персонажа в этом походе: зависит от ранга, на родном маршруте вдвое больше. */
export const tripPower = (tripId, character) => (
  TRIP_POWER.ranks[rankOf[character]] * (isSuited(tripId, character) ? TRIP_POWER.suited : 1)
);

export const findsLeft = (state, tripId) => tripById[tripId].finds.filter((f) => !state.finds[f.id]);

/** Что принесёт отряд: { tokens, fragments, chance }. Самая первая находка на маршруте попадается точно. */
export function tripReward(state, tripId, party) {
  const { tokens, fragments, chance: [least, most], finds } = tripById[tripId];
  const share = Math.min(1, party.reduce((sum, id) => sum + tripPower(tripId, id), 0) / TRIP_POWER.full);
  const part = ([low, high]) => Math.round(low + (high - low) * share);
  return {
    tokens: part(tokens),
    fragments: part(fragments),
    chance: findsLeft(state, tripId).length === finds.length ? 1 : least + (most - least) * share,
  };
}

/** 'idle' — отряда нет, 'going' — в пути, 'done' — ждёт с добычей. */
export function tripStatus(state, tripId, now = Date.now()) {
  const trip = state.trips[tripId];
  if (!trip) return 'idle';
  return trip.endsAt <= now ? 'done' : 'going';
}

export const secondsLeft = (state, tripId, now = Date.now()) => Math.max(0, (state.trips[tripId].endsAt - now) / 1000);

/** Можно ли отправить отряд. Кто-то один всегда остаётся у монеты. */
export function canStart(state, tripId, party) {
  const ready = readyToGo(state);
  return !state.trips[tripId] && party.length > 0 && party.length <= PARTY_SIZE && new Set(party).size === party.length
    && party.every((id) => ready.includes(id)) && activeTeam(state).length > party.length;
}

export function startTrip(state, tripId, party, now = Date.now()) {
  if (!canStart(state, tripId, party)) return false;
  state.trips[tripId] = { party: [...party], endsAt: now + tripById[tripId].hours * 3600e3, home: false };
  return true;
}

/** Возвращает к монете тех, чей поход закончился: за добычей можно зайти позже. true — кто-то вернулся. */
export function arrive(state, now = Date.now()) {
  let changed = false;
  for (const [id, trip] of Object.entries(state.trips)) {
    // Если часы перевели назад, ждать дольше самого похода не придётся.
    trip.endsAt = Math.min(trip.endsAt, now + tripById[id].hours * 3600e3);
    if (trip.home || trip.endsAt > now) continue;
    trip.home = true;
    changed = true;
  }
  return changed;
}

/** Забирает добычу. Возвращает { tokens, fragments, find, extra, party } или null. extra — жетоны, когда находить уже нечего. */
export function claimTrip(state, tripId, rng = Math.random, now = Date.now()) {
  if (tripStatus(state, tripId, now) !== 'done') return null;
  const { party } = state.trips[tripId];
  const { tokens, fragments, chance } = tripReward(state, tripId, party);
  const left = findsLeft(state, tripId);
  const lucky = rng() < chance;
  const find = lucky && left.length ? left[Math.floor(rng() * left.length)] : null;
  const extra = lucky && !find ? tripById[tripId].extra : 0;
  if (find) state.finds[find.id] = true;
  state.tokens += tokens + extra;
  state.fragments += fragments;
  state.stats.trips += 1;
  delete state.trips[tripId];
  return { tokens, fragments, find, extra, party };
}

/** Возвращает отряд раньше срока, без добычи. */
export function recallTrip(state, tripId, now = Date.now()) {
  if (tripStatus(state, tripId, now) !== 'going') return false;
  delete state.trips[tripId];
  return true;
}

export const readyTrips = (state, now = Date.now()) => TRIPS.filter((t) => tripStatus(state, t.id, now) === 'done').length;

/** Читает походы и находки из сохранения, битое пропускает. */
export function restoreTrips(state, raw) {
  for (const { id } of TRIPS) {
    const trip = raw.trips?.[id];
    const party = Array.isArray(trip?.party) ? [...new Set(trip.party)].filter((c) => rankOf[c]).slice(0, PARTY_SIZE) : [];
    if (party.length && Number.isFinite(trip.endsAt)) state.trips[id] = { party, endsAt: trip.endsAt, home: trip.home === true };
  }
  for (const { id } of FINDS) if (raw.finds?.[id] === true) state.finds[id] = true;
}
