import {
  FACTIONS,
  STAR_SYSTEMS,
  STAR_SYSTEM_LIST,
  STATION_MODULES,
  WARP_DRIVE_FUEL_COST,
  computeShipStats,
  getOrbitSlotOccupant,
  getOrbitTierRadius,
  getPlanetOrbitTiers,
  getSystemWorldSize,
} from '../data';
import {
  PlayerProfile,
  StarSystemDef,
  StarSystemId,
  StationModuleId,
  WaypointTarget,
} from '../types';

export interface LiveStationPos {
  id: string;
  x: number;
  y: number;
}

export interface NavigationMapState {
  tab: 'system' | 'interstellar';
  selectedBodyId: string;
  selectedSystemId: StarSystemId;
}

export interface NavigationMapCallbacks {
  onClose: () => void;
  onClickSfx: () => void;
  onSwitchTab: (tab: 'system' | 'interstellar') => void;
  onSelectBody: (bodyId: string) => void;
  onSelectSystem: (systemId: StarSystemId) => void;
  onSetWaypoint: (wp: WaypointTarget | null) => void;
  onWarpToSystem: (targetSystemId: StarSystemId, viaGate: boolean) => void;
}

interface SystemBodyItem {
  id: string;
  name: string;
  kind: WaypointTarget['kind'];
  x: number;
  y: number;
  color: string;
  subtitle: string;
  details: string;
  hitRadius: number;
}

