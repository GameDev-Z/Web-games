import { ATTR_DEFS, ATTR_LIST, allAttrsMaxed, getThresholdStatus, getUnlockedAbilityIds } from '../game/upgrades';
import { HERO_ABILITY_MAP } from '../game/heroAbilities';
import { ARTIFACT_LIST, getArtifact } from '../game/artifacts';
import { getEnemyDef } from '../game/enemies';
import { STORY_BOSS_TIME, STORY_WAVE_COUNT, LEVEL_CAP, ENDLESS_BOSS_INTERVAL } from '../game/constants';
import type { Game } from '../game/Game';
import type { AttrId, CooldownIndicator } from '../game/types';
import { drawHeroPortrait } from '../game/render/heroArt';
import { icon, formatScore, formatTime, touchControlsTemplate, type IconName } from './templates';

const COOLDOWN_RADIUS = 18.5;
const COOLDOWN_CIRCUMFERENCE = 2 * Math.PI * COOLDOWN_RADIUS;
const ISKRA_CRIT_RING_CIRCUMFERENCE = 2 * Math.PI * 42;

function hudMarkup(debugEnabled: boolean): string {
  return `
    <div class="hud-top">
      <div class="hud-player panel">
        <div class="hud-portrait">
          <canvas data-hud-portrait width="144" height="144" aria-hidden="true"></canvas>
          <span class="hud-level" data-hud="level">1</span>
        </div>
        <div class="hud-vitals">
          <div class="hud-name-row"><strong data-hud="hero-name">Герой</strong><span data-hud="hero-title"></span></div>
          <div class="bar bar--hp">
            <div class="bar-fill" data-hud="hp-fill"></div>
            <div class="bar-shield bar-shield--light" data-hud="shield-fill"></div>
            <div class="bar-shield bar-shield--deep" data-hud="shield-over"></div>
            <span class="bar-text" data-hud="hp-text">0 / 0</span>
          </div>
          <div class="bar bar--xp">
            <div class="bar-fill" data-hud="xp-fill"></div>
            <span class="bar-text bar-text--xp" data-hud="xp-text">Ур. 1</span>
          </div>
        </div>
        <div class="iskra-crit-counter" data-hud="iskra-crit" hidden title="Бонусный критический урон Искры">
          <svg class="iskra-crit-ring" viewBox="0 0 100 100" aria-hidden="true">
            <circle class="iskra-crit-track" cx="50" cy="50" r="42"></circle>
            <circle class="iskra-crit-progress" cx="50" cy="50" r="42"></circle>
          </svg>
          <div class="iskra-crit-center">
            <span class="iskra-crit-label">КРИТ</span>
            <strong data-hud="iskra-crit-bonus">+0%</strong>
            <small data-hud="iskra-crit-next">0/50</small>
          </div>
        </div>
      </div>

      <div class="hud-center">
        <div class="hud-wave panel">
          <div class="hud-wave-name" data-hud="wave-name">Волна 1</div>
          <div class="hud-timer-row">
            <div class="hud-timer-block"><span class="hud-timer" data-hud="timer">05:00</span><span class="hud-timer-label" data-hud="timer-label">до полуночи</span></div>
            <span class="hud-wave-count" data-hud="wave-count"></span>
          </div>
          <div class="dawn-track"><div class="dawn-fill" data-hud="dawn-fill"></div></div>
        </div>
        <div class="boss-bar" data-hud="boss-wrap" hidden>
          <div class="boss-name-row">
            <span class="boss-name" data-hud="boss-name">Пожиратель Сумрака</span>
            <span class="boss-phase" data-hud="boss-phase">Фаза I</span>
          </div>
          <div class="boss-track">
            <div class="boss-fill" data-hud="boss-fill"></div>
            <i class="boss-half"></i>
          </div>
          <span class="boss-hp-text" data-hud="boss-hp"></span>
        </div>
      </div>

      <div class="hud-right">
        <div class="hud-stats panel">
          <div class="hud-stat"><span class="hud-stat-ic">${icon('skull')}</span><div><strong data-hud="kills">0</strong><small>убито</small></div></div>
          <div class="hud-stat"><span class="hud-stat-ic hud-stat-ic--star">${icon('star')}</span><div><strong data-hud="score">0</strong><small>очки</small></div></div>
        </div>
        <div class="hud-buttons">
          ${debugEnabled ? `<button class="icon-btn icon-btn--hud icon-btn--debug" data-action="debug-toggle" title="Редактор Debug Mode (F2)" aria-label="Редактор Debug Mode">${icon('bug')}</button>` : ''}
          <button class="icon-btn icon-btn--hud" data-action="toggle-music" title="Музыка" aria-label="Музыка"><span data-hud="music-icon">${icon('music')}</span></button>
          <button class="icon-btn icon-btn--hud" data-action="toggle-sound" title="Звуки" aria-label="Звуки"><span data-hud="sound-icon">${icon('sound')}</span></button>
          <button class="icon-btn icon-btn--hud icon-btn--pause" data-action="pause" title="Пауза (Esc)" aria-label="Пауза">${icon('pause')}</button>
        </div>
      </div>
    </div>

    <div class="hud-bottom">
      <div class="hud-attrs panel">
        <div class="hud-attrs-list" data-hud="attrs"></div>
        <div class="hud-abilities" data-hud="abilities"></div>
        <div class="hud-artifacts" data-hud="artifacts"></div>
      </div>
      <div class="hud-center-bottom">
        <div class="hud-cooldowns" data-hud="cooldowns" aria-label="Перезарядка способностей" hidden></div>
        <div class="dash-pill" data-hud="dash-wrap">
          <span class="dash-glyph">»</span>
          <span class="dash-label" data-hud="dash-text">Рывок готов</span>
          <span class="dash-pips" data-hud="dash-pips"></span>
        </div>
      </div>
      <div class="hud-hint panel">
        ${
          debugEnabled
            ? `<span class="hud-hint-group"><kbd>1</kbd>–<kbd>0</kbd> вызов</span>
               <span class="hud-hint-sep">·</span>
               <span class="hud-hint-group"><kbd>Ctrl</kbd>+<kbd>1</kbd>–<kbd>0</kbd> сохранить</span>
               <span class="hud-hint-sep">·</span>
               <span class="hud-hint-group"><kbd>F2</kbd> редактор</span>`
            : `<span class="hud-hint-group"><kbd>WASD</kbd> движение</span>
               <span class="hud-hint-sep">·</span>
               <span class="hud-hint-group"><kbd>Пробел</kbd> рывок</span>
               <span class="hud-hint-sep">·</span>
               <span class="hud-hint-group">атака сама</span>`
        }
      </div>
    </div>

    ${touchControlsTemplate()}
  `;
}

