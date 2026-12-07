import { COMMODITIES, HULLS } from '../data';
import { PlayerProfile } from '../types';
import { getItemIconDataUrl } from './icons';

export interface FuelHoldUICallbacks {
  onClickSfx: () => void;
  onUseFuelHoldCell: () => void;
  onToggleAutoRefuel: () => void;
  onStoreFuelInHold: () => void;
  onUnloadFuelFromHold: () => void;
}

export function renderFuelHoldHtml(profile: PlayerProfile, compact = false): string {
  const hull = HULLS[profile.hullId] ?? HULLS.scout;
  const cap = hull.fuelHoldCap;
  const count = Math.max(0, Math.min(cap, Math.floor(profile.fuelHold ?? 0)));
  const auto = profile.autoRefuel !== false;
  const inCargo = profile.cargo.fuel ?? 0;
  const cellFuel = COMMODITIES.fuel.recyclableFuel ?? 25;
  const reserveFuel = count * cellFuel;
  const fuelIcon = getItemIconDataUrl('commodity', 'fuel', 0);

  const slotCells = Array.from({ length: cap }, (_, idx) => {
    const filled = idx < count;
    return `
      <div class="fuel-cell-slot ${filled ? 'filled' : 'empty'}" title="${filled ? `Fuel Cell (+${cellFuel} Fuel)` : 'Empty Fuel Hold Slot'}">
        ${filled ? `<img src="${fuelIcon}" alt="Fuel Cell" />` : '<span class="fuel-slot-dot"></span>'}
      </div>
    `;
  }).join('');

  const canUse = count > 0 && profile.fuel < profile.maxFuel;
  const canStore = inCargo > 0 && count < cap;
  const canUnload = count > 0;

  return `
    <div class="fuel-hold-box ${compact ? 'compact' : ''}">
      <div class="fuel-hold-head">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <strong style="color:#fbbf24;">FUEL HOLD</strong>
          <span class="tag gold">${count} / ${cap} CELLS</span>
          <span class="tag cyan">+${reserveFuel} RESERVE</span>
        </div>
        <button type="button" class="pixel-btn ${auto ? 'primary' : ''} btn-fh-auto" style="font-size:10px; padding:4px 8px;">
          AUTO-REFUEL: ${auto ? 'ON' : 'OFF'}
        </button>
      </div>
      <div class="fuel-hold-body">
        <div class="fuel-cell-slots">${slotCells}</div>
        <div class="btn-row" style="align-items:center;">
          <button type="button" class="pixel-btn primary btn-fh-use" style="font-size:10px; padding:5px 8px;" ${!canUse ? 'disabled' : ''}>
            REFUEL (+${cellFuel})
          </button>
          ${
            inCargo > 0 || !compact
              ? `<button type="button" class="pixel-btn btn-fh-store" style="font-size:10px; padding:5px 8px;" ${!canStore ? 'disabled' : ''} title="Move 1 Fuel Cell from Cargo Hold into Fuel Hold">
                   LOAD FROM CARGO (${inCargo})
                 </button>`
              : ''
          }
          <button type="button" class="pixel-btn btn-fh-unload" style="font-size:10px; padding:5px 8px;" ${!canUnload ? 'disabled' : ''} title="Move 1 Fuel Cell from Fuel Hold to Cargo Hold">
            TO CARGO
          </button>
        </div>
      </div>
      <div class="fuel-hold-note">
        Auto-refuels +${cellFuel} Fuel when tank drops to &le;25 or when jumping/boosting.
      </div>
    </div>
  `;
}

export function bindFuelHoldEvents(container: HTMLElement, cb: FuelHoldUICallbacks): void {
  container.querySelectorAll('.btn-fh-auto').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onToggleAutoRefuel();
    });
  });
  container.querySelectorAll('.btn-fh-use').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onUseFuelHoldCell();
    });
  });
  container.querySelectorAll('.btn-fh-store').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onStoreFuelInHold();
    });
  });
  container.querySelectorAll('.btn-fh-unload').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onUnloadFuelFromHold();
    });
  });
}
