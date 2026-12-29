import { HERO_LIST, HEROES } from '../game/heroes';
import { ATTR_DEFS, ATTR_LIST, describeNextThreshold, getAttrPerPoint } from '../game/upgrades';
import { HERO_ABILITY_MAP, getHeroAbilities } from '../game/heroAbilities';
import { ARTIFACT_LIST, ARTIFACT_RARITY_LABEL, getArtifact } from '../game/artifacts';
import { ALL_ENEMY_DEFS, BOSS_DEF, ENEMY_DEF_LIST, MINIBOSS_LIST } from '../game/enemies';
import { ATTR_MAX, ATTR_MIN, ELEMENTS, ELEMENT_IDS, STORY_WAVE_COUNT } from '../game/constants';
import type {
  AbilityId,
  AnyEnemyKind,
  ArtifactChoicePayload,
  ArtifactDef,
  ArtifactId,
  AttrId,
  EnemyDef,
  HeroDef,
  HeroId,
  InfusionChoicePayload,
  ModeId,
  RunStats,
} from '../game/types';
import {
  DEBUG_GROUP_TOTAL_LIMIT,
  debugCountTotal,
  debugMaxCountForKind,
  debugSlotKeyLabel,
  type DebugEnemyCounts,
  type DebugSlots,
} from '../game/debug';

// ─────────────────────────────────────────────────────────────────────────────
//  Иконки (inline SVG, наследуют цвет текста)
// ─────────────────────────────────────────────────────────────────────────────

export type IconName =
  | 'play'
  | 'pause'
  | 'book'
  | 'help'
  | 'music'
  | 'musicOff'
  | 'sound'
  | 'soundOff'
  | 'back'
  | 'home'
  | 'refresh'
  | 'sun'
  | 'moon'
  | 'infinity'
  | 'flame'
  | 'trophy'
  | 'clock'
  | 'skull'
  | 'star'
  | 'heart'
  | 'spark'
  | 'sword'
  | 'check'
  | 'close'
  | 'bug';

const ICONS: Record<IconName, string> = {
  play: '<path d="M8 5.2v13.6L19.5 12z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="5" width="4.2" height="14" rx="1.4" fill="currentColor" stroke="none"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4" fill="currentColor" stroke="none"/>',
  book: '<path d="M4 5.5c2.8-.9 5.6-.8 8 .8 2.4-1.6 5.2-1.7 8-.8v13.2c-2.8-.8-5.6-.7-8 .8-2.4-1.5-5.2-1.6-8-.8z"/><path d="M12 6.3v13.2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 1 1 4 2.4c-.9.5-1.4 1-1.4 2"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
  music: '<path d="M9 18V6.5l10-2.2V16"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="16" r="2.6"/>',
  musicOff: '<path d="M9 18V6.5l10-2.2V16"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="16" r="2.6"/><path d="M3 3l18 18" stroke-width="2.8"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.2 6.4a8 8 0 0 1 0 11.2"/>',
  soundOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5" stroke-width="2.8"/>',
  back: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
  home: '<path d="M4 11.5L12 4l8 7.5"/><path d="M6.2 10v9.5h11.6V10"/><path d="M10 19.5v-5h4v5"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9"/><path d="M4 4.5V9h4.5"/><path d="M4 13a8 8 0 0 0 14.5 3.5L20 15"/><path d="M20 19.5V15h-4.5"/>',
  sun: '<circle cx="12" cy="12" r="4.4" fill="currentColor" stroke="none"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  infinity: '<path d="M7.2 8.2c-2.3 0-4.2 1.7-4.2 3.8s1.9 3.8 4.2 3.8c3.2 0 6.4-7.6 9.6-7.6 2.3 0 4.2 1.7 4.2 3.8s-1.9 3.8-4.2 3.8c-3.2 0-6.4-7.6-9.6-7.6z"/>',
  flame: '<path d="M12 3c1 3.2 4.8 5 4.8 9.2A4.8 4.8 0 0 1 12 17a4.8 4.8 0 0 1-4.8-4.8c0-1.6.7-2.7 1.5-3.8.3 1.3 1 2 1.9 2.4C10.4 8 11 5.4 12 3z"/><path d="M10 21h4"/>',
  trophy: '<path d="M7 4h10v4.5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5A3.5 3.5 0 0 1 16.5 11"/><path d="M12 13.5V18M8.5 21h7M9.5 18h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.3l3.4 2"/>',
  skull: '<path d="M12 3.5c-4.4 0-7.5 3-7.5 7.2 0 2.4 1.1 4.2 3 5.4V19h9v-2.9c1.9-1.2 3-3 3-5.4 0-4.2-3.1-7.2-7.5-7.2z"/><circle cx="9" cy="11" r="1.6" fill="currentColor" stroke="none"/><circle cx="15" cy="11" r="1.6" fill="currentColor" stroke="none"/><path d="M10.5 19v2M13.5 19v2"/>',
  star: '<path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.6l6.1-.9z" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20s-7.5-4.4-7.5-9.6A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 3C19.5 15.6 12 20 12 20z" fill="currentColor" stroke="none"/>',
  spark: '<path d="M12 2.8l2 6.6 6.8 2.1-6.8 2.1-2 6.6-2-6.6-6.8-2.1 6.8-2.1z" fill="currentColor" stroke="none"/>',
  sword: '<path d="M19.5 4.5l-9 9M14 4.5h5.5V10M7 12l5 5M4.5 14.5l5 5M11.2 12.8l-5.4 5.4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 6.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  bug: '<rect x="8" y="8" width="8" height="10" rx="4"/><path d="M9.5 8V5.5M14.5 8V5.5M4 11.5l4 .5M20 11.5l-4 .5M4 16.5l4-1M20 16.5l-4-1M9 19l-2.5 2M15 19l2.5 2"/>',
};

