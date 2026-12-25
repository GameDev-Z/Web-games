import { Game } from './game/Game';
import { AudioEngine } from './game/audio';
import { Input } from './game/input';
import { HEROES, HERO_LIST } from './game/heroes';
import { ATTR_DEFS, ATTR_LIST, getUnlockedAbilityIds } from './game/upgrades';
import { ARTIFACT_LIST } from './game/artifacts';
import { ATTR_MAX, ATTR_MIN, STORAGE_KEYS, HERO_IDS, STORY_WAVE_COUNT } from './game/constants';
import type { AbilityDef, AnyEnemyKind, ArtifactDef, ArtifactId, AttrId, ElementId, HeroId, ModeId, RunStats } from './game/types';
import { drawHeroPortrait } from './game/render/heroArt';
import { drawEnemyPortrait } from './game/render/enemyArt';
import {
  DEBUG_GROUPS_STORAGE_KEY,
  DEBUG_GROUP_LIMIT,
  DEV_MODE,
  expandEnemyGroup,
  isValidEnemyKind,
  normalizeSavedGroups,
  summarizeEnemyKinds,
  type SavedEnemyGroup,
} from './game/debug';
import { HudController } from './ui/hud';
import {
  artifactChoiceTemplate,
  bestiaryTemplate,
  debugPanelTemplate,
  formatScore,
  heroDetailHtml,
  heroSelectTemplate,
  howToTemplate,
  icon,
  infusionChoiceTemplate,
  levelUpTemplate,
  menuTemplate,
  pauseArtifactsTemplate,
  pauseTemplate,
  resultTemplate,
  soundButtons,
} from './ui/templates';

type Screen = 'menu' | 'hero-select' | 'bestiary' | 'howto' | 'game' | 'result';

interface Records {
  storyBest: number;
  endlessBest: number;
}

function readNumber(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function readBool(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw !== '0';
  } catch {
    return fallback;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* localStorage может быть недоступен */
  }
}

/**
 * Приложение: переключает экраны (меню, выбор героя, бестиарий, игра, итоги),
 * связывает события Game с интерфейсом, звуком и сохранениями.
 */
export class App {
  readonly game: Game;
  readonly audio = new AudioEngine();
  screen: Screen = 'menu';
  mode: ModeId = 'story';
  selectedHero: HeroId = 'iskra';
  records: Records = { storyBest: 0, endlessBest: 0 };
  soundEnabled = true;
  musicEnabled = true;
  lastResult: RunStats | null = null;
  lastNewRecord = false;
  readonly debugEnabled = DEV_MODE;

  private hud: HudController | null = null;
  private pauseView: 'main' | 'artifacts' = 'main';
  private artifactPicking = false;
  private artifactRerolling = false;
  private returnScreen: 'menu' | 'hero-select' = 'menu';
  private lastPortraitAt = 0;
  private readonly uiRoot: HTMLElement;
  private readonly host: HTMLElement;
  private readonly toastLayer: HTMLElement;
  private readonly toastTimers = new Set<number>();
  private debugOpen = false;
  private debugPanel: HTMLElement | null = null;
  private debugSelectedArtifact: ArtifactId | null = null;
  private debugSelectedEnemy: AnyEnemyKind = 'slime';
  private debugGroups: SavedEnemyGroup[] = [];
  private debugGroupSeq = 1;
  private debugArtifactSig = '';
  private lastDebugSyncAt = 0;

  constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
  ) {
    this.uiRoot = uiRoot;
    uiRoot.innerHTML = '<div id="screen-host" class="screen-host"></div><div id="toast-layer" class="toast-layer" aria-live="polite"></div>';
    this.host = uiRoot.querySelector<HTMLElement>('#screen-host')!;
    this.toastLayer = uiRoot.querySelector<HTMLElement>('#toast-layer')!;

    this.loadState();

    const input = new Input(window);
    this.game = new Game(canvas, input);
    this.audio.sfxEnabled = this.soundEnabled;
    this.audio.musicEnabled = this.musicEnabled;
    this.game.onSfx = (name) => this.audio.play(name);

    this.bindGameEvents();
    this.bindUiEvents();
    this.bindKeys();
    this.bindAudioUnlock();

    this.game.start();
    this.goMenu(false);
    requestAnimationFrame(this.loop);
  }

  // ── Состояние и сохранения ─────────────────────────────────────────────────

  private loadState(): void {
    this.records.storyBest = readNumber(STORAGE_KEYS.storyBest);
    this.records.endlessBest = readNumber(STORAGE_KEYS.endlessBest);
    this.soundEnabled = readBool(STORAGE_KEYS.sound, true);
    this.musicEnabled = readBool(STORAGE_KEYS.music, true);
    try {
      const hero = localStorage.getItem(STORAGE_KEYS.lastHero) as HeroId | null;
      if (hero && (HERO_IDS as readonly string[]).includes(hero)) this.selectedHero = hero;
    } catch {
      /* noop */
    }
    if (this.debugEnabled) {
      try {
        this.debugGroups = normalizeSavedGroups(localStorage.getItem(DEBUG_GROUPS_STORAGE_KEY));
      } catch {
        this.debugGroups = [];
      }
    }
  }

  private saveDebugGroups(): void {
    if (!this.debugEnabled) return;
    write(DEBUG_GROUPS_STORAGE_KEY, JSON.stringify(this.debugGroups));
  }

  private saveRecords(): void {
    write(STORAGE_KEYS.storyBest, String(this.records.storyBest));
    write(STORAGE_KEYS.endlessBest, String(this.records.endlessBest));
  }

  private saveSound(): void {
    write(STORAGE_KEYS.sound, this.soundEnabled ? '1' : '0');
    write(STORAGE_KEYS.music, this.musicEnabled ? '1' : '0');
  }

  // ── События игры ───────────────────────────────────────────────────────────

  private bindGameEvents(): void {
    this.game.on('levelup', (p) => {
      if (this.screen === 'game' && this.hud) {
        this.hud.modalRoot.innerHTML = levelUpTemplate(p.level, p.choices, this.game.player.attrs, this.game.hero.id);
      }
    });
    this.game.on('levelupResolved', (p) => {
      if (this.screen === 'game' && this.hud) {
        if (p.remaining === 0) this.hud.modalRoot.innerHTML = '';
        this.hud.update();
      }
    });
    this.game.on('artifactChoice', (p) => {
      if (this.screen === 'game' && this.hud) {
        this.artifactPicking = false;
        this.artifactRerolling = false;
        this.hud.modalRoot.innerHTML = artifactChoiceTemplate(p);
      }
    });
    this.game.on('artifactResolved', () => {
      if (this.screen === 'game' && this.hud) {
        this.artifactPicking = false;
        this.artifactRerolling = false;
        this.hud.modalRoot.innerHTML = '';
        this.hud.update();
      }
    });
    this.game.on('infusionChoice', (p) => {
      if (this.screen === 'game' && this.hud) {
        this.hud.modalRoot.innerHTML = infusionChoiceTemplate(p);
      }
    });
    this.game.on('infusionResolved', () => {
      if (this.screen === 'game' && this.hud) {
        this.hud.modalRoot.innerHTML = '';
        this.hud.update();
      }
    });
    this.game.on('rerollGained', (p) => {
      if (this.screen === 'game') this.showRerollToast(p.total);
    });
    this.game.on('ability', (p) => {
      if (this.screen === 'game') this.showAbilityToast(p.ability);
    });
    this.game.on('banner', (p) => {
      if (this.screen === 'game') {
        this.showBanner(p.title, p.subtitle, p.tone ?? 'info', p.duration ?? 2500);
      }
    });
    this.game.on('bossSpawn', () => {
      this.audio.playMusic('boss');
    });
    this.game.on('bossDefeated', () => {
      if (this.game.mode === 'endless') this.audio.playMusic('battle');
      else this.audio.stopMusic();
    });
    this.game.on('artifact', (p) => {
      if (this.screen === 'game') this.showArtifactToast(p.artifact, p.source, p.count);
    });
    this.game.on('victory', (stats) => this.onResult(stats));
    this.game.on('defeat', (stats) => this.onResult(stats));
  }

  // ── Управление (клавиатура) ────────────────────────────────────────────────

  private bindKeys(): void {
    window.addEventListener('keydown', this.onKeyDown);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.screen === 'game') {
      if (e.code === 'F2' && this.debugEnabled) {
        e.preventDefault();
        this.toggleDebugPanel();
        return;
      }
      const st = this.game.state;
      if (st === 'levelup') {
        let idx = -1;
        if (e.code.startsWith('Digit')) idx = Number(e.code.slice(5)) - 1;
        else if (e.code.startsWith('Numpad')) idx = Number(e.code.slice(6)) - 1;
        if (idx >= 0 && idx < this.game.levelUpChoices.length) {
          e.preventDefault();
          this.pickAttr(this.game.levelUpChoices[idx]);
        }
        return;
      }
      if (st === 'artifact') {
        if (e.code === 'KeyR') {
          e.preventDefault();
          this.rerollArtifacts();
          return;
        }
        let idx = -1;
        if (e.code.startsWith('Digit')) idx = Number(e.code.slice(5)) - 1;
        else if (e.code.startsWith('Numpad')) idx = Number(e.code.slice(6)) - 1;
        if (idx >= 0 && idx < this.game.artifactOffer.length) {
          e.preventDefault();
          this.pickArtifact(this.game.artifactOffer[idx]);
        }
        return;
      }
      if (st === 'infusion') {
        let idx = -1;
        if (e.code.startsWith('Digit')) idx = Number(e.code.slice(5)) - 1;
        else if (e.code.startsWith('Numpad')) idx = Number(e.code.slice(6)) - 1;
        if (idx >= 0 && idx < this.game.infusionOffer.length) {
          e.preventDefault();
          this.game.chooseInfusion(this.game.infusionOffer[idx]);
        }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (st === 'running') this.pauseGame();
        else if (st === 'paused') {
          if (this.pauseView === 'artifacts') {
            this.pauseView = 'main';
            this.renderPauseModal();
          } else {
            this.resumeGame();
          }
        }
      }
      return;
    }
    if (this.screen === 'hero-select') {
      if (e.code === 'Escape') {
        this.audio.play('uiBack');
        this.goMenu();
      } else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
        e.preventDefault();
        const idx = HERO_LIST.findIndex((h) => h.id === this.selectedHero);
        const next = (idx + (e.code === 'ArrowRight' ? 1 : -1) + HERO_LIST.length) % HERO_LIST.length;
        this.selectHero(HERO_LIST[next].id);
      } else if (e.code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
        e.preventDefault();
        this.startRun(this.selectedHero, this.mode);
      }
      return;
    }
    if (this.screen === 'bestiary' || this.screen === 'howto') {
      if (e.code === 'Escape') {
        this.audio.play('uiBack');
        this.backFromPage();
      }
    }
  };

  // ── Действия UI ────────────────────────────────────────────────────────────

  private bindUiEvents(): void {
    this.uiRoot.addEventListener('click', (ev) => {
      const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      this.audio.unlock();
      switch (action) {
        case 'select-mode': {
          const mode = target.dataset.mode === 'endless' ? 'endless' : 'story';
          this.audio.play('uiClick');
          this.goHeroSelect(mode);
          break;
        }
        case 'open-bestiary': {
          this.audio.play('uiClick');
          this.returnScreen = this.screen === 'hero-select' ? 'hero-select' : 'menu';
          this.goBestiary();
          break;
        }
        case 'open-howto': {
          this.audio.play('uiClick');
          this.returnScreen = this.screen === 'hero-select' ? 'hero-select' : 'menu';
          this.goHowTo();
          break;
        }
        case 'back': {
          this.audio.play('uiBack');
          this.backFromPage();
          break;
        }
        case 'back-menu': {
          this.audio.play('uiBack');
          this.goMenu();
          break;
        }
        case 'pick-hero': {
          const hero = target.dataset.hero as HeroId | undefined;
          if (hero && hero in HEROES) {
            this.audio.play('uiClick');
            this.selectHero(hero);
          }
          break;
        }
        case 'start-run': {
          this.audio.play('uiStart');
          this.startRun(this.selectedHero, this.mode);
          break;
        }
        case 'toggle-music': {
          this.toggleMusic();
          break;
        }
        case 'toggle-sound': {
          this.toggleSound();
          break;
        }
        case 'pause': {
          this.pauseGame();
          break;
        }
        case 'resume': {
          this.resumeGame();
          break;
        }
        case 'pause-artifacts': {
          if (this.hud && this.game.state === 'paused') {
            this.audio.play('uiClick');
            this.pauseView = 'artifacts';
            this.hud.modalRoot.innerHTML = pauseArtifactsTemplate([...this.game.player.artifacts]);
          }
          break;
        }
        case 'pause-back': {
          if (this.hud && this.game.state === 'paused') {
            this.audio.play('uiBack');
            this.pauseView = 'main';
            this.renderPauseModal();
          }
          break;
        }
        case 'restart': {
          this.audio.play('uiStart');
          this.startRun(this.selectedHero, this.mode);
          break;
        }
        case 'change-hero': {
          this.audio.play('uiBack');
          const mode = this.mode;
          this.game.enterAttract();
          this.goHeroSelect(mode);
          break;
        }
        case 'play-again': {
          this.audio.play('uiStart');
          if (this.lastResult) this.startRun(this.lastResult.heroId, this.lastResult.mode);
          else this.startRun(this.selectedHero, this.mode);
          break;
        }
        case 'pick-attr': {
          const attr = target.dataset.attr as AttrId | undefined;
          if (attr) this.pickAttr(attr);
          break;
        }
        case 'pick-artifact': {
          const artifactId = target.dataset.artifact as ArtifactId | undefined;
          if (artifactId) this.pickArtifact(artifactId, target);
          break;
        }
        case 'pick-infusion': {
          const element = target.dataset.element as ElementId | undefined;
          if (element && this.game.state === 'infusion' && this.game.infusionOffer.includes(element)) {
            this.audio.play('uiClick');
            this.game.chooseInfusion(element);
          }
          break;
        }
        case 'reroll-artifact': {
          this.rerollArtifacts();
          break;
        }
        case 'debug-toggle': {
          this.toggleDebugPanel();
          break;
        }
        case 'debug-close': {
          if (this.debugEnabled) {
            this.audio.play('uiBack');
            this.closeDebugPanel();
          }
          break;
        }
        case 'debug-attr': {
          this.handleDebugAttr(target);
          break;
        }
        case 'debug-grant-artifact': {
          this.handleDebugGrantArtifact();
          break;
        }
        case 'debug-summon-enemy': {
          this.handleDebugSummonEnemy();
          break;
        }
        case 'debug-save-group': {
          this.handleDebugSaveGroup();
          break;
        }
        case 'debug-summon-group': {
          const groupId = target.dataset.groupId;
          if (groupId) this.handleDebugSummonGroup(groupId);
          break;
        }
        case 'debug-delete-group': {
          const groupId = target.dataset.groupId;
          if (groupId) this.handleDebugDeleteGroup(groupId);
          break;
        }
        default:
          break;
      }
    });
    this.uiRoot.addEventListener('change', (ev) => {
      if (!this.debugEnabled) return;
      const target = ev.target;
      if (!(target instanceof HTMLSelectElement)) return;
      if (target.dataset.debugSelect === 'artifact') {
        this.debugSelectedArtifact = (target.value || null) as ArtifactId | null;
      } else if (target.dataset.debugSelect === 'enemy' && isValidEnemyKind(target.value)) {
        this.debugSelectedEnemy = target.value;
      }
    });
  }

  private toggleDebugPanel(): void {
    if (!this.debugEnabled || this.screen !== 'game' || !this.hud) return;
    if (this.debugOpen) {
      this.audio.play('uiBack');
      this.closeDebugPanel();
    } else {
      this.audio.play('uiClick');
      this.debugOpen = true;
      this.renderDebugPanel();
    }
  }

  private closeDebugPanel(): void {
    this.debugOpen = false;
    this.debugPanel?.remove();
    this.debugPanel = null;
    this.debugArtifactSig = '';
  }

  private ensureDebugSelections(): void {
    const player = this.game.player;
    if (!player) return;
    const unowned = ARTIFACT_LIST.filter((art) => !player.artifacts.includes(art.id));
    if (!this.debugSelectedArtifact || !unowned.some((art) => art.id === this.debugSelectedArtifact)) {
      this.debugSelectedArtifact = unowned[0]?.id ?? null;
    }
    if (!isValidEnemyKind(this.debugSelectedEnemy)) this.debugSelectedEnemy = 'slime';
  }

  private renderDebugPanel(preserveScroll = false): void {
    if (!this.debugEnabled || !this.debugOpen || this.screen !== 'game' || !this.hud || !this.game.player) return;
    this.ensureDebugSelections();
    const previousScroll = preserveScroll
      ? (this.debugPanel?.querySelector<HTMLElement>('.debug-panel-scroll')?.scrollTop ?? 0)
      : 0;
    if (!this.debugPanel) {
      const wrapper = document.createElement('div');
      wrapper.className = 'debug-panel-anchor';
      // Клавиши в панели не должны управлять героем или ставить игру на паузу.
      wrapper.addEventListener('keydown', (ev) => {
        if (ev.code === 'F2') {
          ev.preventDefault();
          this.toggleDebugPanel();
        }
        ev.stopPropagation();
      });
      this.debugPanel = wrapper;
      this.uiRoot.appendChild(wrapper);
    }
    const g = this.game;
    this.debugPanel.innerHTML = debugPanelTemplate({
      attrs: g.player.attrs,
      artifacts: [...g.player.artifacts],
      selectedArtifact: this.debugSelectedArtifact,
      selectedEnemy: this.debugSelectedEnemy,
      livingCount: g.debugLivingEnemyKinds().length,
      groups: this.debugGroups,
    });
    this.debugArtifactSig = g.player.artifacts.join(',');
    if (preserveScroll) {
      const scroll = this.debugPanel.querySelector<HTMLElement>('.debug-panel-scroll');
      if (scroll) scroll.scrollTop = previousScroll;
    }
  }

  /** Точечно обновляет живые значения панели (атрибуты, число врагов), не перерисовывая её целиком. */
  private syncDebugPanelLive(): void {
    if (!this.debugEnabled || !this.debugOpen || !this.debugPanel || this.screen !== 'game' || !this.game.player) return;
    const g = this.game;
    const player = g.player;
    if (player.artifacts.join(',') !== this.debugArtifactSig) {
      this.renderDebugPanel(true);
      return;
    }
    for (const attr of ATTR_LIST) {
      const val = player.attrs[attr.id];
      const valEl = this.debugPanel.querySelector<HTMLElement>(`[data-debug-attr-value="${attr.id}"]`);
      if (valEl && valEl.textContent !== String(val)) valEl.textContent = String(val);
      const minus = this.debugPanel.querySelector<HTMLButtonElement>(
        `[data-action="debug-attr"][data-attr="${attr.id}"][data-delta="-1"]`,
      );
      const plus = this.debugPanel.querySelector<HTMLButtonElement>(
        `[data-action="debug-attr"][data-attr="${attr.id}"][data-delta="1"]`,
      );
      if (minus) minus.disabled = val <= ATTR_MIN;
      if (plus) plus.disabled = val >= ATTR_MAX;
    }
    const living = g.debugLivingEnemyKinds().length;
    const saveBtn = this.debugPanel.querySelector<HTMLButtonElement>('[data-action="debug-save-group"]');
    if (saveBtn) saveBtn.disabled = living === 0;
    const label = this.debugPanel.querySelector<HTMLElement>('[data-debug-save-label]');
    if (label) label.textContent = `Сохранить группу (${living})`;
  }

  private handleDebugAttr(target: HTMLElement): void {
    if (!this.debugEnabled || this.screen !== 'game' || !this.game.player) return;
    const attr = target.dataset.attr as AttrId | undefined;
    const delta = Number(target.dataset.delta);
    if (!attr || !(attr in ATTR_DEFS) || !Number.isFinite(delta)) return;
    this.audio.play('uiClick');
    this.game.debugSetAttribute(attr, this.game.player.attrs[attr] + delta);
    this.renderDebugPanel(true);
  }

  private handleDebugGrantArtifact(): void {
    if (!this.debugEnabled || this.screen !== 'game' || !this.game.player) return;
    this.ensureDebugSelections();
    if (!this.debugSelectedArtifact) return;
    this.audio.play('uiClick');
    if (this.game.grantArtifact(this.debugSelectedArtifact, 'level')) {
      this.debugSelectedArtifact = null;
      this.debugArtifactSig = ''; // заставим панель обновить список
    }
    this.renderDebugPanel(true);
  }

  private handleDebugSummonEnemy(): void {
    if (!this.debugEnabled || this.screen !== 'game' || !this.game.player) return;
    this.audio.play('uiClick');
    this.game.debugSummonEnemies([this.debugSelectedEnemy]);
    this.renderDebugPanel(true);
  }

  private handleDebugSaveGroup(): void {
    if (!this.debugEnabled || this.screen !== 'game' || !this.game.player) return;
    const kinds = this.game.debugLivingEnemyKinds();
    if (kinds.length === 0) return;
    const enemies = summarizeEnemyKinds(kinds);
    if (enemies.length === 0) return;
    const usedNames = new Set(this.debugGroups.map((group) => group.name));
    let num = this.debugGroups.length + 1;
    while (usedNames.has(`Группа ${num}`)) num++;
    const id = `group-${Date.now().toString(36)}-${this.debugGroupSeq++}`;
    this.debugGroups.push({ id, name: `Группа ${num}`, enemies });
    if (this.debugGroups.length > DEBUG_GROUP_LIMIT) {
      this.debugGroups.splice(0, this.debugGroups.length - DEBUG_GROUP_LIMIT);
    }
    this.saveDebugGroups();
    this.audio.play('uiClick');
    this.renderDebugPanel(true);
  }

  private handleDebugSummonGroup(groupId: string): void {
    if (!this.debugEnabled || this.screen !== 'game' || !this.game.player) return;
    const group = this.debugGroups.find((item) => item.id === groupId);
    if (!group) return;
    this.audio.play('uiClick');
    this.game.debugSummonEnemies(expandEnemyGroup(group.enemies));
    this.renderDebugPanel(true);
  }

  private handleDebugDeleteGroup(groupId: string): void {
    if (!this.debugEnabled) return;
    const before = this.debugGroups.length;
    this.debugGroups = this.debugGroups.filter((group) => group.id !== groupId);
    if (this.debugGroups.length === before) return;
    this.audio.play('uiBack');
    this.saveDebugGroups();
    this.renderDebugPanel(true);
  }

  private pickAttr(attr: AttrId): void {
    if (this.screen !== 'game' || this.game.state !== 'levelup') return;
    this.audio.play('uiClick');
    this.game.chooseAttribute(attr);
  }

  /** Реролл карточек артефактов: анимация переворота, затем новые три карточки. */
  private rerollArtifacts(): void {
    if (this.screen !== 'game' || this.game.state !== 'artifact' || this.artifactPicking || this.artifactRerolling) return;
    if (!this.game.canRerollArtifacts) return;
    this.artifactRerolling = true;
    this.audio.play('artifactReroll');
    const root = this.hud?.modalRoot;
    const modal = root?.querySelector<HTMLElement>('.artifact-modal');
    if (modal) modal.classList.add('is-rerolling');
    window.setTimeout(() => {
      const ok = this.game.rerollArtifacts();
      if (!ok) {
        this.artifactRerolling = false;
        const currentModal = this.hud?.modalRoot.querySelector<HTMLElement>('.artifact-modal');
        currentModal?.classList.remove('is-rerolling');
      }
    }, 340);
  }

  /** Выбор артефакта: короткая торжественная анимация карточки, затем выдача. */
  private pickArtifact(id: ArtifactId, card?: HTMLElement): void {
    if (this.screen !== 'game' || this.game.state !== 'artifact' || this.artifactPicking || this.artifactRerolling) return;
    if (!this.game.artifactOffer.includes(id)) return;
    this.artifactPicking = true;
    this.audio.play('artifactPick');
    const root = this.hud?.modalRoot;
    const modal = root?.querySelector<HTMLElement>('.artifact-modal');
    const chosen =
      card ??
      root?.querySelector<HTMLElement>(`.artifact-choice-card[data-artifact="${id}"]`) ??
      undefined;
    if (modal) modal.classList.add('is-picking');
    if (root) {
      root.querySelectorAll<HTMLElement>('.artifact-choice-card').forEach((el) => {
        if (el === chosen) el.classList.add('is-chosen');
        else el.classList.add('is-dimmed');
      });
    }
    if (chosen) {
      // Взрыв искр из выбранной карточки
      const burst = document.createElement('span');
      burst.className = 'artifact-pick-burst';
      burst.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 14; i++) {
        const spark = document.createElement('i');
        spark.style.setProperty('--a', `${(i / 14) * 360}deg`);
        spark.style.setProperty('--dist', `${70 + (i % 4) * 22}px`);
        burst.appendChild(spark);
      }
      chosen.appendChild(burst);
    }
    window.setTimeout(() => {
      this.artifactPicking = false;
      this.game.chooseArtifact(id);
    }, 430);
  }

  private selectHero(heroId: HeroId): void {
    this.selectedHero = heroId;
    write(STORAGE_KEYS.lastHero, heroId);
    // Обновляем выбранную карточку и панель деталей без полной перерисовки
    this.host.querySelectorAll<HTMLElement>('.hero-card').forEach((card) => {
      const on = card.dataset.hero === heroId;
      card.classList.toggle('is-selected', on);
      card.setAttribute('aria-selected', String(on));
    });
    const detail = this.host.querySelector<HTMLElement>('[data-hero-detail]');
    if (detail) detail.innerHTML = heroDetailHtml(heroId, this.mode);
    this.animatePortraits(performance.now(), true);
  }

  private toggleMusic(): void {
    this.musicEnabled = !this.musicEnabled;
    this.audio.setMusicEnabled(this.musicEnabled);
    this.saveSound();
    this.syncSoundUi();
    this.audio.play('uiClick');
  }

  private toggleSound(): void {
    this.soundEnabled = !this.soundEnabled;
    this.audio.setSfxEnabled(this.soundEnabled);
    this.saveSound();
    this.syncSoundUi();
    this.audio.play('uiClick');
  }

  private syncSoundUi(): void {
    // Кнопки вне HUD (меню, выбор героя, пауза) — просто меняем иконку
    this.uiRoot.querySelectorAll<HTMLElement>('[data-action="toggle-music"]:not(.icon-btn--hud)').forEach((btn) => {
      btn.classList.toggle('is-on', this.musicEnabled);
      btn.classList.toggle('is-off', !this.musicEnabled);
      btn.setAttribute('aria-pressed', String(this.musicEnabled));
      btn.title = this.musicEnabled ? 'Выключить музыку' : 'Включить музыку';
      btn.innerHTML = icon(this.musicEnabled ? 'music' : 'musicOff');
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-action="toggle-sound"]:not(.icon-btn--hud)').forEach((btn) => {
      btn.classList.toggle('is-on', this.soundEnabled);
      btn.classList.toggle('is-off', !this.soundEnabled);
      btn.setAttribute('aria-pressed', String(this.soundEnabled));
      btn.title = this.soundEnabled ? 'Выключить звуки' : 'Включить звуки';
      btn.innerHTML = icon(this.soundEnabled ? 'sound' : 'soundOff');
    });
    this.hud?.setSoundState(this.musicEnabled, this.soundEnabled);
  }

  // ── Экраны ─────────────────────────────────────────────────────────────────

  private setScreen(screen: Screen): void {
    if (screen !== 'game') this.closeDebugPanel();
    this.screen = screen;
    this.uiRoot.dataset.screen = screen;
    document.body.dataset.screen = screen;
  }

  private clearToasts(): void {
    this.toastLayer.innerHTML = '';
    for (const id of this.toastTimers) window.clearTimeout(id);
    this.toastTimers.clear();
  }

  goMenu(playSoundTrack = true): void {
    this.hud = null;
    this.lastResult = null;
    this.clearToasts();
    this.audio.setDucked(false);
    this.game.enterAttract();
    this.setScreen('menu');
    this.host.innerHTML = menuTemplate({
      storyBest: this.records.storyBest,
      endlessBest: this.records.endlessBest,
      musicEnabled: this.musicEnabled,
      soundEnabled: this.soundEnabled,
    });
    if (playSoundTrack || this.audio.currentTrack === 'none') this.audio.playMusic('menu');
    this.animatePortraits(performance.now(), true);
  }

  goHeroSelect(mode: ModeId, playSoundTrack = true): void {
    this.mode = mode;
    this.hud = null;
    this.clearToasts();
    this.audio.setDucked(false);
    this.game.enterAttract();
    this.setScreen('hero-select');
    this.host.innerHTML = heroSelectTemplate({
      mode,
      selectedHero: this.selectedHero,
      musicEnabled: this.musicEnabled,
      soundEnabled: this.soundEnabled,
    });
    if (playSoundTrack || this.audio.currentTrack === 'none') this.audio.playMusic('menu');
    this.animatePortraits(performance.now(), true);
  }

  goBestiary(): void {
    this.hud = null;
    this.clearToasts();
    this.audio.setDucked(false);
    this.game.enterAttract();
    this.setScreen('bestiary');
    this.host.innerHTML = bestiaryTemplate(this.musicEnabled, this.soundEnabled);
    this.audio.playMusic('menu');
    this.animatePortraits(performance.now(), true);
  }

  goHowTo(): void {
    this.hud = null;
    this.clearToasts();
    this.audio.setDucked(false);
    this.game.enterAttract();
    this.setScreen('howto');
    this.host.innerHTML = howToTemplate(this.musicEnabled, this.soundEnabled);
    this.audio.playMusic('menu');
  }

  private backFromPage(): void {
    if (this.returnScreen === 'hero-select') this.goHeroSelect(this.mode);
    else this.goMenu();
  }

  // ── Запуск забега ──────────────────────────────────────────────────────────

  startRun(heroId: HeroId, mode: ModeId): void {
    // Звук разблокируется только реальным жестом пользователя (pointerdown/keydown),
    // поэтому здесь не создаём AudioContext принудительно.
    this.clearToasts();
    this.selectedHero = heroId;
    this.mode = mode;
    write(STORAGE_KEYS.lastHero, heroId);
    this.hud = null;
    this.artifactPicking = false;
    this.artifactRerolling = false;
    this.lastResult = null;
    this.lastNewRecord = false;
    this.audio.setDucked(false);
    this.closeDebugPanel();
    this.debugSelectedArtifact = null;
    this.debugSelectedEnemy = 'slime';
    this.setScreen('game');
    this.host.innerHTML = '';
    // Сначала запускаем игру (события баннеров уйдут в toast-layer), затем строим HUD
    this.game.startRun({ heroId, mode });
    const hud = new HudController(this.host, this.game, this.debugEnabled);
    this.hud = hud;
    hud.setSoundState(this.musicEnabled, this.soundEnabled);
    hud.update();
    this.audio.playMusic('battle');
  }

  private pauseGame(): void {
    if (this.screen !== 'game' || !this.hud) return;
    if (this.game.state !== 'running') return;
    this.audio.play('uiClick');
    this.game.pause();
    this.audio.setDucked(true);
    this.pauseView = 'main';
    this.renderPauseModal();
  }

  private renderPauseModal(): void {
    if (this.screen !== 'game' || !this.hud) return;
    const g = this.game;
    const hero = g.hero ?? HEROES[this.selectedHero];
    const waveLabel =
      g.mode === 'story'
        ? g.boss || g.waveIndex >= STORY_WAVE_COUNT
          ? 'финальная битва'
          : `волна ${g.waveStatus.index + 1} из ${STORY_WAVE_COUNT}`
        : `волна ${g.waveStatus.index + 1}`;
    this.hud.modalRoot.innerHTML = pauseTemplate({
      hero,
      mode: this.mode,
      time: g.time,
      kills: g.kills,
      level: g.player.level,
      score: g.liveScore,
      waveLabel,
      musicEnabled: this.musicEnabled,
      soundEnabled: this.soundEnabled,
      artifacts: [...g.player.artifacts],
      debug: this.debugEnabled,
    });
  }

  private resumeGame(): void {
    if (this.screen !== 'game' || !this.hud) return;
    if (this.game.state !== 'paused') return;
    this.audio.play('uiClick');
    this.pauseView = 'main';
    this.hud.modalRoot.innerHTML = '';
    this.audio.setDucked(false);
    this.game.resume();
  }

  // ── Итоги забега ───────────────────────────────────────────────────────────

  private onResult(stats: RunStats): void {
    if (this.screen !== 'game') return;
    const key = stats.mode === 'endless' ? 'endlessBest' : 'storyBest';
    const prev = this.records[key];
    const isRecord = stats.score > prev;
    if (isRecord) {
      this.records[key] = stats.score;
      this.saveRecords();
    }
    this.lastResult = stats;
    this.lastNewRecord = isRecord;
    this.hud = null;
    this.audio.setDucked(false);
    this.audio.stopMusic();
    this.clearToasts();
    this.setScreen('result');
    this.host.innerHTML = resultTemplate({
      stats,
      newRecord: isRecord,
      best: Math.max(prev, stats.score),
      musicEnabled: this.musicEnabled,
      soundEnabled: this.soundEnabled,
    });
  }

  // ── Тосты и баннеры ────────────────────────────────────────────────────────

  private showBanner(title: string, subtitle: string | undefined, tone: 'info' | 'warn' | 'boss' | 'good', duration: number): void {
    const el = document.createElement('div');
    el.className = `toast toast--${tone}`;
    const ic = tone === 'boss' ? 'skull' : tone === 'good' ? 'sun' : tone === 'warn' ? 'flame' : 'spark';
    el.innerHTML = `<span class="toast-ic">${icon(ic)}</span><div class="toast-body"><strong>${title}</strong>${subtitle ? `<span>${subtitle}</span>` : ''}</div>`;
    this.pushToast(el, duration);
  }

  private showAbilityToast(ability: AbilityDef): void {
    const attr = ATTR_DEFS[ability.attr];
    const el = document.createElement('div');
    el.className = 'toast toast--ability';
    el.style.setProperty('--attr-color', attr.color);
    el.innerHTML = `<span class="toast-ic toast-ic--ability">${ability.icon}</span><div class="toast-body"><em>Новая способность · ${attr.name} ${ability.threshold}</em><strong>${ability.name}</strong><span>${ability.description}</span></div>`;
    this.pushToast(el, 4200);
  }

  private showRerollToast(total: number): void {
    const el = document.createElement('div');
    el.className = 'toast toast--reroll';
    el.innerHTML = `<span class="toast-ic toast-ic--reroll">↻</span><div class="toast-body"><em>Бесконечная ночь · каждые 2 минуты</em><strong>Реролл +1</strong><span>Доступно перевыборов карточек артефактов: ${total}.</span></div>`;
    this.pushToast(el, 3600);
  }

  private showArtifactToast(artifact: ArtifactDef | null, source: string, count: number): void {
    const el = document.createElement('div');
    el.className = 'toast toast--artifact';
    if (!artifact) {
      el.innerHTML = `<span class="toast-ic toast-ic--artifact">✦</span><div class="toast-body"><em>Коллекция ${count}/${ARTIFACT_LIST.length} · все артефакты собраны</em><strong>+25 HP и +250 очков</strong><span>Дальнейшие награды превращаются в бонус к здоровью и счёту.</span></div>`;
      this.pushToast(el, 4600);
      return;
    }
    el.style.setProperty('--art-color', artifact.color);
    const kicker = source === 'miniboss' ? 'Артефакт · добыча с минибосса' : 'Артефакт · награда за уровень';
    el.innerHTML = `<span class="toast-ic toast-ic--artifact">${artifact.icon}</span><div class="toast-body"><em>${kicker} · ${count}/${ARTIFACT_LIST.length}</em><strong>${artifact.name}</strong><span>${artifact.description}</span></div>`;
    this.pushToast(el, 5200);
  }

  private pushToast(el: HTMLElement, duration: number): void {
    if (this.screen !== 'game') return;
    this.toastLayer.appendChild(el);
    while (this.toastLayer.children.length > 3) {
      this.toastLayer.firstElementChild?.remove();
    }
    const timer = window.setTimeout(() => {
      el.classList.add('is-leaving');
      const removeTimer = window.setTimeout(() => {
        el.remove();
        this.toastTimers.delete(removeTimer);
      }, 320);
      this.toastTimers.add(removeTimer);
      this.toastTimers.delete(timer);
    }, duration);
    this.toastTimers.add(timer);
  }

  // ── Портреты и главный цикл UI ─────────────────────────────────────────────

  private loop = (time: number): void => {
    if (this.screen === 'game' && this.hud) this.hud.update();
    if (this.screen === 'game' && this.debugOpen && time - this.lastDebugSyncAt >= 150) {
      this.lastDebugSyncAt = time;
      this.syncDebugPanelLive();
    }
    this.animatePortraits(time);
    requestAnimationFrame(this.loop);
  };

  private animatePortraits(now: number, force = false): void {
    const isHero = this.screen === 'menu' || this.screen === 'hero-select';
    const isEnemy = this.screen === 'bestiary';
    if (!isHero && !isEnemy) return;
    const interval = isHero ? 50 : 100;
    if (!force && now - this.lastPortraitAt < interval) return;
    this.lastPortraitAt = now;
    const t = now / 1000;
    const vh = window.innerHeight;
    if (isHero) {
      this.host.querySelectorAll<HTMLCanvasElement>('canvas[data-hero-portrait]').forEach((canvas, i) => {
        const id = canvas.dataset.heroPortrait as HeroId;
        if (id in HEROES) drawHeroPortrait(canvas, id, t + i * 0.83, false);
      });
    } else if (isEnemy) {
      this.host.querySelectorAll<HTMLCanvasElement>('canvas[data-enemy-portrait]').forEach((canvas) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.bottom < -40 || rect.top > vh + 40) return;
        const kind = canvas.dataset.enemyPortrait as AnyEnemyKind;
        drawEnemyPortrait(canvas, kind, t);
      });
    }
  }

  // ── Разблокировка звука после жеста ────────────────────────────────────────

  private bindAudioUnlock(): void {
    const unlock = (): void => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  // ── Отладочные/сервисные методы для тестов ─────────────────────────────────

  /** Текущее состояние для e2e-проверок. */
  debugSnapshot(): Record<string, unknown> {
    const g = this.game;
    return {
      screen: this.screen,
      mode: this.mode,
      selectedHero: this.selectedHero,
      soundEnabled: this.soundEnabled,
      musicEnabled: this.musicEnabled,
      records: { ...this.records },
      gameState: g.state,
      level: g.player?.level,
      attrs: g.player?.attrs,
      abilities: g.player ? getUnlockedAbilityIds(g.hero.id, g.player.attrs) : [],
      wave: g.waveStatus,
      time: g.time,
      kills: g.kills,
      hp: g.player?.hp,
      boss: !!g.boss,
      bossHp: g.boss?.hp,
      lastResult: this.lastResult,
      lastNewRecord: this.lastNewRecord,
    };
  }
}

// (реэкспорт удалён: способности теперь живут в heroAbilities.ts)
