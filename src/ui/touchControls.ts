export interface TouchActionCallbacks {
  onTouchDetected: () => void;
  onMap: () => void;
  onGear: () => void;
  onDrones: () => void;
  onDampener: () => void;
  onMute: () => void;
  onInteract: () => void;
  onOrbit: () => void;
  onCloak: () => void;
  onHyperdrive: () => void;
}

export interface TouchHudSyncState {
  dronesEquipped: boolean;
  dronesDeployed: boolean;
  dampenerEquipped: boolean;
  dampenerActive: boolean;
  muted: boolean;
  canCloak: boolean;
  cloakReady: boolean;
  cloakActive: boolean;
  canHyper: boolean;
  hyperReady: boolean;
  interactLabel: string | null;
  orbitLabel: string | null;
  canMine: boolean;
  hasMiningLaser: boolean;
}

interface StickRuntime {
  active: boolean;
  pointerId: number | null;
  x: number;
  y: number;
  rawMag: number;
}

const STICK_DEADZONE = 0.12;

export class TouchControls {
  private cb: TouchActionCallbacks;
  private root: HTMLDivElement;
  private leftZone: HTMLDivElement;
  private leftBase: HTMLDivElement;
  private leftKnob: HTMLDivElement;
  private leftHint: HTMLSpanElement;
  private rightZone: HTMLDivElement;
  private rightBase: HTMLDivElement;
  private rightKnob: HTMLDivElement;
  private rightHint: HTMLSpanElement;

  private centerCluster: HTMLDivElement;
  private quickBar: HTMLDivElement;

  private btnBoostMine: HTMLButtonElement;
  private btnInteract: HTMLButtonElement;
  private btnOrbit: HTMLButtonElement;
  private btnCloak: HTMLButtonElement;
  private btnHyper: HTMLButtonElement;

  private btnMap: HTMLButtonElement;
  private btnGear: HTMLButtonElement;
  private btnDrones: HTMLButtonElement;
  private btnDamp: HTMLButtonElement;
  private btnMute: HTMLButtonElement;

  private leftState: StickRuntime = { active: false, pointerId: null, x: 0, y: 0, rawMag: 0 };
  private rightState: StickRuntime = { active: false, pointerId: null, x: 0, y: 0, rawMag: 0 };
  private secondaryDown = false;
  private secondaryPointerId: number | null = null;

  private touchEnabled = false;
  private visible = false;
  private lastTouchTimestamp = 0;
  private lastSyncKey = '';

  private onWindowTouchStart: () => void;
  private onWindowPointerDown: (ev: PointerEvent) => void;
  private onWindowBlur: () => void;
  private onWindowResize: () => void;