export function icon(name: IconName, cls = ''): string {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

export function formatScore(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('ru-RU');
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function modeLabel(mode: ModeId): string {
  if (mode === 'story') return 'Сюжетный режим';
  if (mode === 'endless') return 'Бесконечный режим';
  return 'Debug Mode';
}

function difficultyLabel(d: number): string {
  return d <= 1 ? 'Легко' : d === 2 ? 'Средне' : 'Сложно';
}

function threatLabel(t: number): string {
  return ['Безобидный', 'Кусачий', 'Опасный', 'Свирепый', 'Кошмарный'][Math.max(1, Math.min(5, t)) - 1];
}

export function soundButtons(musicEnabled: boolean, soundEnabled: boolean): string {
  return `
    <button class="icon-btn ${musicEnabled ? 'is-on' : 'is-off'}" data-action="toggle-music" aria-label="Музыка" aria-pressed="${musicEnabled}" title="${musicEnabled ? 'Выключить музыку' : 'Включить музыку'}">${icon(musicEnabled ? 'music' : 'musicOff')}</button>
    <button class="icon-btn ${soundEnabled ? 'is-on' : 'is-off'}" data-action="toggle-sound" aria-label="Звуки" aria-pressed="${soundEnabled}" title="${soundEnabled ? 'Выключить звуки' : 'Включить звуки'}">${icon(soundEnabled ? 'sound' : 'soundOff')}</button>
  `;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Главное меню
// ─────────────────────────────────────────────────────────────────────────────

export interface MenuParams {
  storyBest: number;
  endlessBest: number;
  musicEnabled: boolean;
  soundEnabled: boolean;
  debugModeAvailable?: boolean;
}

export function menuTemplate(p: MenuParams): string {
  const showcaseOrder: HeroId[] = ['vyuga', 'bum', 'klyk', 'iskra', 'molfar'];
  return `
  <section class="screen screen--menu" data-screen="menu">
    <div class="menu-decor" aria-hidden="true">
      <span class="decor-star ds-1">✦</span>
      <span class="decor-star ds-2">✦</span>
      <span class="decor-star ds-3">✧</span>
      <span class="decor-star ds-4">✦</span>
      <span class="decor-spark ds-5"></span>
      <span class="decor-spark ds-6"></span>
      <span class="decor-leaf dl-1"></span>
      <span class="decor-leaf dl-2"></span>
    </div>
    <div class="menu-shell">
      <div class="menu-left">
        <div class="eyebrow"><span class="eyebrow-dot"></span> Мультяшный рогалик-выживание</div>
        <h1 class="game-logo" aria-label="Сумрак"><span class="logo-sun"></span><span class="logo-line">СУМ</span><span class="logo-line logo-line--accent">РАК</span></h1>
        <p class="game-tagline">Рассвет не наступит сам.</p>
        <p class="menu-desc">Пять отважных героев, пятнадцать тварей из ночного леса и один очень голодный Пожиратель Сумрака. Семь атрибутов, четыре стихии, ${ARTIFACT_LIST.length} артефактов и уникальные способности каждого героя — держись до рассвета!</p>
        <div class="menu-actions">
          <button class="btn btn--primary btn--mode" data-action="select-mode" data-mode="story">
            <span class="btn-ic btn-ic--round">${icon('play')}</span>
            <span class="btn-body"><strong>Сюжетный режим</strong><small>5 минут до полуночи · финальный босс</small></span>
            <span class="btn-arrow">›</span>
          </button>
          <button class="btn btn--endless btn--mode" data-action="select-mode" data-mode="endless">
            <span class="btn-ic btn-ic--round">${icon('infinity')}</span>
            <span class="btn-body"><strong>Бесконечный режим</strong><small>Волны без конца · босс каждые 5 волн</small></span>
            <span class="btn-arrow">›</span>
          </button>
          ${
            p.debugModeAvailable
              ? `<button class="btn btn--debug btn--mode" data-action="select-mode" data-mode="debug">
            <span class="btn-ic btn-ic--round">${icon('bug')}</span>
            <span class="btn-body"><strong>Debug Mode</strong><small>Песочница · группы врагов 1–0 · редактор · только dev</small></span>
            <span class="btn-arrow">›</span>
          </button>`
              : ''
          }
          <div class="menu-secondary">
            <button class="btn btn--ghost" data-action="open-bestiary">${icon('book')} <span>Бестиарий</span> <span class="pill">15 + 1</span></button>
            <button class="btn btn--ghost" data-action="open-howto">${icon('help')} <span>Как играть</span></button>
          </div>
        </div>
        <div class="menu-records">
          <div class="record-chip"><span class="record-ic">${icon('trophy')}</span><div><span class="record-label">Лучший счёт · Сюжет</span><strong>${formatScore(p.storyBest)}</strong></div></div>
          <div class="record-chip"><span class="record-ic record-ic--endless">${icon('flame')}</span><div><span class="record-label">Лучший счёт · Бесконечный</span><strong>${formatScore(p.endlessBest)}</strong></div></div>
        </div>
      </div>
      <div class="menu-showcase" aria-hidden="true">
        <div class="showcase-moon"></div>
        <div class="showcase-glow"></div>
        <div class="showcase-dais"></div>
        <div class="showcase-heroes">
          ${showcaseOrder
            .map((id, i) => {
              const h = HEROES[id];
              return `<div class="showcase-hero showcase-hero--${i + 1}" style="--hc:${h.colors.ui}">
                <div class="showcase-halo"></div>
                <canvas data-hero-portrait="${id}" aria-hidden="true"></canvas>
              </div>`;
            })
            .join('')}
        </div>
        <div class="showcase-facts">
          <div class="fact fact--1"><strong>5</strong><span>героев</span></div>
          <div class="fact fact--2"><strong>15</strong><span>монстров</span></div>
          <div class="fact fact--3"><strong>105</strong><span>способностей</span></div>
        </div>
        <div class="showcase-caption"><span class="showcase-caption-line"></span> Ночь близко. Герои уже в сборе.</div>
      </div>
    </div>
    <div class="menu-footer">
      <span class="menu-version">СУМРАК · v1.0.3 · сделано с любовью к ночным забегам</span>
      <div class="sound-toggles">${soundButtons(p.musicEnabled, p.soundEnabled)}</div>
    </div>
  </section>`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Выбор героя
// ─────────────────────────────────────────────────────────────────────────────

export interface HeroSelectParams {
  mode: ModeId;
  selectedHero: HeroId;
  musicEnabled: boolean;
  soundEnabled: boolean;
}

export function heroSelectTemplate(p: HeroSelectParams): string {
  return `
  <section class="screen screen--select" data-screen="hero-select">
    <div class="select-topbar">
      <button class="btn btn--ghost btn--icon-text" data-action="back-menu">${icon('back')} <span>В меню</span></button>
      <div class="select-mode-chip select-mode-chip--${p.mode}">
        ${icon(p.mode === 'story' ? 'flame' : p.mode === 'endless' ? 'infinity' : 'bug')} <span>${modeLabel(p.mode)}</span>
      </div>
      <div class="sound-toggles">${soundButtons(p.musicEnabled, p.soundEnabled)}</div>
    </div>
    <div class="select-inner">
      <header class="select-header">
        <div>
          <p class="eyebrow">${modeLabel(p.mode)}</p>
          <h2>Выбери героя</h2>
        </div>
        <p class="select-lead">${
          p.mode === 'story'
            ? 'Продержись 5 минут, победи Пожирателя Сумрака и верни рассвет. Ошибки прощаются — до первого рассвета.'
            : p.mode === 'endless'
              ? 'Никакого финиша: каждая волна сильнее, а босс возвращается каждые 5 волн. Сколько ты протянешь?'
              : 'Песочница: враги не появляются сами — собирай группы в редакторе, вызывай их клавишами 1–0 и свободно меняй атрибуты и артефакты.'
        }</p>
      </header>
      <div class="hero-cards" role="listbox" aria-label="Выбор героя">
        ${HERO_LIST.map((hero) => heroCardTemplate(hero, hero.id === p.selectedHero)).join('')}
      </div>
      <div class="hero-detail" data-hero-detail>${heroDetailHtml(p.selectedHero, p.mode)}</div>
    </div>
  </section>`;
}

function heroCardTemplate(hero: HeroDef, selected: boolean): string {
  return `
    <button class="hero-card ${selected ? 'is-selected' : ''}" style="--hero-color:${hero.colors.ui};--hero-secondary:${hero.colors.secondary}" data-action="pick-hero" data-hero="${hero.id}" role="option" aria-selected="${selected}">
      <span class="hero-card-check">${icon('star')}</span>
      <div class="hero-card-art"><canvas data-hero-portrait="${hero.id}" aria-hidden="true"></canvas></div>
      <div class="hero-card-info">
        <strong class="hero-card-name">${hero.name}</strong>
        <span class="hero-card-role">${hero.role}</span>
      </div>
      <div class="hero-card-meta">
        <span class="hero-diff" title="Сложность: ${difficultyLabel(hero.difficulty)}">${'<i class="on"></i>'.repeat(hero.difficulty)}${'<i></i>'.repeat(3 - hero.difficulty)}</span>
        <span class="hero-card-tag">${hero.tags[0]}</span>
      </div>
    </button>`;
}

export function heroDetailHtml(heroId: HeroId, mode: ModeId): string {
  const hero = HEROES[heroId];
  return `
    <div class="hero-detail-grid">
      <div class="detail-card detail-card--weapon" style="--hero-color:${hero.colors.ui}">
        <span class="detail-kicker">${icon('sword')} Оружие и стихия</span>
        <h3>${hero.weaponName}</h3>
        <p>${hero.weaponDesc}</p>
        <div class="detail-tags">
          <span class="detail-elem" style="--elem-color:${hero.elementColor}">${
            hero.element === 'physical'
              ? `${ELEMENTS.physical.icon} Физическое оружие: стихии открываются через «Стихию»`
              : `${ELEMENTS[hero.element].icon} ${hero.elementName}: +15% урона и эффекты`
          }</span>
          ${hero.tags.map((t) => `<span>${t}</span>`).join('')}
        </div>
      </div>
      <div class="detail-card detail-card--passive" style="--hero-color:${hero.colors.ui}">
        <span class="detail-kicker">${icon('spark')} Личная особенность</span>
        <h3>${hero.passiveName}</h3>
        <p>${hero.passiveDesc}</p>
        <div class="detail-diff">Сложность: <strong>${difficultyLabel(hero.difficulty)}</strong></div>
      </div>
      <div class="detail-card detail-card--attrs" style="--hero-color:${hero.colors.ui}">
        <span class="detail-kicker">Стартовые атрибуты</span>
        <div class="start-attrs">
          ${ATTR_LIST.map((attr) => {
            const val = hero.startAttrs[attr.id];
            return `<div class="start-attr" style="--attr-color:${attr.color}">
              <span class="start-attr-name"><i>${attr.icon}</i>${attr.name}</span>
              <span class="pip-row">${Array.from({ length: 10 }, (_, i) => `<i class="pip ${i < val ? 'is-on' : ''} ${attr.thresholds.includes(i + 1) ? 'is-th' : ''}"></i>`).join('')}</span>
              <strong class="start-attr-val">${val}</strong>
            </div>`;
          }).join('')}
        </div>
        <p class="detail-note">Все семь атрибутов открывают уникальные способности героя на 3, 6 и 10 — всего 21 способность. У немагов оружие физическое, а стихии подключаются способностями атрибута «Стихия».</p>
      </div>
    </div>
    <div class="select-footer">
      <div class="select-hint">
        <span class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span> движение
        <span class="dot">·</span> <kbd>Пробел</kbd> рывок
        <span class="dot">·</span> атака автоматическая
      </div>
      <button class="btn btn--primary btn--start" data-action="start-run">
        <span class="btn-ic btn-ic--round">${icon('play')}</span>
        <span class="btn-body"><strong>${mode === 'debug' ? 'В песочницу!' : 'В бой!'}</strong><small>${hero.name} · ${mode === 'story' ? 'Сюжетный режим' : mode === 'endless' ? 'Бесконечный режим' : 'Debug Mode'}</small></span>
        <span class="btn-arrow">›</span>
      </button>
    </div>`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Бестиарий
// ─────────────────────────────────────────────────────────────────────────────

export function bestiaryTemplate(musicEnabled: boolean, soundEnabled: boolean): string {
  return `
  <section class="screen screen--page screen--bestiary" data-screen="bestiary">
    <div class="page-topbar">
      <button class="btn btn--ghost btn--icon-text" data-action="back">${icon('back')} <span>Назад</span></button>
      <div class="sound-toggles">${soundButtons(musicEnabled, soundEnabled)}</div>
    </div>
    <div class="page-inner">
      <header class="page-header">
        <div>
          <p class="eyebrow">Полевой дневник охотника</p>
          <h2>Бестиарий</h2>
        </div>
        <p class="page-lead">15 тварей, три минибосса, которые приходят каждые 4 минуты, и один Пожиратель Сумрака. Изучи их повадки — и ночь не застанет врасплох.</p>
      </header>
      <div class="bestiary-summary">
        <div class="summary-chip"><strong>15</strong><span>тварей</span></div>
        <div class="summary-chip"><strong>3</strong><span>минибосса</span></div>
        <div class="summary-chip"><strong>1</strong><span>босс</span></div>
        <div class="summary-chip"><strong>${STORY_WAVE_COUNT}</strong><span>волн в сюжете</span></div>
        <div class="summary-monsters" aria-hidden="true">${ENEMY_DEF_LIST.map((e) => `<span style="background:${e.color}"></span>`).join('')}</div>
      </div>
      <div class="bestiary-grid">
        ${ENEMY_DEF_LIST.map((def) => enemyCardTemplate(def)).join('')}
      </div>
      <div class="miniboss-section">
        <h3 class="bestiary-section-title">${icon('skull')} Минибоссы <span>каждые 4 минуты · роняют артефакт</span></h3>
        <div class="miniboss-grid">
          ${MINIBOSS_LIST.map((def) => enemyCardTemplate(def, false, true)).join('')}
        </div>
      </div>
      <div class="bestiary-boss-wrap">
        ${enemyCardTemplate(BOSS_DEF, true)}
      </div>
    </div>
  </section>`;
}

function threatPips(threat: number, color: string): string {
  return `<span class="threat-pips" style="--tc:${color}">${Array.from({ length: 5 }, (_, i) => `<i class="${i < threat ? 'is-on' : ''}"></i>`).join('')}</span><span class="threat-text">${threatLabel(threat)}</span>`;
}

function enemyElementsHtml(def: EnemyDef): string {
  const el = def.element;
  const attackChip =
    el === 'physical'
      ? `<span class="elem-chip elem--physical">Физический</span>`
      : `<span class="elem-chip elem--${el}" title="${ELEMENTS[el].effect}">${ELEMENTS[el].icon} ${ELEMENTS[el].name}</span>`;
  const res: string[] = [];
  for (const key of ELEMENT_IDS) {
    const v = def.resist?.[key];
    if (!v) continue;
    const info = ELEMENTS[key];
    const weak = v < 0;
    res.push(`<span class="elem-res ${weak ? 'is-weak' : 'is-resist'}">${weak ? 'слабость' : 'сопротивление'} ${info.name} ${weak ? '−' : '+'}${Math.round(Math.abs(v) * 100)}%</span>`);
  }
  return `<div class="enemy-elements">
    <div class="enemy-elem-row"><span class="enemy-elem-label">Стихия атак:</span>${attackChip}</div>
    ${res.length ? `<div class="enemy-res-row">${res.join('')}</div>` : ''}
  </div>`;
}

function enemyCardTemplate(def: EnemyDef, boss = false, miniboss = false): string {
  if (boss) {
    return `
      <article class="enemy-card enemy-card--boss" style="--enemy-color:${def.color}">
        <div class="boss-card-art">
          <span class="boss-crown">${icon('star')} ФИНАЛЬНЫЙ БОСС</span>
          <canvas data-enemy-portrait="${def.kind}" aria-hidden="true"></canvas>
        </div>
        <div class="boss-card-body">
          <span class="enemy-wave">Сюжет · волна ${def.unlockWave} · бесконечный режим · каждые 5 волн</span>
          <h3>${def.name}</h3>
          <p class="boss-card-sub">${def.title}</p>
          ${enemyElementsHtml(def)}
          <div class="enemy-feature"><span>Особенность</span><p>${def.feature}</p></div>
          <p class="enemy-desc">${def.description}</p>
          <div class="enemy-card-foot">
            <span class="enemy-threat">${threatPips(def.threat, def.color)}</span>
            <span class="enemy-hp">${def.hp} HP</span>
          </div>
        </div>
      </article>`;
  }
  return `
    <article class="enemy-card ${miniboss ? 'enemy-card--miniboss' : ''}" style="--enemy-color:${def.color}">
      <div class="enemy-card-top">
        <div class="enemy-portrait"><canvas data-enemy-portrait="${def.kind}" aria-hidden="true"></canvas></div>
        <div class="enemy-heading">
          <span class="enemy-wave">${miniboss ? 'минибосс · каждые 4 минуты' : `с волны ${def.unlockWave}`}</span>
          <h3>${def.name}</h3>
          <p class="enemy-title">${def.title}</p>
          <div class="enemy-threat">${threatPips(def.threat, def.color)}</div>
        </div>
      </div>
      ${enemyElementsHtml(def)}
      <div class="enemy-feature"><span>Особенность</span><p>${def.feature}</p></div>
      <p class="enemy-desc">${def.description}</p>
      <div class="enemy-card-foot"><span>${icon('skull')} ${def.hp} HP</span><span>${miniboss ? `${icon('trophy')} артефакт` : `${icon('spark')} ${def.xp} опыта`}</span></div>
    </article>`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Как играть
// ─────────────────────────────────────────────────────────────────────────────

export function howToTemplate(musicEnabled: boolean, soundEnabled: boolean): string {
  return `
  <section class="screen screen--page screen--howto" data-screen="howto">
    <div class="page-topbar">
      <button class="btn btn--ghost btn--icon-text" data-action="back">${icon('back')} <span>Назад</span></button>
      <div class="sound-toggles">${soundButtons(musicEnabled, soundEnabled)}</div>
    </div>
    <div class="page-inner howto-inner">
      <header class="page-header">
        <div>
          <p class="eyebrow">Шпаргалка охотника</p>
          <h2>Как играть</h2>
        </div>
        <p class="page-lead">Всё просто: двигайся, уворачивайся, собирай опыт и выбирай, каким героем станешь к рассвету. Атака — автоматическая.</p>
      </header>
      <div class="howto-grid">
        <article class="howto-card howto-card--controls">
          <h3>${icon('sword')} Управление</h3>
          <ul class="key-list">
            <li><span class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span>или <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> — движение</span></li>
            <li><span class="keys"><kbd>Пробел</kbd></span><span>или <kbd>Shift</kbd> — рывок в сторону движения</span></li>
            <li><span class="keys"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd></span><span>— выбор карточки при повышении уровня</span></li>
            <li><span class="keys"><kbd>Esc</kbd></span><span>или <kbd>P</kbd> — пауза</span></li>
          </ul>
          <p class="howto-note">Герой сам целится в ближайшего врага и атакует. Твоя задача — двигаться, уворачиваться от снарядов и вовремя жать рывок: во время него ты неуязвим.</p>
        </article>
        <article class="howto-card howto-card--flow">
          <h3>${icon('spark')} Путь к рассвету</h3>
          <ol class="flow-list">
            <li><strong>Собирай искры опыта</strong> из поверженных врагов — они летят к тебе сами, если подойти ближе.</li>
            <li><strong>Повышай уровень</strong> и выбирай одно из трёх очков среди семи атрибутов: Силы, Ловкости, Живучести, Магии, Стихии, Стойкости или Удачи.</li>
            <li><strong>Открывай способности героя</strong> на 3, 6 и 10 очках любого из семи атрибутов — у каждого героя свои 21 способность. Стихия подключает стихии к оружию и усиливает эффекты, Стойкость даёт щиты и защиту от статусов, Удача — подарки, ускорение и джекпоты.</li>
            <li><strong>Выбирай артефакты:</strong> каждые 10 уровней (10, 20, 30, 40) герой получает выбор одной из трёх величественных карточек артефактов. Каждые 4 минуты приходит минибосс и роняет реликвию — подбери её с земли и тоже выбери дар из трёх.</li>
            <li><strong>Следи за стихиями:</strong> у врагов есть слабости и сопротивления. Огонь поджигает, лёд замедляет, гроза шокирует, яд отравляет.</li>
            <li><strong>Сюжет:</strong> 12 волн за 5 минут, затем бой с Пожирателем Сумрака. Победа завершает забег рассветом.</li>
            <li><strong>Бесконечный режим:</strong> волны растут без предела, а босс возвращается каждые 5 волн и становится сильнее.</li>
          </ol>
        </article>
        <article class="howto-card howto-card--tips">
          <h3>${icon('flame')} Советы бывалого</h3>
          <p><strong>Красные зоны и полосы</strong> — телеграфы атак. У псов и босса это рывок, у голема — град камней, у поганки — взрыв.</p>
          <p><strong>Призрак</strong> неуязвим в тумане, <strong>тыквенный рыцарь</strong> получает лишь 30% урона под щитом, а <strong>слизни</strong> делятся пополам. <strong>Паутина паука</strong> оцепеняет: герой на миг не может двигаться и делать рывок. <strong>Скелеты</strong> после гибели оставляют кучу костей — растопчи её, иначе они соберутся обратно. А <strong>костяной пёс</strong> после рывка замирает и получает +25% урона.</p>
          <p><strong>Способности уникальны:</strong> на Магии 6 и 10 Искра призывает звездопад и сверхновую, Бум — бомбардировку и огненный шторм, Вьюга — комету и ледниковый период, Клык — лунный вой и кровавую луну, а Мольфар — метеор и гнев небес. Ловкость 3 даёт второй рывок, Живучесть 10 — возрождение.</p>
        </article>
      </div>
      <h3 class="howto-subtitle">Семь атрибутов</h3>
      <div class="howto-attrs">
        ${ATTR_LIST.map((attr) => {
          return `<article class="howto-attr is-core" style="--attr-color:${attr.color}">
            <header class="howto-attr-head">
              <span class="howto-attr-ic">${attr.icon}</span>
              <div><h4>${attr.name}</h4><span>Каждый пункт: ${attr.perPoint}</span></div>
              <span class="howto-attr-kind">способности 3 · 6 · 10</span>
            </header>
            <div class="howto-threshold-row">${(attr.thresholds as number[])
              .map((t) => `<span class="howto-threshold-pill">${t}</span>`)
              .join('')}<span>У каждого героя — свои три способности на этих порогах.</span></div>
          </article>`;
        }).join('')}
      </div>
      <h3 class="howto-subtitle">Уникальные способности героев</h3>
      <p class="howto-lead-small">У каждого героя 21 своя способность: по три на каждый из семи атрибутов. Разверни карточку, чтобы изучить набор.</p>
      <div class="hero-abilities-grid">
        ${HERO_LIST.map((hero) => {
          const list = getHeroAbilities(hero.id);
          return `<details class="hero-abilities-card" style="--hc:${hero.colors.ui}">
            <summary>
              <span class="ha-avatar" style="--hc:${hero.colors.ui}">${hero.name.slice(0, 1)}</span>
              <span class="ha-title"><strong>${hero.name}</strong><small>${ELEMENTS[hero.element].icon} ${hero.elementName} · ${hero.role}</small></span>
              <span class="ha-count">${list.length} способностей</span>
            </summary>
            <div class="ha-list">
              ${list
                .map(
                  (a) => `<div class="ha-item">
                    <span class="ha-thr" style="--ac:${ATTR_DEFS[a.attr].color}">${ATTR_DEFS[a.attr].short} ${a.threshold}</span>
                    <div><strong>${a.name}</strong><p>${a.description}</p></div>
                  </div>`,
                )
                .join('')}
            </div>
          </details>`;
        }).join('')}
      </div>
      <h3 class="howto-subtitle">${ARTIFACT_LIST.length} артефактов</h3>
      <p class="howto-lead-small">Каждые 10 уровней и с реликвии минибосса герой выбирает один из трёх артефактов на величественных карточках. Редкие артефакты — базовая подготовка, эпические — заготовки для билда, легендарные — его ядро. Шанс редких выше, но каждое очко Удачи повышает шанс эпических и легендарных. Карточки можно перевыбрать (реролл, клавиша R): в сюжете даётся 3 реролла на забег, в бесконечном — 3 базовых и ещё +1 за каждые 2 минуты. Повторные не выпадают; когда собраны все ${ARTIFACT_LIST.length}, награда превращается в +25 HP и +250 очков. Сила артефактов растёт от Удачи, а «Счастливая монетка» усиливает все остальные.</p>
      <div class="artifact-gallery">
        ${ARTIFACT_LIST.map(
          (a) => `<article class="artifact-card rarity--${a.rarity}" style="--art-color:${a.color}">
            <span class="artifact-ic">${a.icon}</span>
            <div>
              <span class="artifact-card-top"><span class="artifact-choice-rarity">${ARTIFACT_RARITY_LABEL[a.rarity]}</span><span class="artifact-choice-category">${a.category}</span></span>
              <strong>${a.name}</strong><p>${a.description}</p>
            </div>
          </article>`,
        ).join('')}
      </div>
      <div class="howto-footer">
        <div class="howto-footer-tip">${icon('heart')} Не переживай, если не вышло с первого раза: каждый забег делает тебя чуть опытнее.</div>
        <button class="btn btn--primary" data-action="back">${icon('check')} <span>Понятно!</span></button>
      </div>
    </div>
  </section>`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Модалки: повышение уровня, пауза
// ─────────────────────────────────────────────────────────────────────────────

export function levelUpTemplate(level: number, choices: AttrId[], attrs: Record<AttrId, number>, heroId: HeroId): string {
  const hero = HEROES[heroId];
  return `
    <div class="modal-backdrop modal-backdrop--levelup">
      <div class="modal levelup-modal" role="dialog" aria-modal="true" aria-label="Повышение уровня">
        <div class="levelup-head">
          <span class="levelup-badge">${icon('star')} Уровень ${level} · ${hero.name}</span>
          <h2>Выбери, что усилить</h2>
          <p>Одно очко — один из семи атрибутов. На 3, 6 и 10 очках любого атрибута открываются уникальные способности героя.</p>
        </div>
        <div class="levelup-cards levelup-cards--${choices.length}">
          ${choices.map((id, idx) => levelUpCard(heroId, id, idx, attrs[id])).join('')}
        </div>
        <div class="levelup-foot">Нажми <kbd>1</kbd> <kbd>2</kbd> или <kbd>3</kbd> — или кликни по карточке</div>
      </div>
    </div>`;
}

function levelUpCard(heroId: HeroId, id: AttrId, index: number, value: number): string {
  const attr = ATTR_DEFS[id];
  const next = describeNextThreshold(heroId, id, value);
  const willUnlock = next?.reachesNow;
  return `
    <button class="levelup-card ${willUnlock ? 'will-unlock' : ''}" style="--attr-color:${attr.color}" data-action="pick-attr" data-attr="${id}">
      <span class="levelup-key">${index + 1}</span>
      <div class="levelup-card-head">
        <span class="levelup-icon">${attr.icon}</span>
        <div class="levelup-title">
          <span class="levelup-attr">${attr.name}</span>
          <span class="levelup-value">${value} <i>→</i> <strong>${value + 1}</strong></span>
        </div>
      </div>
      <div class="levelup-pips" aria-hidden="true">
        ${Array.from({ length: 10 }, (_, i) => `<i class="${i < value + 1 ? 'is-on' : ''} ${attr.thresholds.includes(i + 1) ? 'is-th' : ''} ${i + 1 === value + 1 ? 'is-new' : ''}"></i>`).join('')}
      </div>
      <p class="levelup-perpoint"><span class="perpoint-label">Пассивные характеристики за очко</span><strong>${getAttrPerPoint(heroId, id)}</strong></p>
      <div class="levelup-next ${willUnlock ? 'is-now' : ''}">
        ${
          next
            ? `<span class="levelup-next-label">${willUnlock ? `${icon('spark')} Откроется сейчас!` : `Способность на ${next.threshold} очках`}</span>
               <div class="levelup-next-ability">
                 <span class="ability-gem">${next.ability.icon}</span>
                 <div><strong>${next.ability.name}</strong><p>${next.ability.description}</p></div>
               </div>`
            : `<span class="levelup-next-label">Ветка освоена</span><p class="levelup-maxed">Все способности этого атрибута уже открыты. Каждое очко продолжает усиливать героя.</p>`
        }
      </div>
    </button>`;
}

export function infusionChoiceTemplate(p: InfusionChoicePayload): string {
  const isIskra = p.ability.hero === 'iskra';
  const cards = p.choices
    .map((element, index) => {
      const el = ELEMENTS[element];
      const currentLevel = isIskra ? (p.infusionLevels?.[element] ?? 0) : 0;
      const nextLevel = Math.min(2, currentLevel + 1);
      let effect = el.effect;
      let aside = '+30% урона стихией';
      if (isIskra) {
        if (element === 'fire') {
          effect = nextLevel >= 2 ? 'Криты усиливают и обновляют горение.' : 'Пули получают +10% огненного урона.';
          aside = nextLevel >= 2 ? 'Улучшение до 2 уровня' : 'Ур. 1 · +10% огня';
        } else if (element === 'storm') {
          effect = nextLevel >= 2 ? 'Бонус шока растёт от бонусного крит. урона Искры.' : 'Пули накладывают шок при попадании.';
          aside = nextLevel >= 2 ? 'Улучшение до 2 уровня' : 'Ур. 1 · шок';
        } else if (element === 'poison') {
          effect = nextLevel >= 2 ? 'Яд может наносить критический урон.' : 'Пули получают +10% урона ядом.';
          aside = nextLevel >= 2 ? 'Улучшение до 2 уровня' : 'Ур. 1 · +10% яда';
        }
      }
      return `<button class="infusion-card" style="--elem-color:${el.color}" data-action="pick-infusion" data-element="${element}" aria-label="${el.name}: ${effect}">
        <span class="infusion-key">${index + 1}</span>
        <span class="infusion-icon">${el.icon}</span>
        <strong>${el.name}</strong>
        <span class="infusion-effect">${effect}</span>
        <small>${aside}</small>
      </button>`;
    })
    .join('');
  return `
    <div class="modal-backdrop modal-backdrop--levelup">
      <div class="modal infusion-modal" role="dialog" aria-modal="true" aria-label="Выбор стихийной части оружия">
        <div class="levelup-badge">${icon('star')} Стихия ${p.threshold} · ${p.ability.name}</div>
        <div class="levelup-head">
          <h2>Выбери стихийную часть оружия</h2>
          <p>${p.ability.description}</p>
        </div>
        <div class="infusion-cards infusion-cards--${p.choices.length}">${cards}</div>
        <div class="levelup-foot">Нажми ${p.choices.map((_, i) => i + 1).join(' / ')} или кликни по карточке. Выбор окончательный.</div>
      </div>
    </div>`;
}

export interface PauseParams {
  hero: HeroDef;
  mode: ModeId;
  time: number;
  kills: number;
  level: number;
  score: number;
  waveLabel: string;
  musicEnabled: boolean;
  soundEnabled: boolean;
  artifacts: ArtifactId[];
  debug?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Выбор артефакта из трёх величественных карточек
// ─────────────────────────────────────────────────────────────────────────────

function artifactChoiceSparks(count = 18): string {
  const sparks: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = (i * 37 + 11) % 100;
    const y = (i * 53 + 7) % 100;
    const size = 2 + ((i * 7) % 4);
    const dur = 4.2 + ((i * 5) % 6) * 0.8;
    const delay = -(((i * 13) % 42) / 10);
    sparks.push(`<i style="--x:${x}%;--y:${y}%;--s:${size}px;--d:${dur.toFixed(1)}s;--dl:${delay.toFixed(1)}s"></i>`);
  }
  return sparks.join('');
}

function artifactChoiceCard(art: ArtifactDef, index: number): string {
  const rarity = ARTIFACT_RARITY_LABEL[art.rarity];
  return `
    <button class="artifact-choice-card rarity--${art.rarity}" style="--art-color:${art.color};--card-index:${index};--card-delay:${index * 110}ms" data-action="pick-artifact" data-artifact="${art.id}" aria-label="${art.name}: ${art.description}">
      <span class="artifact-choice-frame" aria-hidden="true"></span>
      <span class="artifact-choice-key">${index + 1}</span>
      <span class="artifact-choice-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
      <span class="artifact-choice-halo" aria-hidden="true"></span>
      <span class="artifact-choice-topline">
        <span class="artifact-choice-rarity">${rarity}</span>
        <span class="artifact-choice-category">${art.category}</span>
      </span>
      <span class="artifact-choice-medallion" aria-hidden="true">
        <span class="artifact-choice-ring"></span>
        <span class="artifact-choice-orb"><i>${art.icon}</i></span>
      </span>
      <strong class="artifact-choice-name">${art.name}</strong>
      <span class="artifact-choice-divider" aria-hidden="true"><i></i><b>✦</b><i></i></span>
      <span class="artifact-choice-effect"><em>Эффект</em>${art.description}</span>
      <span class="artifact-choice-flavor">${art.flavor}</span>
      <span class="artifact-choice-pick"><i aria-hidden="true">✦</i> Принять дар <i aria-hidden="true">✦</i></span>
    </button>`;
}

export function artifactChoiceTemplate(p: ArtifactChoicePayload): string {
  const cards = p.choices.map((id, index) => artifactChoiceCard(getArtifact(id), index)).join('');
  const sourceKicker = p.source === 'miniboss' ? 'Добыча с минибосса' : 'Награда за уровень';
  const title = p.source === 'miniboss' ? 'Трофей поверженного владыки' : 'Дар за новый уровень';
  const subtitle =
    p.source === 'miniboss'
      ? 'Минибосс пал, и из тьмы поднялась древняя реликвия. Выбери, какой силой она станет.'
      : 'Твоя сила растёт, и Сумрак отвечает древними дарами. Выбери один из трёх артефактов.';
  const keys = p.choices
    .map((_, i) => `<kbd>${i + 1}</kbd>`)
    .join(' ');
  return `
    <div class="modal-backdrop modal-backdrop--artifact" role="presentation">
      <div class="artifact-ambient" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="modal artifact-modal ${p.rerolled ? 'is-rerolled' : ''}" role="dialog" aria-modal="true" aria-label="Выбор артефакта">
        <div class="artifact-rays" aria-hidden="true"></div>
        <div class="artifact-particles" aria-hidden="true">${artifactChoiceSparks()}</div>
        <header class="artifact-head">
          <span class="artifact-badge">${icon('star')} ${sourceKicker} <b>·</b> ${p.count + 1} / ${p.total}</span>
          <h2>${title}</h2>
          <p>${subtitle}</p>
          <div class="artifact-meta">
            <span class="artifact-meta-chip">Сила артефактов ×${p.power.toFixed(2)}</span>
            <span class="artifact-meta-chip">Выбери 1 из ${p.choices.length}</span>
            <span class="artifact-meta-chip artifact-reroll-chip">Рероллы: <b>${p.rerollsLeft}</b></span>
          </div>
        </header>
        <div class="artifact-cards artifact-cards--${p.choices.length}">${cards}</div>
        <div class="artifact-foot">
          <div class="artifact-foot-keys">Нажми ${keys} — или кликни по карточке. Выбор окончательный.</div>
          <div class="artifact-reroll-row">
            <button class="artifact-reroll-btn" data-action="reroll-artifact" ${p.canReroll ? '' : 'disabled'} title="Перевыбрать три карточки (клавиша R)">
              <span class="artifact-reroll-ic" aria-hidden="true">↻</span>
              <span>Реролл карточек</span>
              <b>${p.rerollsLeft}</b>
              <kbd>R</kbd>
            </button>
            <span class="artifact-reroll-hint">${
              p.canReroll
                ? 'Перевыбрать три карточки'
                : p.rerollsLeft <= 0
                  ? 'Рероллы закончились'
                  : 'Других артефактов не осталось'
            }</span>
          </div>
        </div>
      </div>
    </div>`;
}

export function pauseTemplate(p: PauseParams): string {
  return `
    <div class="modal-backdrop modal-backdrop--pause">
      <div class="modal pause-modal" role="dialog" aria-modal="true" aria-label="Пауза">
        <div class="pause-head">
          <span class="eyebrow">Передышка</span>
          <h2>Пауза</h2>
          <p>${p.hero.name} · ${modeLabel(p.mode)} · ${p.waveLabel}</p>
        </div>
        <div class="pause-stats">
          <div><span>Время</span><strong>${formatTime(p.time)}</strong></div>
          <div><span>Убито</span><strong>${p.kills}</strong></div>
          <div><span>Уровень</span><strong>${p.level}</strong></div>
          <div><span>Очки</span><strong>${formatScore(p.score)}</strong></div>
        </div>
        <div class="pause-actions">
          <button class="btn btn--primary" data-action="resume">${icon('play')} <span>Продолжить</span> <kbd>Esc</kbd></button>
          <button class="btn btn--soft pause-artifacts-btn" data-action="pause-artifacts">${icon('book')} <span>Мои артефакты</span> <b class="pause-artifacts-count">${p.artifacts.length}/${ARTIFACT_LIST.length}</b></button>
          ${p.debug ? `<button class="btn btn--soft pause-debug-btn" data-action="debug-toggle">${icon('bug')} <span>Редактор Debug Mode</span> <kbd>F2</kbd></button>` : ''}
          <button class="btn btn--soft" data-action="restart">${icon('refresh')} <span>Начать заново</span></button>
          <button class="btn btn--soft" data-action="change-hero">${icon('star')} <span>Сменить героя</span></button>
          <button class="btn btn--soft" data-action="back-menu">${icon('home')} <span>В меню</span></button>
        </div>
        <div class="pause-sounds">
          <span>Звук</span>
          <div class="sound-toggles">${soundButtons(p.musicEnabled, p.soundEnabled)}</div>
        </div>
      </div>
    </div>`;
}

export function pauseArtifactsTemplate(artifacts: ArtifactId[]): string {
  const cards =
    artifacts.length === 0
      ? `<div class="pause-artifacts-empty">${icon('trophy')} <strong>Артефактов пока нет</strong><span>Первый дар можно выбрать на 10-м уровне или получить с реликвии минибосса.</span></div>`
      : artifacts
          .map((id) => {
            const art = getArtifact(id);
            return `<article class="artifact-card pause-artifact-card rarity--${art.rarity}" style="--art-color:${art.color}">
              <span class="artifact-ic">${art.icon}</span>
              <div>
                <span class="artifact-card-top"><span class="artifact-choice-rarity">${ARTIFACT_RARITY_LABEL[art.rarity]}</span><span class="artifact-choice-category">${art.category}</span></span>
                <strong>${art.name}</strong>
                <p>${art.description}</p>
                <p class="pause-artifact-flavor">${art.flavor}</p>
              </div>
            </article>`;
          })
          .join('');
  return `
    <div class="modal-backdrop modal-backdrop--pause">
      <div class="modal pause-modal pause-modal--artifacts" role="dialog" aria-modal="true" aria-label="Собранные артефакты">
        <div class="pause-head">
          <span class="eyebrow">Коллекция забега</span>
          <h2>Мои артефакты</h2>
          <p>Собрано ${artifacts.length} из ${ARTIFACT_LIST.length}. Каждый артефакт действует до конца забега.</p>
        </div>
        <div class="artifact-gallery pause-artifact-gallery">${cards}</div>
        <div class="pause-artifact-actions">
          <button class="btn btn--primary" data-action="pause-back">${icon('back')} <span>Назад к паузе</span> <kbd>Esc</kbd></button>
        </div>
      </div>
    </div>`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Debug Mode — редактор групп врагов, атрибутов и артефактов
// ─────────────────────────────────────────────────────────────────────────────

export interface DebugEditorParams {
  heroName: string;
  attrs: Record<AttrId, number>;
  artifacts: ArtifactId[];
  slots: DebugSlots;
  draft: DebugEnemyCounts;
  activeSlot: number;
  notice: string;
  livingCount: number;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

function debugSlotTitle(slot: DebugEnemyCounts | null): string {
  if (!slot) return 'Слот пуст';
  const parts = ALL_ENEMY_DEFS.filter((def) => (slot[def.kind] ?? 0) > 0).map((def) => `${def.name} ×${slot[def.kind]}`);
  return parts.length > 0 ? parts.join(', ') : 'Слот пуст';
}

function debugEnemyCard(def: EnemyDef, draft: DebugEnemyCounts, draftTotal: number): string {
  const count = draft[def.kind] ?? 0;
  const max = debugMaxCountForKind(def.kind);
  const atLimit = count >= max || draftTotal >= DEBUG_GROUP_TOTAL_LIMIT;
  return `
    <article class="debug-enemy-card ${count > 0 ? 'is-selected' : ''}" data-debug-enemy="${def.kind}" style="--enemy-color:${def.color}">
      <div class="debug-enemy-portrait"><canvas data-debug-portrait="${def.kind}" width="128" height="128" aria-hidden="true"></canvas></div>
      <div class="debug-enemy-info">
        <strong>${def.name}</strong>
        <span>${def.hp} HP · макс. ${max}</span>
      </div>
      <div class="debug-count-row">
        <button type="button" class="debug-count-btn debug-count-btn--minus" data-action="debug-count" data-kind="${def.kind}" data-delta="-1" ${count <= 0 ? 'disabled' : ''} aria-label="Уменьшить: ${def.name}">−</button>
        <output class="debug-count-value" data-debug-count="${def.kind}">${count}</output>
        <button type="button" class="debug-count-btn debug-count-btn--plus" data-action="debug-count" data-kind="${def.kind}" data-delta="1" ${atLimit ? 'disabled' : ''} aria-label="Увеличить: ${def.name}">+</button>
      </div>
    </article>`;
}

export function debugEditorTemplate(p: DebugEditorParams): string {
  const draftTotal = debugCountTotal(p.draft);
  const slotButtons = p.slots
    .map((slot, index) => {
      const total = slot ? debugCountTotal(slot) : 0;
      const key = debugSlotKeyLabel(index);
      const active = index === p.activeSlot;
      const title = debugSlotTitle(slot);
      return `
        <button type="button" class="debug-slot-btn ${active ? 'is-active' : ''} ${total > 0 ? 'has-group' : ''}" data-action="debug-slot-load" data-slot="${index}" title="Слот ${index + 1} (клавиша ${key}): ${escapeHtml(title)}" aria-label="Загрузить слот ${index + 1}">
          <span class="debug-slot-key">${key}</span>
          <span class="debug-slot-total">${total > 0 ? `${total}` : '—'}</span>
        </button>`;
    })
    .join('');

  const enemyCards = [
    { title: 'Твари', defs: ENEMY_DEF_LIST },
    { title: 'Минибоссы', defs: MINIBOSS_LIST },
    { title: 'Финальный босс', defs: [BOSS_DEF] },
  ]
    .map(
      (group) => `
        <div class="debug-enemy-group">
          <h4>${group.title}</h4>
          <div class="debug-enemy-grid">${group.defs.map((def) => debugEnemyCard(def, p.draft, draftTotal)).join('')}</div>
        </div>`,
    )
    .join('');

  const attrRows = ATTR_LIST.map((attr) => {
    const val = p.attrs[attr.id];
    return `
      <div class="debug-attr-row" style="--attr-color:${attr.color}">
        <span class="debug-attr-ic">${attr.icon}</span>
        <span class="debug-attr-name">${attr.name}</span>
        <button type="button" class="debug-step" data-action="debug-attr" data-attr="${attr.id}" data-delta="-1" ${val <= ATTR_MIN ? 'disabled' : ''} aria-label="Уменьшить ${attr.name}">−</button>
        <output class="debug-attr-value" data-debug-attr-value="${attr.id}">${val}</output>
        <button type="button" class="debug-step" data-action="debug-attr" data-attr="${attr.id}" data-delta="1" ${val >= ATTR_MAX ? 'disabled' : ''} aria-label="Увеличить ${attr.name}">+</button>
      </div>`;
  }).join('');

  const artifactTiles = ARTIFACT_LIST.map((art) => {
    const owned = p.artifacts.includes(art.id);
    return `
      <button type="button" class="debug-artifact-tile rarity--${art.rarity} ${owned ? 'is-owned' : ''}" style="--art-color:${art.color}" data-action="debug-artifact" data-artifact="${art.id}" title="${art.name}: ${art.description}" aria-pressed="${owned}">
        <span class="debug-artifact-ic">${art.icon}</span>
        <span class="debug-artifact-name">${art.name}</span>
      </button>`;
  }).join('');

  const notice = p.notice || 'Собери состав кнопками + и −, сохрани в слот через Ctrl+1…0, затем вызывай группы клавишами 1…0.';
  return `
    <div class="modal-backdrop modal-backdrop--debug">
      <div class="modal debug-editor" role="dialog" aria-modal="true" aria-label="Debug Mode — редактор">
        <header class="debug-editor-head">
          <div class="debug-editor-title">
            <span class="debug-editor-badge">${icon('bug')} DEBUG MODE · ${escapeHtml(p.heroName)}</span>
            <h2>Песочница</h2>
            <p>Враги не появляются сами. Составь группы и вызывай их клавишами <kbd>1</kbd>–<kbd>0</kbd>. Настройки применяются сразу.</p>
          </div>
          <button type="button" class="btn btn--primary debug-editor-close" data-action="debug-close">${icon('play')} <span>В бой</span> <kbd>F2</kbd></button>
        </header>
        <div class="debug-editor-notice" data-debug-notice>${escapeHtml(notice)}</div>
        <div class="debug-editor-scroll">
          <section class="debug-editor-section">
            <div class="debug-editor-section-head">
              <h3>Группы врагов · слоты 1–10</h3>
              <span class="debug-editor-meta">В черновике: ${draftTotal}/${DEBUG_GROUP_TOTAL_LIMIT} · На поле: ${p.livingCount}</span>
            </div>
            <div class="debug-slot-row" role="group" aria-label="Слоты групп">${slotButtons}</div>
            <div class="debug-draft-actions">
              <button type="button" class="debug-btn debug-btn--primary" data-action="debug-save-slot">${icon('check')} Сохранить в слот ${debugSlotKeyLabel(p.activeSlot)}</button>
              <button type="button" class="debug-btn" data-action="debug-clear-draft">Очистить черновик</button>
              <button type="button" class="debug-btn debug-btn--danger" data-action="debug-clear-field">Убрать врагов с поля</button>
              <span class="debug-draft-hint">Слот: <strong>${p.activeSlot + 1}</strong> (клавиша <kbd>${debugSlotKeyLabel(p.activeSlot)}</kbd>) · Ctrl+<kbd>1</kbd>…<kbd>0</kbd> — сохранить в слот · <kbd>1</kbd>…<kbd>0</kbd> — вызвать</span>
            </div>
          </section>

          <section class="debug-editor-section">
            <div class="debug-editor-section-head">
              <h3>Состав группы: все противники</h3>
              <span class="debug-editor-meta">Счётчики — целые неотрицательные числа</span>
            </div>
            ${enemyCards}
          </section>

          <div class="debug-editor-columns">
            <section class="debug-editor-section debug-editor-section--attrs">
              <div class="debug-editor-section-head">
                <h3>Атрибуты</h3>
                <span class="debug-editor-meta">Свободная прокачка 1–10</span>
              </div>
              <div class="debug-attr-list">${attrRows}</div>
            </section>
            <section class="debug-editor-section debug-editor-section--artifacts">
              <div class="debug-editor-section-head">
                <h3>Артефакты</h3>
                <span class="debug-editor-meta">${p.artifacts.length}/${ARTIFACT_LIST.length} · нажми, чтобы добавить или убрать</span>
              </div>
              <div class="debug-artifact-grid">${artifactTiles}</div>
            </section>
          </div>
        </div>
        <footer class="debug-editor-foot">
          <span><kbd>1</kbd>–<kbd>0</kbd> — вызвать группу из слота</span>
          <span><kbd>Ctrl</kbd>+<kbd>1</kbd>–<kbd>0</kbd> — сохранить черновик в слот</span>
          <span><kbd>F2</kbd> — открыть/закрыть редактор</span>
          <span><kbd>Esc</kbd> — закрыть редактор</span>
        </footer>
      </div>
    </div>`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Экраны итогов
// ─────────────────────────────────────────────────────────────────────────────

export interface ResultParams {
  stats: RunStats;
  newRecord: boolean;
  best: number;
  musicEnabled: boolean;
  soundEnabled: boolean;
}

function abilityIcons(ids: AbilityId[]): string {
  if (ids.length === 0) return `<span class="result-no-abilities">Ни одной способности — в следующий раз обязательно!</span>`;
  return ids
    .map((id) => {
      const ability = HERO_ABILITY_MAP[id];
      if (!ability) return '';
      const attr = ATTR_DEFS[ability.attr];
      return `<span class="result-ability" style="--attr-color:${attr.color}" title="${ability.name}: ${ability.description}"><i>${ability.icon}</i><span>${ability.short}</span></span>`;
    })
    .join('');
}

function artifactIcons(ids: ArtifactId[]): string {
  if (ids.length === 0) return `<span class="result-no-abilities">Артефактов пока нет — загляни к минибоссам и качай уровни!</span>`;
  return ids
    .map((id) => {
      const art = getArtifact(id);
      return `<span class="result-artifact" style="--art-color:${art.color}" title="${art.name}: ${art.description}"><i>${art.icon}</i><span>${art.name}</span></span>`;
    })
    .join('');
}

function statCards(stats: RunStats, primaryLabel: string): string {
  const bossCard =
    stats.mode === 'endless'
      ? `<div class="res-stat"><span>Боссов повержено</span><strong>${stats.bossKills}</strong></div>`
      : stats.mode === 'debug'
        ? `<div class="res-stat"><span>Режим</span><strong>Debug</strong></div>`
        : `<div class="res-stat"><span>Волна</span><strong>${stats.wave} / ${STORY_WAVE_COUNT}</strong></div>`;
  return `
    <div class="res-stat res-stat--score"><span>${primaryLabel}</span><strong>${formatScore(stats.score)}</strong></div>
    <div class="res-stat"><span>Время в ночи</span><strong>${formatTime(stats.time)}</strong></div>
    <div class="res-stat"><span>Убито врагов</span><strong>${stats.kills}</strong></div>
    <div class="res-stat"><span>Уровень героя</span><strong>${stats.level}</strong></div>
    ${bossCard}
    <div class="res-stat"><span>Нанесено урона</span><strong>${formatScore(stats.damageDealt)}</strong></div>`;
}

export function resultTemplate(p: ResultParams): string {
  const { stats, newRecord, best } = p;
  const hero = HEROES[stats.heroId];
  const victory = stats.victory;
  if (victory) {
    return `
      <section class="screen screen--result screen--victory" data-screen="result">
        <div class="victory-rays" aria-hidden="true"></div>
        <div class="victory-clouds" aria-hidden="true"></div>
        <div class="result-card result-card--victory">
          <div class="result-emblem result-emblem--sun">${icon('sun')}</div>
          <p class="eyebrow">Сюжетный режим пройден</p>
          <h2 class="result-title">РАССВЕТ!</h2>
          <p class="result-epilogue">Пожиратель Сумрака рассыпался клочьями тьмы, и первые лучи солнца пробились сквозь вековые кроны. Лес просыпается, а ты встречаешь утро живым.</p>
          <div class="result-hero-line"><span style="--hc:${hero.colors.ui}">${hero.name}</span> · ${hero.title}</div>
          ${newRecord ? `<div class="record-badge">${icon('trophy')} Новый рекорд сюжетного режима!</div>` : `<div class="record-plain">Лучший счёт: <strong>${formatScore(best)}</strong></div>`}
          <div class="result-stats">${statCards(stats, 'Итоговый счёт')}</div>
          <div class="result-abilities-wrap">
            <span class="result-sub">Открытые способности</span>
            <div class="result-abilities">${abilityIcons(stats.abilities)}</div>
          </div>
          <div class="result-abilities-wrap">
            <span class="result-sub">Артефакты (${stats.artifacts?.length ?? 0}/${ARTIFACT_LIST.length})</span>
            <div class="result-artifacts">${artifactIcons(stats.artifacts ?? [])}</div>
          </div>
          <div class="result-actions">
            <button class="btn btn--primary" data-action="play-again">${icon('refresh')} <span>Сыграть ещё раз</span></button>
            <button class="btn btn--soft" data-action="change-hero">${icon('star')} <span>Сменить героя</span></button>
            <button class="btn btn--soft" data-action="back-menu">${icon('home')} <span>В меню</span></button>
          </div>
          <div class="result-sounds">${soundButtons(p.musicEnabled, p.soundEnabled)}</div>
        </div>
      </section>`;
  }
  const endless = stats.mode === 'endless';
  const debug = stats.mode === 'debug';
  return `
    <section class="screen screen--result screen--defeat" data-screen="result">
      <div class="defeat-fog" aria-hidden="true"></div>
      <div class="result-card result-card--defeat">
        <div class="result-emblem result-emblem--moon">${icon(debug ? 'bug' : 'moon')}</div>
        <p class="eyebrow">${debug ? 'Debug Mode · Песочница' : endless ? 'Бесконечный режим' : 'Сюжетный режим'}</p>
        <h2 class="result-title">${debug ? 'Песочница прервана…' : endless ? 'Ночь всё не кончается…' : 'Сумрак победил…'}</h2>
        <p class="result-epilogue">${
          debug
            ? `Ты продержался ${formatTime(stats.time)} в Debug Mode и убил ${stats.kills} противников. Возвращайся в песочницу — слоты групп сохранены.`
            : endless
              ? `Ты продержался ${formatTime(stats.time)} и пережил ${stats.wave} ${pluralWaves(stats.wave)}. Твари из леса ещё долго будут вспоминать твоё имя.`
              : `Ты дошёл до ${stats.wave}-й волны из ${STORY_WAVE_COUNT}. Совсем чуть-чуть не хватило до рассвета — попробуй ещё, у тебя получится!`
        }</p>
        <div class="result-hero-line"><span style="--hc:${hero.colors.ui}">${hero.name}</span> · ${hero.title}</div>
        ${
          debug
            ? `<div class="record-plain">Debug Mode · рекорды не сохраняются</div>`
            : newRecord
              ? `<div class="record-badge record-badge--violet">${icon('trophy')} Новый рекорд ${endless ? 'бесконечного режима' : 'сюжетного режима'}!</div>`
              : `<div class="record-plain">Лучший счёт: <strong>${formatScore(best)}</strong></div>`
        }
        <div class="result-stats">${statCards(stats, debug ? 'Счёт песочницы' : 'Итоговый счёт')}</div>
        <div class="result-abilities-wrap">
          <span class="result-sub">Открытые способности</span>
          <div class="result-abilities">${abilityIcons(stats.abilities)}</div>
        </div>
        <div class="result-abilities-wrap">
          <span class="result-sub">Артефакты (${stats.artifacts?.length ?? 0}/${ARTIFACT_LIST.length})</span>
          <div class="result-artifacts">${artifactIcons(stats.artifacts ?? [])}</div>
        </div>
        <div class="result-actions">
          <button class="btn btn--primary" data-action="play-again">${icon('refresh')} <span>Попробовать снова</span></button>
          <button class="btn btn--soft" data-action="change-hero">${icon('star')} <span>Сменить героя</span></button>
          <button class="btn btn--soft" data-action="back-menu">${icon('home')} <span>В меню</span></button>
        </div>
        <div class="result-sounds">${soundButtons(p.musicEnabled, p.soundEnabled)}</div>
      </div>
    </section>`;
}

function pluralWaves(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'волну';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'волны';
  return 'волн';
}

export function touchControlsTemplate(): string {
  return `
    <div class="touch-controls" data-touch-controls aria-hidden="true">
      <div class="touch-stick" data-touch-stick>
        <span class="touch-stick-ring"></span>
        <span class="touch-stick-knob" data-touch-knob></span>
      </div>
      <button class="touch-dash" data-touch-dash type="button"><span>Рывок</span></button>
    </div>`;
}