/**
 * Игровой HUD: обновляет показатели героя, таймер, босса, атрибуты и способности.
 * Модальные окна (уровень, пауза) рендерятся App в modalRoot.
 */
export class HudController {
  readonly root: HTMLElement;
  readonly modalRoot: HTMLElement;
  private readonly els: Record<string, HTMLElement> = {};
  private lastAttrSig = '';
  private lastAbilitySig = '';
  private lastArtifactSig = '';
  private lastDashSig = '';
  private lastCooldownSig = '';
  private cooldownEls = new Map<string, HTMLElement>();
  private readonly hpBar: HTMLElement;
  private readonly xpBar: HTMLElement;
  private readonly waveNameEl: HTMLElement;
  private readonly bossWrap: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly bossPhase: HTMLElement;
  private readonly cooldownWrap: HTMLElement;
  private readonly iskraCritRing: SVGCircleElement | null;
  private lastIskraCritSig = '';
  private lastSlow: boolean | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly game: Game,
    private readonly debugEnabled = false,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.dataset.hudRoot = '';
    this.root.innerHTML = `<div class="hud-layer">${hudMarkup(debugEnabled)}</div><div class="modal-root" data-modal-root></div>`;
    host.appendChild(this.root);
    this.modalRoot = this.root.querySelector<HTMLElement>('[data-modal-root]')!;
    this.root.querySelectorAll<HTMLElement>('[data-hud]').forEach((el) => {
      this.els[el.dataset.hud!] = el;
    });
    this.hpBar = this.els['hp-fill'].parentElement!;
    this.xpBar = this.els['xp-fill'].parentElement!;
    this.waveNameEl = this.els['wave-name'];
    this.bossWrap = this.els['boss-wrap'];
    this.bossFill = this.els['boss-fill'];
    this.bossPhase = this.els['boss-phase'];
    this.cooldownWrap = this.els['cooldowns'];
    this.iskraCritRing = this.root.querySelector<SVGCircleElement>('.iskra-crit-progress');
    if (this.iskraCritRing) {
      this.iskraCritRing.style.strokeDasharray = `${ISKRA_CRIT_RING_CIRCUMFERENCE}`;
      this.iskraCritRing.style.strokeDashoffset = `${ISKRA_CRIT_RING_CIRCUMFERENCE}`;
    }