function hexNumToCss(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

export function renderNavigationMap(
  root: HTMLElement,
  system: StarSystemDef,
  profile: PlayerProfile,
  playerPos: { x: number; y: number; rot: number },
  liveStations: LiveStationPos[],
  activeWaypoint: WaypointTarget | null,
  nearbyWarpGate: boolean,
  uiState: NavigationMapState,
  cb: NavigationMapCallbacks
): void {
  const stats = computeShipStats(profile);
  const posMap = new Map(liveStations.map((s) => [s.id, s]));
  const worldSize = getSystemWorldSize(system);

  const playerSysStations = (profile.playerStations ?? []).filter((ps) => ps.systemId === system.id);

  // Build selectable bodies for the current star system
  const bodies: SystemBodyItem[] = [
    {
      id: system.warpGate.id,
      name: system.warpGate.name,
      kind: 'gate',
      x: system.warpGate.x,
      y: system.warpGate.y,
      color: '#e879f9',
      subtitle: 'Interstellar Warp Gate',
      details: `Linked Stars: ${system.warpGate.linkedSystems.map((id) => STAR_SYSTEMS[id].name).join(', ')}. Fly within 220m and press [E] or open Interstellar tab to jump free.`,
      hitRadius: 20,
    },
    ...system.planets.map((p) => {
      const tiers = getPlanetOrbitTiers(p);
      const slotSummary = tiers
        .map((t) => {
          const occ = getOrbitSlotOccupant(system, profile.playerStations ?? [], p.id, t.tier);
          const occText = occ
            ? occ.kind === 'player'
              ? `${occ.station.name} (YOURS)`
              : occ.station.name
            : 'Empty [Buildable]';
          return `${t.shortLabel}: ${occText}`;
        })
        .join(' • ');
      return {
        id: p.id,
        name: p.name,
        kind: 'planet' as const,
        x: p.x,
        y: p.y,
        color: hexNumToCss(p.atmosphereColor),
        subtitle: `${p.cityName} • ${FACTIONS[p.faction].name}`,
        details: `${p.subtitle}. Orbits (${slotSummary}). Press [O] to lock/cycle orbits, [B] in empty orbit to build, or [E] to land.`,
        hitRadius: 22,
      };
    }),
    ...playerSysStations.map((ps) => {
      const live = posMap.get(ps.id);
      const parent = ps.isDeepSpace ? undefined : system.planets.find((p) => p.id === ps.planetId);
      const fallbackR = parent ? getOrbitTierRadius(parent, ps.orbitTier) : 400;
      const fx = ps.isDeepSpace
        ? ps.x ?? system.spawnX
        : parent
          ? parent.x + Math.cos(ps.orbitAngle) * fallbackR
          : ps.x ?? system.starX;
      const fy = ps.isDeepSpace
        ? ps.y ?? system.spawnY
        : parent
          ? parent.y + Math.sin(ps.orbitAngle) * fallbackR
          : ps.y ?? system.starY;
      const lx = live?.x ?? fx;
      const ly = live?.y ?? fy;
      const modNames = (Object.keys(ps.modules) as StationModuleId[])
        .filter((m) => (ps.modules[m] ?? 0) > 0)
        .map((m) => `${STATION_MODULES[m].name} Lv${ps.modules[m]}`);
      const locText = ps.isDeepSpace
        ? `Deep Space (${Math.round(lx)}, ${Math.round(ly)})`
        : `${parent?.name ?? ''} (${ps.orbitTier.toUpperCase()} Orbit)`;
      return {
        id: ps.id,
        name: ps.name,
        kind: 'player_station' as const,
        x: lx,
        y: ly,
        color: '#4ade80',
        subtitle: `Player Modular Base • ${locText}`,
        details: `Modules: ${modNames.join(', ') || 'Core'}. Pending Profits: ${ps.pendingCredits} CR • Operating Fund: ${ps.operatingFund ?? 0} CR. Dock [E] to manage stock, orders, foundry & defense.`,
        hitRadius: 18,
      };
    }),
    ...system.stations.map((s) => {
      const live = posMap.get(s.id);
      return {
        id: s.id,
        name: s.name,
        kind: (s.kind === 'moon' ? 'moon' : 'station') as WaypointTarget['kind'],
        x: live?.x ?? s.x,
        y: live?.y ?? s.y,
        color: s.kind === 'moon' ? '#fbbf24' : '#2dd4bf',
        subtitle: `${s.kind === 'moon' ? 'Lunar Base' : 'Orbital Station'} • ${FACTIONS[s.faction].name}`,
        details: `${s.subtitle}. Services: ${s.services.join(', ')}.`,
        hitRadius: 16,
      };
    }),
    ...system.asteroidBelts.map((b) => {
      const live = posMap.get(b.id);
      return {
        id: b.id,
        name: b.name,
        kind: 'belt' as const,
        x: live?.x ?? b.x,
        y: live?.y ?? b.y,
        color: b.richness === 'crystal' ? '#38bdf8' : b.richness === 'gold' ? '#fbbf24' : b.richness === 'magma' ? '#fb7185' : '#94a3b8',
        subtitle: `Asteroid Belt (${b.richness.toUpperCase()} yield)`,
        details: `Rich mining field with ~${b.count} asteroids. Use Mining Laser [Shift / Right-Click] or primary weapons to extract cargo.`,
        hitRadius: 18,
      };
    }),
    {
      id: `star_${system.id}`,
      name: system.name,
      kind: 'star',
      x: system.starX,
      y: system.starY,
      color: system.starHex,
      subtitle: `${system.spectralClass} (${system.distanceLy})`,
      details: `${system.description} Caution: Intense stellar corona around core.`,
      hitRadius: 22,
    },
  ];

  const selectedBody = bodies.find((b) => b.id === uiState.selectedBodyId) ?? bodies[0];
  const selectedSys = STAR_SYSTEMS[uiState.selectedSystemId] ?? system;

  const warpStatusBadge = nearbyWarpGate
    ? `<span class="stat-pill" style="color:#e879f9; border-color:#e879f9;">GATE LINKED</span>`
    : stats.hasWarpDrive
      ? `<span class="stat-pill" style="color:#5eead4; border-color:#2dd4bf;">WARP DRIVE READY</span>`
      : `<span class="stat-pill" style="color:#94a3b8;">SUBLIGHT ONLY</span>`;

  root.innerHTML = `
    <div class="pixel-box modal-shell map-shell">
      <div class="modal-header">
        <div class="modal-title-group">
          <h2>NAVIGATION &amp; STELLAR CHART</h2>
          <div class="modal-subtitle">
            Sector: <strong style="color:${system.starHex}">${system.name.toUpperCase()}</strong> (${system.spectralClass}) &bull; ${system.distanceLy} from Sol
          </div>
        </div>
        <div class="modal-stats-strip">
          ${warpStatusBadge}
          <span class="stat-pill" style="color:#4ade80;">FUEL ${Math.round(profile.fuel)}/${profile.maxFuel}</span>
          <span class="stat-pill" style="color:#fbbf24;">${profile.credits} CR</span>
          <button id="btn-close-map" class="pixel-btn danger">CLOSE [ESC / N]</button>
        </div>
      </div>
      <div class="modal-tabs">
        <button class="tab-btn ${uiState.tab === 'system' ? 'active' : ''}" data-tab="system">SYSTEM MAP (INTERPLANETARY)</button>
        <button class="tab-btn ${uiState.tab === 'interstellar' ? 'active' : ''}" data-tab="interstellar">INTERSTELLAR MAP (${STAR_SYSTEM_LIST.length} STARS)</button>
      </div>
      <div class="modal-body" id="map-body"></div>
    </div>
  `;

  root.querySelector('#btn-close-map')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onClose();
  });

  root.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      const tab = (btn as HTMLElement).dataset.tab as 'system' | 'interstellar';
      cb.onSwitchTab(tab);
    });
  });

  const body = root.querySelector('#map-body') as HTMLElement;

  if (uiState.tab === 'system') {
    const distToSelected = Math.round(Math.hypot(selectedBody.x - playerPos.x, selectedBody.y - playerPos.y));
    const isWaypoint = activeWaypoint?.id === selectedBody.id;

    body.innerHTML = `
      <div class="map-layout">
        <div class="map-canvas-wrap">
          <canvas id="system-map-canvas" class="map-canvas" width="640" height="440"></canvas>
          <div class="map-legend">
            <span class="legend-chip"><span class="legend-dot" style="background:${system.starHex}; border-radius:50%;"></span>Star</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#38bdf8; border-radius:50%;"></span>Planet</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#2dd4bf;"></span>Station</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#4ade80; border:1px solid #fff;"></span>Your Base</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#fbbf24; transform:rotate(45deg);"></span>Moon</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#e879f9; border-radius:50%;"></span>Warp Gate</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#ffffff;"></span>Ship</span>
          </div>
        </div>
        <div class="map-sidebar">
          <div class="item-card equipped">
            <div class="item-head">
              <span style="color:${selectedBody.color}">${selectedBody.name}</span>
              <span class="tag cyan">${distToSelected}m</span>
            </div>
            <div style="font-size:10px; color:#fbbf24;">${selectedBody.subtitle}</div>
            <div class="item-desc">${selectedBody.details}</div>
            <div class="btn-row">
              <button id="btn-set-wp" class="pixel-btn ${isWaypoint ? 'gold' : 'primary'}">
                ${isWaypoint ? 'WAYPOINT ACTIVE' : 'SET WAYPOINT'}
              </button>
              ${activeWaypoint ? '<button id="btn-clear-wp" class="pixel-btn danger">CLEAR WP</button>' : ''}
              ${selectedBody.kind === 'gate' ? '<button id="btn-goto-interstellar" class="pixel-btn gold">INTERSTELLAR CHART</button>' : ''}
            </div>
          </div>

          <div class="item-card">
            <div class="item-head">
              <span>SECTOR DESTINATIONS</span>
              <span class="tag">${bodies.length - 1} TARGETS</span>
            </div>
            <div class="map-quick-list">
              ${bodies
                .filter((b) => b.kind !== 'star')
                .map(
                  (b) => `
                  <button class="pixel-btn map-quick-btn ${b.id === selectedBody.id ? 'selected' : ''}" data-bid="${b.id}">
                    ${b.kind === 'gate' ? '★ ' : b.kind === 'player_station' ? '◆ ' : ''}${b.name}
                  </button>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = body.querySelector('#system-map-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      drawSystemMapCanvas(canvas, system, bodies, playerPos, activeWaypoint, selectedBody.id, stats.scannerRange, worldSize);
      canvas.addEventListener('click', (ev) => {
        const rect = canvas.getBoundingClientRect();
        const cx = ((ev.clientX - rect.left) / rect.width) * canvas.width;
        const cy = ((ev.clientY - rect.top) / rect.height) * canvas.height;
        const { scale, offX, offY } = getSystemTransform(canvas.width, canvas.height, worldSize);
        let best: SystemBodyItem | null = null;
        let bestD = 28;
        for (const b of bodies) {
          const sx = offX + b.x * scale;
          const sy = offY + b.y * scale;
          const d = Math.hypot(cx - sx, cy - sy);
          if (d < bestD) {
            bestD = d;
            best = b;
          }
        }
        if (best) {
          cb.onClickSfx();
          cb.onSelectBody(best.id);
        }
      });
    }

    body.querySelector('#btn-set-wp')?.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onSetWaypoint({
        id: selectedBody.id,
        systemId: system.id,
        name: selectedBody.name,
        kind: selectedBody.kind,
        x: selectedBody.x,
        y: selectedBody.y,
        color: selectedBody.color,
      });
    });

    body.querySelector('#btn-clear-wp')?.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onSetWaypoint(null);
    });

    body.querySelector('#btn-goto-interstellar')?.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onSwitchTab('interstellar');
    });

    body.querySelectorAll('.map-quick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        cb.onClickSfx();
        cb.onSelectBody((btn as HTMLElement).dataset.bid!);
      });
    });
  } else {
    // Interstellar Map Tab
    const isCurrentSys = selectedSys.id === system.id;
    const isGateLinked = system.warpGate.linkedSystems.includes(selectedSys.id);
    const canGateJump = !isCurrentSys && nearbyWarpGate && isGateLinked;
    const reserveFuel = profile.autoRefuel !== false ? (profile.fuelHold ?? 0) * 25 : 0;
    const effectiveFuel = profile.fuel + reserveFuel;
    const canDriveJump = !isCurrentSys && stats.hasWarpDrive && effectiveFuel >= WARP_DRIVE_FUEL_COST;
    const canJump = canGateJump || canDriveJump;

    let bannerClass = 'warn';
    let bannerMsg = `Not in Warp Gate range and no Warp Drive fitted. Fly to <strong>${system.warpGate.name}</strong> or equip an <strong>Interstellar Warp Drive</strong> in a Shipyard.`;
    if (nearbyWarpGate) {
      bannerClass = 'ready';
      bannerMsg = `Docked to <strong>${system.warpGate.name}</strong>! Free gate jumps ready to: ${system.warpGate.linkedSystems.map((id) => STAR_SYSTEMS[id].name).join(', ')}.`;
    } else if (stats.hasWarpDrive) {
      bannerClass = effectiveFuel >= WARP_DRIVE_FUEL_COST ? 'ready' : 'warn';
      bannerMsg =
        profile.fuel >= WARP_DRIVE_FUEL_COST
          ? `<strong>Interstellar Warp Drive</strong> online! Jump to any charted star system from anywhere (${WARP_DRIVE_FUEL_COST} Fuel).`
          : effectiveFuel >= WARP_DRIVE_FUEL_COST
            ? `<strong>Interstellar Warp Drive</strong> ready via <strong>Fuel Hold Auto-Refuel</strong> (${profile.fuelHold} cell(s) in reserve).`
            : `<strong>Interstellar Warp Drive</strong> low on fuel (${Math.round(profile.fuel)}/${WARP_DRIVE_FUEL_COST} Fuel needed). Refuel or use a Warp Gate.`;
    }

    let jumpBtnLabel = 'WARP JUMP UNAVAILABLE';
    let jumpReason = '';
    if (isCurrentSys) {
      jumpBtnLabel = 'CURRENT STAR SYSTEM';
      jumpReason = 'Select another star system on the chart to plot a warp jump.';
    } else if (canGateJump) {
      jumpBtnLabel = `GATE JUMP TO ${selectedSys.name.toUpperCase()} (FREE)`;
      jumpReason = `Free hyperlane transit via ${system.warpGate.name}.`;
    } else if (canDriveJump) {
      jumpBtnLabel =
        profile.fuel >= WARP_DRIVE_FUEL_COST
          ? `WARP DRIVE JUMP (-${WARP_DRIVE_FUEL_COST} FUEL)`
          : `AUTO-REFUEL & WARP (-1 CELL)`;
      jumpReason =
        profile.fuel >= WARP_DRIVE_FUEL_COST
          ? `Direct interstellar jump via ship's Warp Drive.`
          : `Auto-refuels from Fuel Hold then jumps via ship's Warp Drive.`;
    } else if (nearbyWarpGate && !isGateLinked) {
      jumpBtnLabel = 'NO DIRECT GATE LINK';
      jumpReason = `${system.warpGate.name} only links to ${system.warpGate.linkedSystems.map((id) => STAR_SYSTEMS[id].name).join(' & ')}. Route via a linked star or equip a Warp Drive.`;
    } else if (stats.hasWarpDrive && effectiveFuel < WARP_DRIVE_FUEL_COST) {
      jumpBtnLabel = `NEED ${WARP_DRIVE_FUEL_COST} FUEL`;
      jumpReason = `Recycle Ore/Fuel Cells in Cargo [Tab], refuel at a station, or fly to the Warp Gate.`;
    } else {
      jumpBtnLabel = 'WARP LOCKED';
      jumpReason = 'Fly to Warp Gate or equip a Warp Drive in Shipyards.';
    }

    const fac = FACTIONS[selectedSys.faction];
    const gateWpActive = activeWaypoint?.id === system.warpGate.id;

    body.innerHTML = `
      <div class="map-layout">
        <div class="map-canvas-wrap">
          <canvas id="interstellar-map-canvas" class="map-canvas" width="640" height="440"></canvas>
          <div class="map-legend">
            <span class="legend-chip"><span class="legend-dot" style="background:#5eead4;"></span>Gate Hyperlane</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#ffffff; border:2px solid #2dd4bf;"></span>Current Star</span>
            <span class="legend-chip"><span class="legend-dot" style="background:#fbbf24;"></span>Selected Target</span>
            <span style="margin-left:auto; color:#94a3b8;">Click a star node to target</span>
          </div>
        </div>
        <div class="map-sidebar">
          <div class="map-status-banner ${bannerClass}">${bannerMsg}</div>

          <div class="item-card equipped">
            <div class="item-head">
              <span style="color:${selectedSys.starHex}">${selectedSys.name}</span>
              <span class="tag cyan">${selectedSys.distanceLy}</span>
            </div>
            <div style="font-size:10px; color:${fac.color};">${selectedSys.spectralClass} &bull; ${fac.name}</div>
            <div class="item-desc">${selectedSys.description}</div>
            <div style="font-size:10px; color:#cbd5e1; line-height:1.45; border-top:1px solid #243554; padding-top:6px;">
              <strong style="color:#7dd3fc;">Worlds:</strong> ${selectedSys.planets.map((p) => `${p.name} (${p.cityName})`).join(', ')}<br/>
              <strong style="color:#5eead4;">Stations:</strong> ${selectedSys.stations.map((s) => s.name).join(', ')}
            </div>
            <div style="font-size:10px; color:${canJump ? '#5eead4' : '#fda4af'};">${jumpReason}</div>
            <div class="btn-row">
              <button id="btn-engage-warp" class="pixel-btn ${canGateJump ? 'primary' : canDriveJump ? 'gold' : ''}" ${!canJump ? 'disabled' : ''}>
                ${jumpBtnLabel}
              </button>
              ${!nearbyWarpGate ? `<button id="btn-wp-gate" class="pixel-btn ${gateWpActive ? 'gold' : ''}">${gateWpActive ? 'GATE WAYPOINT SET' : 'WAYPOINT: WARP GATE'}</button>` : ''}
            </div>
          </div>

          <div class="item-card">
            <div class="item-head">
              <span>CHARTED STAR SYSTEMS</span>
              <span class="tag">${STAR_SYSTEM_LIST.length} STARS</span>
            </div>
            <div class="map-quick-list">
              ${STAR_SYSTEM_LIST.map((s) => {
                const linked = system.warpGate.linkedSystems.includes(s.id);
                return `
                  <button class="pixel-btn map-quick-btn ${s.id === selectedSys.id ? 'selected' : ''}" data-sid="${s.id}">
                    ${s.id === system.id ? '● ' : linked ? '⇄ ' : ''}${s.name}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = body.querySelector('#interstellar-map-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      drawInterstellarMapCanvas(canvas, system, selectedSys.id, nearbyWarpGate, stats.hasWarpDrive);
      canvas.addEventListener('click', (ev) => {
        const rect = canvas.getBoundingClientRect();
        const cx = ((ev.clientX - rect.left) / rect.width) * canvas.width;
        const cy = ((ev.clientY - rect.top) / rect.height) * canvas.height;
        let best: StarSystemDef | null = null;
        let bestD = 42;
        for (const s of STAR_SYSTEM_LIST) {
          const sx = s.chartX * canvas.width;
          const sy = s.chartY * canvas.height;
          const d = Math.hypot(cx - sx, cy - sy);
          if (d < bestD) {
            bestD = d;
            best = s;
          }
        }
        if (best) {
          cb.onClickSfx();
          cb.onSelectSystem(best.id);
        }
      });
    }

    body.querySelector('#btn-engage-warp')?.addEventListener('click', () => {
      if (!canJump) return;
      cb.onClickSfx();
      cb.onWarpToSystem(selectedSys.id, canGateJump);
    });

    body.querySelector('#btn-wp-gate')?.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onSetWaypoint({
        id: system.warpGate.id,
        systemId: system.id,
        name: system.warpGate.name,
        kind: 'gate',
        x: system.warpGate.x,
        y: system.warpGate.y,
        color: '#e879f9',
      });
    });

    body.querySelectorAll('.map-quick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        cb.onClickSfx();
        cb.onSelectSystem((btn as HTMLElement).dataset.sid as StarSystemId);
      });
    });
  }
}