  constructor(cb: TouchActionCallbacks) {
    this.cb = cb;
    this.touchEnabled = this.detectInitialTouch();

    const host = document.getElementById('game-root');
    if (!host) throw new Error('Missing #game-root');

    this.root = document.createElement('div');
    this.root.id = 'touch-controls-layer';
    this.root.className = 'touch-controls-layer hidden';

    // Left Virtual Thumbstick (Movement & Thrust)
    this.leftZone = document.createElement('div');
    this.leftZone.className = 'touch-stick-zone touch-stick-left';
    this.leftZone.setAttribute('aria-label', 'Move Thrust Stick');

    this.leftBase = document.createElement('div');
    this.leftBase.className = 'touch-stick-base stick-move';

    const leftCross = document.createElement('div');
    leftCross.className = 'touch-stick-cross';
    this.leftKnob = document.createElement('div');
    this.leftKnob.className = 'touch-stick-knob';
    this.leftHint = document.createElement('span');
    this.leftHint.className = 'touch-stick-label';
    this.leftHint.textContent = 'THRUST';

    this.leftBase.append(leftCross, this.leftKnob, this.leftHint);
    this.leftZone.append(this.leftBase);

    // Right Virtual Thumbstick (Aim, Face, & Fire)
    this.rightZone = document.createElement('div');
    this.rightZone.className = 'touch-stick-zone touch-stick-right';
    this.rightZone.setAttribute('aria-label', 'Aim and Fire Stick');

    this.rightBase = document.createElement('div');
    this.rightBase.className = 'touch-stick-base stick-aim';

    const rightCross = document.createElement('div');
    rightCross.className = 'touch-stick-cross';
    this.rightKnob = document.createElement('div');
    this.rightKnob.className = 'touch-stick-knob';
    this.rightHint = document.createElement('span');
    this.rightHint.className = 'touch-stick-label';
    this.rightHint.textContent = 'AIM / FIRE';

    this.rightBase.append(rightCross, this.rightKnob, this.rightHint);
    this.rightZone.append(this.rightBase);

    // Quick-action bar (MAP, GEAR, DRONES, DAMP, MUTE)
    this.quickBar = document.createElement('div');
    this.quickBar.className = 'touch-quick-bar';

    this.btnMap = this.makeActionButton('MAP', 'touch-btn', () => this.cb.onMap());
    this.btnGear = this.makeActionButton('GEAR', 'touch-btn', () => this.cb.onGear());
    this.btnDrones = this.makeActionButton('DRONES', 'touch-btn', () => this.cb.onDrones());
    this.btnDamp = this.makeActionButton('DAMP', 'touch-btn', () => this.cb.onDampener());
    this.btnMute = this.makeActionButton('MUTE', 'touch-btn', () => this.cb.onMute());
    this.quickBar.append(this.btnMap, this.btnGear, this.btnDrones, this.btnDamp, this.btnMute);

    // Contextual / combat action cluster (BOOST/MINE, DOCK/LAND, ORBIT, CLOAK, SURGE)
    this.centerCluster = document.createElement('div');
    this.centerCluster.className = 'touch-center-cluster';

    this.btnInteract = this.makeActionButton('DOCK', 'touch-btn accent-gold hidden', () => this.cb.onInteract());
    this.btnOrbit = this.makeActionButton('ORBIT', 'touch-btn accent-teal hidden', () => this.cb.onOrbit());
    this.btnBoostMine = document.createElement('button');
    this.btnBoostMine.type = 'button';
    this.btnBoostMine.className = 'touch-btn accent-cyan';
    this.btnBoostMine.textContent = 'BOOST';
    this.btnCloak = this.makeActionButton('CLOAK', 'touch-btn hidden', () => this.cb.onCloak());
    this.btnHyper = this.makeActionButton('SURGE', 'touch-btn hidden', () => this.cb.onHyperdrive());

    this.centerCluster.append(this.btnInteract, this.btnOrbit, this.btnBoostMine, this.btnCloak, this.btnHyper);

    this.root.append(this.quickBar, this.centerCluster, this.leftZone, this.rightZone);
    host.appendChild(this.root);

    this.bindStickEvents(this.leftZone, this.leftBase, this.leftKnob, this.leftState, false);
    this.bindStickEvents(this.rightZone, this.rightBase, this.rightKnob, this.rightState, true);
    this.bindHoldButton(this.btnBoostMine);

    this.onWindowTouchStart = () => {
      this.markTouchSeen();
    };
    this.onWindowPointerDown = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        this.markTouchSeen();
      }
    };
    this.onWindowBlur = () => {
      this.resetInputs();
    };
    this.onWindowResize = () => {
      this.updateLayoutMode();
    };

    window.addEventListener('touchstart', this.onWindowTouchStart, { passive: true });
    window.addEventListener('pointerdown', this.onWindowPointerDown, { passive: true });
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onWindowResize);

    this.updateLayoutMode();
  }

  private detectInitialTouch(): boolean {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const fine = window.matchMedia?.('(pointer: fine)')?.matches ?? false;
    const maxTouch = navigator.maxTouchPoints ?? 0;
    return coarse || (maxTouch > 0 && !fine);
  }

  private markTouchSeen(): void {
    this.lastTouchTimestamp = Date.now();
    if (!this.touchEnabled) {
      this.touchEnabled = true;
      this.cb.onTouchDetected();
    }
  }

  public isTouchEnabled(): boolean {
    return this.touchEnabled;
  }

  public wasRecentlyTouched(): boolean {
    return Date.now() - this.lastTouchTimestamp < 1200;
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public setVisible(show: boolean): void {
    const next = show && this.touchEnabled;
    if (next === this.visible) return;
    this.visible = next;
    this.root.classList.toggle('hidden', !next);
    if (!next) {
      this.resetInputs();
    } else {
      this.updateLayoutMode();
    }
  }

  public getLeftStick(): { active: boolean; x: number; y: number; rawMag: number } {
    return this.leftState;
  }

  public getRightStick(): { active: boolean; x: number; y: number; rawMag: number } {
    return this.rightState;
  }

  public isSecondaryDown(): boolean {
    return this.visible && this.secondaryDown;
  }

  public resetInputs(): void {
    this.leftState.active = false;
    this.leftState.pointerId = null;
    this.leftState.x = 0;
    this.leftState.y = 0;
    this.leftState.rawMag = 0;
    this.leftKnob.style.transform = 'translate(-50%, -50%)';
    this.leftBase.classList.remove('is-active');

    this.rightState.active = false;
    this.rightState.pointerId = null;
    this.rightState.x = 0;
    this.rightState.y = 0;
    this.rightState.rawMag = 0;
    this.rightKnob.style.transform = 'translate(-50%, -50%)';
    this.rightBase.classList.remove('is-active', 'is-firing');

    this.secondaryDown = false;
    this.secondaryPointerId = null;
    this.btnBoostMine.classList.remove('is-pressed');
  }

  public syncState(st: TouchHudSyncState): void {
    if (!this.visible) return;
    const key = [
      st.dronesEquipped ? 1 : 0,
      st.dronesDeployed ? 1 : 0,
      st.dampenerEquipped ? 1 : 0,
      st.dampenerActive ? 1 : 0,
      st.muted ? 1 : 0,
      st.canCloak ? 1 : 0,
      st.cloakReady ? 1 : 0,
      st.cloakActive ? 1 : 0,
      st.canHyper ? 1 : 0,
      st.hyperReady ? 1 : 0,
      st.interactLabel ?? '',
      st.orbitLabel ?? '',
      st.canMine ? 1 : 0,
      st.hasMiningLaser ? 1 : 0,
    ].join('|');

    if (key === this.lastSyncKey) return;
    this.lastSyncKey = key;

    this.btnDrones.classList.toggle('is-active', st.dronesDeployed);
    this.btnDrones.classList.toggle('is-dim', !st.dronesEquipped);
    this.btnDrones.textContent = st.dronesDeployed ? 'DRONE ON' : 'DRONES';

    this.btnDamp.classList.toggle('is-active', st.dampenerEquipped && st.dampenerActive);
    this.btnDamp.classList.toggle('is-dim', !st.dampenerEquipped);
    this.btnDamp.textContent = !st.dampenerEquipped ? 'NO DAMP' : st.dampenerActive ? 'DAMP ON' : 'INERTIA';

    this.btnMute.classList.toggle('is-active', st.muted);
    this.btnMute.textContent = st.muted ? 'MUTED' : 'SOUND';

    if (st.interactLabel) {
      this.btnInteract.classList.remove('hidden');
      this.btnInteract.textContent = st.interactLabel;
    } else {
      this.btnInteract.classList.add('hidden');
    }

    if (st.orbitLabel) {
      this.btnOrbit.classList.remove('hidden');
      this.btnOrbit.textContent = st.orbitLabel;
    } else {
      this.btnOrbit.classList.add('hidden');
    }

    this.btnBoostMine.textContent = st.canMine && st.hasMiningLaser ? 'MINE' : 'BOOST';
    this.btnBoostMine.classList.toggle('accent-gold', st.canMine && st.hasMiningLaser);
    this.btnBoostMine.classList.toggle('accent-cyan', !(st.canMine && st.hasMiningLaser));

    this.btnCloak.classList.toggle('hidden', !st.canCloak);
    this.btnCloak.classList.toggle('is-active', st.cloakActive);
    this.btnCloak.classList.toggle('is-dim', st.canCloak && !st.cloakReady && !st.cloakActive);

    this.btnHyper.classList.toggle('hidden', !st.canHyper);
    this.btnHyper.classList.toggle('is-dim', st.canHyper && !st.hyperReady);
  }

  public destroy(): void {
    window.removeEventListener('touchstart', this.onWindowTouchStart);
    window.removeEventListener('pointerdown', this.onWindowPointerDown);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onWindowResize);
    this.root.remove();
  }

  private updateLayoutMode(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isPortrait = w < 560;
    const isTiny = w < 390 || h < 420;
    this.root.classList.toggle('layout-portrait', isPortrait);
    this.root.classList.toggle('layout-landscape', !isPortrait);
    this.root.classList.toggle('layout-tiny', isTiny);
  }

  private makeActionButton(label: string, className: string, onTap: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.markTouchSeen();
      onTap();
    });
    return btn;
  }

  private bindHoldButton(btn: HTMLButtonElement): void {
    const release = (ev: PointerEvent) => {
      if (this.secondaryPointerId !== ev.pointerId) return;
      this.secondaryDown = false;
      this.secondaryPointerId = null;
      btn.classList.remove('is-pressed');
    };
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.markTouchSeen();
      this.secondaryDown = true;
      this.secondaryPointerId = ev.pointerId;
      btn.classList.add('is-pressed');
      try {
        btn.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore if capture fails
      }
    });
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  }

  private bindStickEvents(
    zone: HTMLDivElement,
    base: HTMLDivElement,
    knob: HTMLDivElement,
    state: StickRuntime,
    isRightStick: boolean
  ): void {
    const updateFromPointer = (ev: PointerEvent) => {
      const rect = base.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.max(22, rect.width * 0.36);

      const dx = ev.clientX - cx;
      const dy = ev.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, maxR);
      const px = dist > 0.001 ? (dx / dist) * clampedDist : 0;
      const py = dist > 0.001 ? (dy / dist) * clampedDist : 0;
      knob.style.transform = `translate(calc(-50% + ${px.toFixed(1)}px), calc(-50% + ${py.toFixed(1)}px))`;

      const rawMag = clampedDist / maxR;
      state.rawMag = rawMag;
      if (rawMag <= STICK_DEADZONE || dist <= 0.001) {
        state.x = 0;
        state.y = 0;
      } else {
        const scaled = (rawMag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
        state.x = (dx / dist) * scaled;
        state.y = (dy / dist) * scaled;
      }

      if (isRightStick) {
        base.classList.toggle('is-firing', rawMag > 0.2);
      }
    };

    const release = (ev: PointerEvent) => {
      if (state.pointerId !== ev.pointerId) return;
      state.active = false;
      state.pointerId = null;
      state.x = 0;
      state.y = 0;
      state.rawMag = 0;
      knob.style.transform = 'translate(-50%, -50%)';
      base.classList.remove('is-active', 'is-firing');
    };

    zone.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.markTouchSeen();
      state.active = true;
      state.pointerId = ev.pointerId;
      base.classList.add('is-active');
      try {
        zone.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore if capture unavailable
      }
      updateFromPointer(ev);
    });

    zone.addEventListener('pointermove', (ev) => {
      if (!state.active || state.pointerId !== ev.pointerId) return;
      ev.preventDefault();
      ev.stopPropagation();
      updateFromPointer(ev);
    });

    zone.addEventListener('pointerup', (ev) => {
      if (state.pointerId !== ev.pointerId) return;
      ev.preventDefault();
      ev.stopPropagation();
      release(ev);
    });

    zone.addEventListener('pointercancel', release);
    zone.addEventListener('lostpointercapture', release);
  }
}
