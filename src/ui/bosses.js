// Активности на вкладке «Команда»: боевой отряд, боссы и походы.
import { BOSSES, SQUAD } from '../config.js';
import {
  attackMs, bossReady, bossRest, bossWins, characterDamage, cooldownSeconds, fightSeconds, sigilReward,
  squadDamage, squadMembers, squadReady,
} from '../bosses.js';
import { formatClock, formatDuration, formatNumber, plural } from '../format.js';
import { characterById } from '../game.js';
import { skillLevel } from '../forever.js';
import { wornLook } from '../looks.js';
import { $, pinUrl, setText } from './dom.js';

const restText = (seconds) => (seconds < 60 ? formatClock(seconds) : formatDuration(seconds));
const tokenWord = (n) => `${n} ${plural(n, 'жетон', 'жетона', 'жетонов')}`;

/** «Боевой отряд»: игрок сам выбирает до пяти персонажей из своей команды. */
export function createBosses({ onToggle, onAuto, onFight, onPick }) {
  const list = $('#bosses');
  const squadList = $('#squad-list');
  const squadFaces = $('#squad-faces');
  const cardText = $('#squad-card-text');
  const hint = $('#squad-sum');

  list.innerHTML = BOSSES.map((boss) => `
    <li class="boss-card" data-boss="${boss.id}" data-ready="false">
      <img class="boss-art" src="assets/bosses/${boss.id}.webp" alt="" loading="lazy">
      <div class="boss-info">
        <p class="boss-diff" data-diff></p>
        <h3>${boss.name}</h3>
        <p class="boss-note">${boss.note}</p>
        <p class="boss-stats" data-stats></p>
        <p class="boss-loot"><img src="assets/sigil.webp" alt="Печати:"><span data-loot></span></p>
        <p class="boss-rest" data-rest role="status"></p>
      </div>
      <button type="button" class="main-button boss-go" data-go="${boss.id}"></button>
    </li>`).join('');

  const rowsById = Object.fromEntries(BOSSES.map((boss) => {
    const el = $(`[data-boss=${boss.id}]`, list);
    return [boss.id, {
      boss,
      el,
      diff: $('[data-diff]', el),
      stats: $('[data-stats]', el),
      loot: $('[data-loot]', el),
      rest: $('[data-rest]', el),
      button: $('[data-go]', el),
    }];
  }));
  for (const row of Object.values(rowsById)) {
    row.button.addEventListener('click', () => onFight(row.boss.id));
  }

  $('#act-squad').addEventListener('click', (e) => {
    const card = e.target.closest('#squad-list button[data-id]');
    if (card) onToggle(card.dataset.id);
    else if (e.target.closest('#squad-auto')) onAuto();
  });

  let drawnSquad = '';

  function renderSquad(state) {
    const members = squadMembers(state);
    const key = JSON.stringify([members, state.team, state.skills, state.worn, state.sigilUpgrades]);
    if (key === drawnSquad) return;
    drawnSquad = key;
    const owned = Object.keys(state.team).filter((id) => characterById[id]);
    const dmg = squadDamage(state);
    hint.innerHTML = members.length
      ? `Урон отряда <b>${formatNumber(dmg)}</b> за удар, сам он бьёт раз в <b>${(attackMs(state) / 1000).toFixed(1).replace('.', ',')} с</b>.`
      : `Отряд не собран: нужно ${SQUAD.size} ${plural(SQUAD.size, 'персонаж', 'персонажа', 'персонажей')}, чтобы начать бой.`;
    squadList.innerHTML = owned
      .sort((a, b) => characterDamage(state, b) - characterDamage(state, a))
      .map((id) => {
        const c = characterById[id];
        const picked = members.includes(id);
        const skill = skillLevel(state, id);
        return `<li><button type="button" class="card" data-rank="${c.rank}" data-id="${id}" aria-pressed="${picked}">
          <span class="card-rank">${c.rank}</span><img src="${pinUrl(id, wornLook(state, id))}" alt="" loading="lazy">
          <strong>${c.name}</strong>
          <span>Урон ${formatNumber(characterDamage(state, id))}${skill ? ` · способность ${skill}` : ''}</span>
          <em>${picked ? 'В отряде' : 'Позвать'}</em></button></li>`;
      }).join('');
  }

  function renderBossCard(state, row) {
    const { boss } = row;
    const rest = bossRest(state, boss.id);
    const ready = bossReady(state, boss.id);
    const readySquad = squadReady(state);
    row.el.dataset.ready = String(ready);
    setText(row.diff, `${boss.title} · побед: ${bossWins(state, boss.id)}`);
    setText(row.stats, `${formatNumber(boss.hp)} здоровья · ${fightSeconds(state, boss)} с на бой · отдых ${formatDuration(cooldownSeconds(state, boss))}`);
    setText(row.loot, `${sigilReward(state, boss)} · ${tokenWord(boss.tokens)} · ${boss.fragments} ${plural(boss.fragments, 'фрагмент', 'фрагмента', 'фрагментов')}`);
    const text = !readySquad ? 'Нужен отряд' : ready ? 'В бой' : `Через ${restText(rest)}`;
    setText(row.button, text);
    row.button.disabled = !readySquad || !ready;
    row.button.setAttribute('aria-label', ready && readySquad ? `Начать бой: ${boss.name}` : `${boss.name}: ${text}`);
    setText(row.rest, ready ? '' : `${boss.name} отдыхает после боя.`);
  }

  function renderBosses(state) {
    for (const row of Object.values(rowsById)) renderBossCard(state, row);
    const members = squadMembers(state);
    const key = `${members.join(',')}|${squadDamage(state)}`;
    if (key !== cardText.dataset.key) {
      cardText.dataset.key = key;
      cardText.textContent = members.length
        ? `${members.length} из ${SQUAD.size} · урон ${formatNumber(squadDamage(state))}`
        : 'Никого не выбрано';
      squadFaces.innerHTML = members.map((id) => (
        `<li><button type="button" class="pin-mini" data-id="${id}" aria-label="${characterById[id].name}">
          <img src="${pinUrl(id, wornLook(state, id))}" alt=""></button></li>`
      )).join('');
    }
  }

  squadFaces.addEventListener('click', (e) => {
    const pin = e.target.closest('button[data-id]');
    if (pin) onPick(pin.dataset.id);
  });

  return {
    render(state) {
      if ($('#view-team').hidden || $('#team-acts').hidden) return;
      if (!$('#act-squad').hidden) renderSquad(state);
      if (!$('#act-bosses').hidden) renderBosses(state);
    },
    /** Сводка для плашек на главном экране активностей. */
    renderHome(state) {
      const members = squadMembers(state);
      const facesKey = members.join(',');
      setText($('#act-squad-status'), members.length
        ? `${members.length} из ${SQUAD.size} · урон ${formatNumber(squadDamage(state))}`
        : 'Не собран');
      const squadFacesList = $('#act-squad-faces');
      if (squadFacesList.dataset.key !== facesKey) {
        squadFacesList.dataset.key = facesKey;
        squadFacesList.innerHTML = members.map((id) => (
          `<li><img src="${pinUrl(id, wornLook(state, id))}" alt=""></li>`
        )).join('');
      }
      const faces = $('#act-bosses-faces');
      const bossesKey = BOSSES.map((b) => (bossReady(state, b.id) ? '1' : '0')).join('');
      if (faces.dataset.key !== bossesKey) {
        faces.dataset.key = bossesKey;
        faces.innerHTML = BOSSES.map((b) => `<img src="assets/bosses/${b.id}.webp" alt="${b.name}"${bossReady(state, b.id) ? '' : ' class="resting"'}>`).join('');
      }
      const ready = BOSSES.filter((b) => bossReady(state, b.id) && squadReady(state)).length;
      setText($('#act-bosses-status'), !squadReady(state) ? 'Нужен боевой отряд'
        : ready ? `Готовы к бою: ${ready} из ${BOSSES.length}` : 'Все отдыхают');
    },
  };
}