    this.els['hero-name'].textContent = game.hero.name;
    const elemBadge = game.hero.element === 'physical' ? 'Физ.' : game.hero.elementName;
    this.els['hero-title'].innerHTML = `${game.hero.title} <b class="hud-elem" style="--elem-color:${game.hero.elementColor}">${elemBadge}</b>`;

    // Портрет в HUD
    const portrait = this.root.querySelector<HTMLCanvasElement>('[data-hud-portrait]');
    if (portrait) drawHeroPortrait(portrait, game.hero.id, 0.4, false, 2);

    this.bindTouch();
    this.update();
  }

  /** Счётчик бонусного критического урона Искры: круг под панелью здоровья с дугой прогресса. */
  private updateIskraCritCounter(): void {
    const counter = this.els['iskra-crit'];
    if (!counter) return;
    if (this.game.hero.id !== 'iskra') {
      counter.hidden = true;
      return;
    }
    counter.hidden = false;
    const info = this.game.getIskraCritCounter();
    const sig = `${info.bonusPercent}|${info.shotsIntoStep}`;
    if (sig === this.lastIskraCritSig) return;
    this.lastIskraCritSig = sig;
    if (this.iskraCritRing) {
      this.iskraCritRing.style.strokeDashoffset = `${(ISKRA_CRIT_RING_CIRCUMFERENCE * (1 - info.progress)).toFixed(2)}`;
    }
    const bonus = this.els['iskra-crit-bonus'];
    if (bonus) bonus.textContent = `+${info.bonusPercent}%`;
    const next = this.els['iskra-crit-next'];
    if (next) next.textContent = `${info.shotsIntoStep}/${info.shotsPerStep}`;
    const remaining = info.shotsPerStep - info.shotsIntoStep;
    counter.title = `Бонусный критический урон: +${info.bonusPercent}%. До следующего +1%: ${remaining} выстр.`;
    counter.setAttribute('aria-label', counter.title);
  }

  setSoundState(musicEnabled: boolean, soundEnabled: boolean): void {
    this.els['music-icon'].innerHTML = icon(musicEnabled ? 'music' : 'musicOff');
    this.els['sound-icon'].innerHTML = icon(soundEnabled ? 'sound' : 'soundOff');
    const bm = this.root.querySelector<HTMLElement>('[data-action="toggle-music"]');
    const bs = this.root.querySelector<HTMLElement>('[data-action="toggle-sound"]');
    bm?.classList.toggle('is-off', !musicEnabled);
    bs?.classList.toggle('is-off', !soundEnabled);
  }

  update(): void {
    const g = this.game;
    if (!g.player) return;
    const p = g.player;
    const s = g.stats;

    // HP, щит и XP
    const totalShield = Math.max(0, p.barrierHp);
    const hpRatio = Math.max(0, Math.min(1, p.hp / s.maxHp));
    const lightShieldRatio = Math.max(0, Math.min(1, totalShield / s.maxHp));
    const deepShieldRatio = Math.max(0, Math.min(1, (totalShield - s.maxHp) / s.maxHp));
    // Красная заливка — только фактическое здоровье, щит рисуется отдельными слоями
    this.els['hp-fill'].style.width = `${(hpRatio * 100).toFixed(1)}%`;
    this.els['shield-fill'].style.width = `${(lightShieldRatio * 100).toFixed(1)}%`;
    this.els['shield-over'].style.width = `${(deepShieldRatio * 100).toFixed(1)}%`;
    this.hpBar.classList.toggle('has-shield', totalShield > 0.001);
    this.hpBar.classList.toggle('has-shield-over', totalShield > s.maxHp + 0.001);
    this.els['hp-text'].textContent = `${Math.ceil(Math.max(0, p.hp + totalShield))} / ${s.maxHp}`;
    const low = hpRatio < 0.3;
    if (low !== this.lastSlow) {
      this.lastSlow = low;
      this.hpBar.classList.toggle('is-low', low);
      this.root.classList.toggle('is-low-hp', low && p.hp > 0);
    }
    const maxed = p.level >= LEVEL_CAP || allAttrsMaxed(p.attrs);
    const xpRatio = maxed ? 1 : Math.max(0, Math.min(1, p.xp / p.xpToNext));
    this.els['xp-fill'].style.width = `${(xpRatio * 100).toFixed(1)}%`;
    this.els['xp-text'].textContent = maxed ? 'МАКС' : `Ур. ${p.level}`;
    this.els['level'].textContent = String(p.level);
    this.updateIskraCritCounter();

    // Волна, таймер, босс
    const st = g.waveStatus;
    // Защита от «призраков»: мёртвый босс/минибосс не должен показываться в полосе с 0 HP
    const boss = g.boss && g.boss.hp > 0 ? g.boss : null;
    const miniboss = g.miniboss && g.miniboss.hp > 0 ? g.miniboss : null;
    const story = g.mode === 'story';
    if (g.mode === 'debug') {
      this.waveNameEl.textContent = 'DEBUG MODE · ПЕСОЧНИЦА';
      this.els['timer'].textContent = formatTime(g.time);
      this.els['timer-label'].textContent = 'в песочнице';
      this.els['wave-count'].textContent = `Врагов: ${g.aliveEnemies.length}`;
      this.els['dawn-fill'].style.width = '100%';
    } else if (story) {
      const inFinale = !!boss || g.bossSpawned || g.waveIndex >= STORY_WAVE_COUNT;
      this.waveNameEl.textContent = inFinale ? 'Финал · Пожиратель Сумрака' : `Волна ${st.index + 1}/${STORY_WAVE_COUNT} · ${st.name}`;
      if (inFinale) {
        this.els['timer'].textContent = '00:00';
        this.els['timer-label'].textContent = 'полночь!';
        this.els['wave-count'].textContent = 'ФИНАЛЬНАЯ БИТВА';
        this.els['dawn-fill'].style.width = '100%';
      } else {
        const left = g.storyTimeLeft;
        this.els['timer'].textContent = formatTime(left);
        this.els['timer-label'].textContent = 'до полуночи';
        this.els['wave-count'].textContent = `Волна ${st.index + 1} из ${STORY_WAVE_COUNT}`;
        this.els['dawn-fill'].style.width = `${Math.max(0, Math.min(100, (1 - left / STORY_BOSS_TIME) * 100)).toFixed(1)}%`;
      }
    } else {
      this.waveNameEl.textContent = `Волна ${st.index + 1} · ${st.name}`;
      this.els['timer'].textContent = formatTime(g.time);
      this.els['timer-label'].textContent = 'в ночи';
      if (boss) {
        this.els['wave-count'].textContent = 'БОСС НА ПОЛЕ!';
        this.els['dawn-fill'].style.width = '100%';
      } else {
        this.els['wave-count'].textContent = `Босс через ${formatTime(g.nextBossIn)}`;
        this.els['dawn-fill'].style.width = `${Math.max(0, Math.min(100, (1 - g.nextBossIn / ENDLESS_BOSS_INTERVAL) * 100)).toFixed(1)}%`;
      }
    }

    const shownBoss = boss ?? miniboss;
    if (shownBoss) {
      this.bossWrap.hidden = false;
      this.bossWrap.classList.toggle('is-miniboss', !boss);
      if (boss) {
        const loop = boss.boss?.loop ?? 1;
        this.els['boss-name'].textContent = loop > 1 ? `${g.bossName} · круг ${loop}` : g.bossName;
        const phase2 = boss.boss?.phase === 2;
        this.bossPhase.textContent = phase2 ? 'Фаза II · Ярость' : 'Фаза I';
        this.bossPhase.classList.toggle('is-enraged', phase2);
      } else {
        this.els['boss-name'].textContent = getEnemyDef(shownBoss.kind).name;
        this.bossPhase.textContent = 'Минибосс';
        this.bossPhase.classList.remove('is-enraged');
      }
      this.bossFill.style.width = `${Math.max(0, Math.min(100, (shownBoss.hp / shownBoss.maxHp) * 100)).toFixed(1)}%`;
      this.els['boss-hp'].textContent = `${formatScore(shownBoss.hp)} / ${formatScore(shownBoss.maxHp)}`;
    } else {
      this.bossWrap.hidden = true;
      this.bossWrap.classList.remove('is-miniboss');
    }

    // Убийства и счёт
    this.els['kills'].textContent = formatScore(g.kills);
    this.els['score'].textContent = formatScore(g.liveScore);

    // Атрибуты
    const attrSig = `${p.attrs.power}|${p.attrs.agility}|${p.attrs.vitality}|${p.attrs.arcana}|${p.attrs.element}|${p.attrs.resilience}|${p.attrs.luck}`;
    if (attrSig !== this.lastAttrSig) {
      this.lastAttrSig = attrSig;
      this.renderAttrs(p.attrs);
    }
    const abilities = getUnlockedAbilityIds(this.game.hero.id, p.attrs);
    const abilitySig = abilities.join(',');
    if (abilitySig !== this.lastAbilitySig) {
      this.lastAbilitySig = abilitySig;
      this.renderAbilities(abilities);
    }
    const artifactSig = p.artifacts.join(',');
    if (artifactSig !== this.lastArtifactSig) {
      this.lastArtifactSig = artifactSig;
      this.renderArtifacts(p.artifacts);
    }

    // Кружки перезарядки способностей и артефактов
    this.updateCooldowns();

    // Рывок
    const stunnedLeft = p.stunUntil > g.time ? p.stunUntil - g.time : 0;
    const dashSig = `${p.dashCharges}|${p.maxDashCharges}|${p.dashCharges < p.maxDashCharges ? Math.ceil(p.dashRecharge * 10) : 0}|${Math.ceil(stunnedLeft * 10)}`;
    if (dashSig !== this.lastDashSig) {
      this.lastDashSig = dashSig;
      const wrap = this.els['dash-wrap'];
      wrap.classList.toggle('is-stunned', stunnedLeft > 0);
      wrap.classList.toggle('is-empty', p.dashCharges <= 0 && stunnedLeft <= 0);
      this.els['dash-text'].textContent =
        stunnedLeft > 0
          ? `Оцепенение ${stunnedLeft.toFixed(1)} с`
          : p.dashCharges > 0
            ? 'Рывок готов'
            : `Рывок через ${Math.max(0, p.dashRecharge).toFixed(1)} с`;
      this.els['dash-pips'].innerHTML = Array.from({ length: p.maxDashCharges }, (_, i) => `<i class="${i < p.dashCharges ? 'is-on' : ''}"></i>`).join('');
    }
  }

  private updateCooldowns(): void {
    const items = this.game.getCooldownIndicators();
    const sig = items.map((item) => `${item.id}:${item.color}`).join('|');
    if (sig !== this.lastCooldownSig) {
      this.lastCooldownSig = sig;
      this.renderCooldowns(items);
    }
    for (const item of items) {
      const el = this.cooldownEls.get(item.id);
      if (!el) continue;
      const remaining = Math.max(0, Math.min(item.total, item.remaining));
      const fillRatio = item.total > 0 ? remaining / item.total : 0;
      const ring = el.querySelector<SVGCircleElement>('.cooldown-ring-fill');
      if (ring) {
        ring.style.strokeDasharray = `${COOLDOWN_CIRCUMFERENCE}`;
        ring.style.strokeDashoffset = `${COOLDOWN_CIRCUMFERENCE * fillRatio}`;
      }
      el.classList.toggle('is-ready', item.ready);
      el.classList.toggle('is-cooling', !item.ready);
      const text = item.ready ? '' : remaining >= 10 ? String(Math.ceil(remaining)) : remaining.toFixed(1);
      const textEl = el.querySelector<HTMLElement>('.cooldown-text');
      if (textEl && textEl.textContent !== text) textEl.textContent = text;
      const title = item.ready ? `${item.name} — готово` : `${item.name} — перезарядка ${remaining.toFixed(1)} с`;
      if (el.title !== title) el.title = title;
      el.setAttribute('aria-label', title);
      el.dataset.cooldownState = item.ready ? 'ready' : 'cooling';
    }
  }

  private renderCooldowns(items: CooldownIndicator[]): void {
    this.cooldownEls.clear();
    if (items.length === 0) {
      this.cooldownWrap.hidden = true;
      this.cooldownWrap.innerHTML = '';
      return;
    }
    this.cooldownWrap.hidden = false;
    this.cooldownWrap.innerHTML = items
      .map(
        (item) => `
        <div class="cooldown-chip" data-cooldown-id="${item.id}" data-cooldown-kind="${item.kind}" style="--cd-color:${item.color}">
          <svg class="cooldown-ring" viewBox="0 0 44 44" aria-hidden="true">
            <circle class="cooldown-ring-track" cx="22" cy="22" r="${COOLDOWN_RADIUS}"></circle>
            <circle class="cooldown-ring-fill" cx="22" cy="22" r="${COOLDOWN_RADIUS}"></circle>
          </svg>
          <span class="cooldown-disc">${item.icon}</span>
          <span class="cooldown-text" aria-hidden="true"></span>
        </div>`,
      )
      .join('');
    this.cooldownWrap.querySelectorAll<HTMLElement>('.cooldown-chip').forEach((el) => {
      const id = el.dataset.cooldownId;
      if (id) this.cooldownEls.set(id, el);
    });
  }

  private renderAttrs(attrs: Record<AttrId, number>): void {
    const heroId = this.game.hero.id;
    const html = ATTR_LIST.map((attr) => {
      const val = attrs[attr.id];
      const statuses = getThresholdStatus(heroId, attr.id, val);
      const nextIndex = statuses.findIndex((s) => !s.unlocked);
      const title = `Пороги способностей: ${attr.thresholds.join(' / ')} — ${attr.name}`;
      return `
        <div class="hud-attr-row ${val >= 10 ? 'is-max' : ''}" style="--attr-color:${attr.color}">
          <span class="hud-attr-icon">${attr.icon}</span>
          <span class="hud-attr-name">${attr.name}</span>
          <span class="hud-attr-track" title="${title}">
            <i class="hud-attr-fill" style="width:${val * 10}%"></i>
            ${attr.thresholds
              .map((threshold, i) => `<i class="hud-attr-mark ${val >= threshold ? 'is-on' : ''} ${i === nextIndex ? 'is-next' : ''}" style="left:${threshold * 10}%"></i>`)
              .join('')}
          </span>
          <strong class="hud-attr-val">${val}</strong>
        </div>`;
    }).join('');
    this.els['attrs'].innerHTML = html;
  }

  private renderAbilities(ids: string[]): void {
    if (ids.length === 0) {
      this.els['abilities'].innerHTML = `<span class="hud-abilities-empty">Способности героя откроются на 3 · 6 · 10</span>`;
      return;
    }
    this.els['abilities'].innerHTML = ids
      .map((id) => {
        const ability = HERO_ABILITY_MAP[id];
        if (!ability) return '';
        const attr = ATTR_DEFS[ability.attr];
        return `<span class="hud-ability" style="--attr-color:${attr.color}" title="${ability.name}: ${ability.description}"><i>${ability.icon}</i><b>${ability.name}</b></span>`;
      })
      .join('');
  }

  private renderArtifacts(ids: string[]): void {
    if (ids.length === 0) {
      this.els['artifacts'].innerHTML = `<span class="hud-artifacts-empty">Артефакты: на 10 уровне и с минибоссов</span>`;
      return;
    }
    const icons = ids
      .map((id) => {
        const art = getArtifact(id as Parameters<typeof getArtifact>[0]);
        return `<span class="hud-artifact" style="--art-color:${art.color}" title="${art.name}: ${art.description}"><i>${art.icon}</i></span>`;
      })
      .join('');
    this.els['artifacts'].innerHTML = `<span class="hud-artifacts-label">Артефакты ${ids.length}/${ARTIFACT_LIST.length}</span><span class="hud-artifacts-list">${icons}</span>`;
  }

  // ── Сенсорное управление ───────────────────────────────────────────────────

  private bindTouch(): void {
    const stick = this.root.querySelector<HTMLElement>('[data-touch-stick]');
    const knob = this.root.querySelector<HTMLElement>('[data-touch-knob]');
    const dashBtn = this.root.querySelector<HTMLElement>('[data-touch-dash]');
    const input = this.game.input;
    if (stick && knob) {
      let activeId: number | null = null;
      let cx = 0;
      let cy = 0;
      const radius = 46;
      const updateStick = (e: PointerEvent): void => {
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const len = Math.hypot(dx, dy);
        const k = len > radius ? radius / len : 1;
        const kx = dx * k;
        const ky = dy * k;
        knob.style.transform = `translate(${kx}px, ${ky}px)`;
        input.setVirtualAxis(kx / radius, ky / radius);
      };
      const resetStick = (e: PointerEvent): void => {
        if (activeId !== e.pointerId) return;
        activeId = null;
        knob.style.transform = 'translate(0px, 0px)';
        input.setVirtualAxis(0, 0);
      };
      stick.addEventListener('pointerdown', (e) => {
        if (activeId !== null) return;
        activeId = e.pointerId;
        try {
          stick.setPointerCapture(e.pointerId);
        } catch {
          /* noop */
        }
        const rect = stick.getBoundingClientRect();
        cx = rect.left + rect.width / 2;
        cy = rect.top + rect.height / 2;
        updateStick(e);
        e.preventDefault();
      });
      stick.addEventListener('pointermove', (e) => {
        if (activeId !== e.pointerId) return;
        updateStick(e);
      });
      stick.addEventListener('pointerup', resetStick);
      stick.addEventListener('pointercancel', resetStick);
      stick.addEventListener('lostpointercapture', resetStick);
    }
    if (dashBtn) {
      const down = (e: PointerEvent): void => {
        e.preventDefault();
        input.setVirtualDash(true);
        dashBtn.classList.add('is-pressed');
      };
      const up = (): void => {
        input.setVirtualDash(false);
        dashBtn.classList.remove('is-pressed');
      };
      dashBtn.addEventListener('pointerdown', down);
      dashBtn.addEventListener('pointerup', up);
      dashBtn.addEventListener('pointercancel', up);
      dashBtn.addEventListener('pointerleave', up);
    }
  }
}