function getSystemTransform(
  w: number,
  h: number,
  worldSize: number
): { scale: number; offX: number; offY: number; size: number } {
  const size = Math.min(w - 40, h - 24);
  const scale = size / worldSize;
  const offX = (w - size) / 2;
  const offY = (h - size) / 2;
  return { scale, offX, offY, size };
}

function drawSystemMapCanvas(
  canvas: HTMLCanvasElement,
  system: StarSystemDef,
  bodies: SystemBodyItem[],
  playerPos: { x: number; y: number; rot: number },
  activeWaypoint: WaypointTarget | null,
  selectedBodyId: string,
  scannerRange: number,
  worldSize: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#040712';
  ctx.fillRect(0, 0, w, h);

  const { scale, offX, offY, size } = getSystemTransform(w, h, worldSize);

  // Subtle background stars
  ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
  for (let i = 0; i < 65; i++) {
    const sx = (i * 197 + 31) % w;
    const sy = (i * 313 + 71) % h;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Sector boundary grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(offX, offY, size, size);
  for (let i = 1; i < 4; i++) {
    const gx = offX + (size * i) / 4;
    const gy = offY + (size * i) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, offY);
    ctx.lineTo(gx, offY + size);
    ctx.moveTo(offX, gy);
    ctx.lineTo(offX + size, gy);
    ctx.stroke();
  }

  const starCx = offX + system.starX * scale;
  const starCy = offY + system.starY * scale;

  // Main Asteroid Belt Ring (when present, e.g. Sol between Mars & Jupiter)
  if (system.asteroidBeltRingRadius) {
    const beltR = system.asteroidBeltRingRadius * scale;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 7;
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.arc(starCx, starCy, beltR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Planetary orbital rings around central star
  for (const p of system.planets) {
    const px = offX + p.x * scale;
    const py = offY + p.y * scale;
    const orbitR = Math.hypot(px - starCx, py - starCy);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(starCx, starCy, orbitR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Stellar orbital rings for deep-space player stations
  for (const b of bodies) {
    if (b.kind !== 'player_station' || !b.subtitle.includes('Deep Space')) continue;
    const bx = offX + b.x * scale;
    const by = offY + b.y * scale;
    const orbitR = Math.hypot(bx - starCx, by - starCy);
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.24)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(starCx, starCy, orbitR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Asteroid belt clusters (using live orbiting coordinates from bodies)
  for (const b of system.asteroidBelts) {
    const liveBody = bodies.find((item) => item.id === b.id);
    const bx = offX + (liveBody?.x ?? b.x) * scale;
    const by = offY + (liveBody?.y ?? b.y) * scale;
    const br = Math.max(8, b.radius * scale);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Central Star glow & core
  const starR = Math.max(7, system.starRadius * scale);
  const grad = ctx.createRadialGradient(starCx, starCy, 2, starCx, starCy, starR * 2.5);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, system.starHex);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(starCx, starCy, starR * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = system.starHex;
  ctx.beginPath();
  ctx.arc(starCx, starCy, starR, 0, Math.PI * 2);
  ctx.fill();

  const denseSystem = system.planets.length >= 6;

  // Planets + multi-orbit rings
  for (const p of system.planets) {
    const px = offX + p.x * scale;
    const py = offY + p.y * scale;
    const pr = Math.max(5.5, p.radiusPx * scale * 0.65);
    const col = hexNumToCss(p.atmosphereColor);
    const tiers = getPlanetOrbitTiers(p);

    // Draw Low, Mid, High orbit rings subtly
    tiers.forEach((t, idx) => {
      ctx.strokeStyle = col;
      ctx.globalAlpha = idx === 1 ? 0.30 : 0.16;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(pr + 4 + idx * 3, t.radius * scale), 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;

    // Saturn / Uranus rings on map
    if (p.hasRings) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.3);
      ctx.strokeStyle = p.id === 'saturn' ? '#fde68a' : '#99f6e4';
      ctx.lineWidth = p.id === 'saturn' ? 2 : 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 2.0, pr * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const shortPlanetName = p.name.replace(' (Terra Prime)', '').toUpperCase();
    const labelY = p.y < system.starY ? py - pr - 8 : py + pr + 13;
    drawMapLabel(ctx, shortPlanetName, px, labelY, '#f1f5f9', denseSystem ? 9 : 10);
  }

  // Stations, Player Bases & Moons
  for (const b of bodies) {
    if (b.kind !== 'station' && b.kind !== 'moon' && b.kind !== 'player_station') continue;
    const sx = offX + b.x * scale;
    const sy = offY + b.y * scale;
    ctx.fillStyle = b.color;
    if (b.kind === 'moon') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    } else if (b.kind === 'player_station') {
      ctx.fillRect(sx - 5, sy - 5, 10, 10);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx - 5, sy - 5, 10, 10);
    } else {
      ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
      ctx.strokeStyle = '#040712';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - 3.5, sy - 3.5, 7, 7);
    }

    const stDef = system.stations.find((s) => s.id === b.id);
    const isSelected = b.id === selectedBodyId;
    const showLabel =
      !denseSystem ||
      b.kind === 'player_station' ||
      !stDef?.orbitPlanetId ||
      isSelected;
    if (showLabel) {
      const parentPl = stDef?.orbitPlanetId ? system.planets.find((p) => p.id === stDef.orbitPlanetId) : undefined;
      const labelBelow = parentPl ? b.y >= parentPl.y : true;
      drawMapLabel(ctx, b.name, sx, labelBelow ? sy + 13 : sy - 9, b.color, 9);
    }
  }

  // Warp Gate
  {
    const gx = offX + system.warpGate.x * scale;
    const gy = offY + system.warpGate.y * scale;
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(gx, gy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    drawMapLabel(ctx, 'WARP GATE', gx, gy + 19, '#f0abfc', 9);
  }

  // Active Waypoint & vector line
  const plX = offX + playerPos.x * scale;
  const plY = offY + playerPos.y * scale;
  if (activeWaypoint && activeWaypoint.systemId === system.id) {
    const wx = offX + activeWaypoint.x * scale;
    const wy = offY + activeWaypoint.y * scale;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(plX, plY);
    ctx.lineTo(wx, wy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx - 11, wy - 11, 22, 22);
  }

  // Selected target brackets
  const sel = bodies.find((b) => b.id === selectedBodyId);
  if (sel) {
    const sx = offX + sel.x * scale;
    const sy = offY + sel.y * scale;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx - 13, sy - 13, 26, 26);
  }

  // Player scanner radius & ship chevron
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(plX, plY, scannerRange * scale, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(plX, plY);
  ctx.rotate(playerPos.rot);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#040712';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-6, -5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawInterstellarMapCanvas(
  canvas: HTMLCanvasElement,
  currentSystem: StarSystemDef,
  selectedSystemId: StarSystemId,
  nearbyWarpGate: boolean,
  hasWarpDrive: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#040712';
  ctx.fillRect(0, 0, w, h);

  // Subtle background starfield
  for (let i = 0; i < 110; i++) {
    const sx = (i * 173 + 19) % w;
    const sy = (i * 251 + 43) % h;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(94, 234, 212, 0.35)' : 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
  }

  // Sector coordinate grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
  ctx.lineWidth = 1;
  for (let gx = 64; gx < w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 55; gy < h; gy += 55) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Draw Warp Gate hyperlane edges (deduplicated)
  const drawnEdges = new Set<string>();
  for (const s of STAR_SYSTEM_LIST) {
    for (const targetId of s.warpGate.linkedSystems) {
      const key = [s.id, targetId].sort().join('__');
      if (drawnEdges.has(key)) continue;
      drawnEdges.add(key);
      const t = STAR_SYSTEMS[targetId];
      const touchesCurrent = s.id === currentSystem.id || t.id === currentSystem.id;

      ctx.save();
      if (touchesCurrent && nearbyWarpGate) {
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 3;
      } else if (touchesCurrent) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
      } else {
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
      }
      ctx.beginPath();
      ctx.moveTo(s.chartX * w, s.chartY * h);
      ctx.lineTo(t.chartX * w, t.chartY * h);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (hasWarpDrive && selectedSystemId !== currentSystem.id) {
    const sel = STAR_SYSTEMS[selectedSystemId];
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(currentSystem.chartX * w, currentSystem.chartY * h);
    ctx.lineTo(sel.chartX * w, sel.chartY * h);
    ctx.stroke();
    ctx.restore();
  }

  // Draw star nodes
  for (const s of STAR_SYSTEM_LIST) {
    const sx = s.chartX * w;
    const sy = s.chartY * h;
    const isCurrent = s.id === currentSystem.id;
    const isSelected = s.id === selectedSystemId;

    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, 28);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, s.starHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = s.starHex;
    ctx.beginPath();
    ctx.arc(sx, sy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx - 2, sy - 2, 3.5, 0, Math.PI * 2);
    ctx.fill();

    if (isCurrent) {
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 17, 0, Math.PI * 2);
      ctx.stroke();
      drawMapLabel(ctx, 'YOU ARE HERE', sx, sy - 23, '#5eead4');
    }

    if (isSelected) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 21, sy - 21, 42, 42);
    }

    drawMapLabel(ctx, s.name.toUpperCase(), sx, sy + 24, '#f8fafc');
    drawMapLabel(ctx, `${s.spectralClass.split(' ')[0]} • ${s.distanceLy}`, sx, sy + 36, '#94a3b8');
  }
}

function drawMapLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  fontPx = 10
): void {
  ctx.font = `bold ${fontPx}px Silkscreen, monospace`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#040712';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
