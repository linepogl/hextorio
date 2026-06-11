import type { JsonObject } from '../_';
import type { Ball, BallMove } from '../ball';
import type { Economy } from '../economy';
import type { Graphics } from '../graphics';
import type { HexBoard } from '../hexBoard';
import type { TechnologyId } from '../technologies';
import type { FactoryType } from './_factory';
import { tryNumber, tryObject } from '../_';
import { Icons } from '../icons';
import { Factory, Slot } from './_factory';

export class IncineratorFactory extends Factory {
	public override readonly type: FactoryType = 'incinerator';
	public override readonly name = 'Incinerator';
	public override readonly icon = Icons.incinerator;
	public override readonly description = 'Burns balls to produce energy';
	public override readonly absorbsBalls = false;
	public override readonly requiredTech: TechnologyId = 'incinerator_lvl1';

	private incinerationTimer: number = 0;
	private slot: Slot = new Slot(this, true);
	private evictedSlot: Slot = new Slot(this, false);
	private justBurned: Ball | null = null;

	private static readonly UPGRADE_COSTS = [50, 100, 1000, 10000, 25000];
	private static readonly INCINERATION_DURATIONS = [5, 4, 3, 2, 1];
	private get incinerationDuration(): number {
		return IncineratorFactory.INCINERATION_DURATIONS[this.level - 1] ?? 5;
	}

	public override *getSlots(): Iterable<Slot> {
		yield this.slot;
		yield this.evictedSlot;
	}
	public override *getPullSlots(): Iterable<Slot> {
		// none
	}
	public override *getPushSlots(_ball: Ball): Iterable<Slot> {
		yield this.slot;
	}
	public override ensureSlots() {}

	public override *calculateMoves(_board: HexBoard): Iterable<BallMove> {
		if (null !== this.slot.ball) {
			if (this.incinerationTimer >= this.incinerationDuration) {
				yield {
					type: 'burn',
					ball: this.slot.ball,
					from: this.slot,
					to: this.evictedSlot,
					priority: 0,
					conditionOn: null,
				};
			}
		}
	}

	public override get upgradeCost(): number {
		return IncineratorFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += IncineratorFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	public override tick(economy: Economy, _graphics: Graphics) {
		this.justBurned = null;
		if (null !== this.evictedSlot.ball) {
			this.justBurned = this.evictedSlot.ball;
			this.evictedSlot.ball = null;
			this.incinerationTimer = 0;
			economy.addEnergy(this.justBurned.energyYield);
		}
		if (null !== this.slot.ball) {
			this.incinerationTimer++;
		} else {
			this.incinerationTimer = 0;
		}
	}
	public override manualReset(): void {
		if (null === this.slot.ball) {
			this.incinerationTimer = 0;
		}
	}

	public override renderVisualOverlay(graphics: Graphics): void {
		graphics.renderCellIcon(`cell_icon_${this.id}`, this.cell, this.icon);
		graphics.renderCellStars(`cell_stars_${this.id}`, this.cell, this.level);

		if (this.justBurned || this.incinerationTimer === 0) {
			document.getElementById(`cell_progress_ring_${this.id}`)?.remove();
		}
		if (this.incinerationTimer > 0) {
			graphics.renderCellProgressRing(`cell_progress_ring_${this.id}`, this.cell, this.incinerationTimer, this.incinerationDuration);
		}

		if (this.justBurned) {
			this.justBurned.burn();
			graphics.displayIncinerationAnimation(this.cell.x, this.cell.y, this.justBurned.level);
			graphics.displayFloatingText(Icons.energy, this.justBurned.energyYield, this.cell.x, this.cell.y);
		}
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_icon_${this.id}`)?.remove();
		document.getElementById(`cell_stars_${this.id}`)?.remove();
		document.getElementById(`cell_progress_ring_${this.id}`)?.remove();
	}

	public override getMenuHTML(economy: Economy, graphics: Graphics): string {
		const currentTime = IncineratorFactory.INCINERATION_DURATIONS[this.level - 1];
		const nextTime = IncineratorFactory.INCINERATION_DURATIONS[this.level];
		const requiredTech = `incinerator_lvl${this.level + 1}` as TechnologyId;
		const levelMarkup = graphics.getFactoryLevelHTML(economy, requiredTech, this, [
			{
				name: 'Speed',
				before: `${currentTime} ticks`,
				after: `${nextTime} ticks`,
			},
		]);

		let s = `timer:${this.incinerationTimer} `;
		for (const slot of this.getSlots()) {
			s += `${slot.id}: ${slot.ball?.id ?? '-'}, `;
		}

		return `
            <div class="factory-menu-title">
                ${this.icon} Incinerator ${levelMarkup}
            </div>
            <div style="color: #88c0d0; font-size: 12px; margin: 12px 0 8px 0;">${s}</div>
            <div class="spacer-right"></div>
            ${graphics.getFactoryDemolishButtonHTML(economy, this)}
        `;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			incinerationTimer: this.incinerationTimer,
			slot: this.slot.serialize(),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.incinerationTimer = tryNumber(data?.incinerationTimer) ?? 0;
		this.slot.load(tryObject(data.slot) ?? {});
	}
}
