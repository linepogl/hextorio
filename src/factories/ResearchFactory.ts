import { type JsonObject, tryNumber, tryObject } from '../_';
import type { Ball, BallMove } from '../ball';
import type { EconomyManager, GraphicsManager, HexBoard, HexCell } from '../game';
import { Icons } from '../icons';
import type { TechnologyId } from '../technologies';
import { Factory, type FactoryType, Slot } from './_factory';

export class ResearchFactory extends Factory {
	public override readonly type: FactoryType = 'research';
	public override readonly name = 'Research Center';
	public override readonly icon = Icons.research;
	public override readonly description = 'Researches balls to produce knowledge';
	public override readonly absorbsBalls = false;
	public override readonly acceptsPushedBalls = true;
	public override readonly requiredTech: TechnologyId = 'research_center_lvl1';

	private slot: Slot = new Slot(this);
	private evictedSlot: Slot = new Slot(this);
	private researchTimer: number = 0;
	public justResearched: Ball | null = null;

	private static readonly UPGRADE_COSTS = [20, 200, 1000, 10000, 25000];
	private static readonly RESEARCH_DURATIONS: Record<number, number> = [0, 5, 4, 3, 2, 1];
	private get researchDuration(): number {
		return ResearchFactory.RESEARCH_DURATIONS[this.level] ?? 5;
	}

	public override *getSlots(): Iterable<Slot> {
		yield this.slot;
		yield this.evictedSlot;
	}
	public override *getPullSlots(): Iterable<Slot> {
		// empty
	}
	public override *getPushSlots(_ball: Ball): Iterable<Slot> {
		yield this.slot;
	}
	public override ensureSlots() {}

	public override *calculateMoves(_board: HexBoard): Iterable<BallMove> {
		if (null !== this.slot.ball) {
			if (this.researchTimer >= this.researchDuration) {
				yield {
					type: 'implode',
					ball: this.slot.ball,
					from: this.slot,
					to: this.evictedSlot,
					priority: 0,
				};
			}
		}
	}

	public override altTick(economy: EconomyManager, _graphics: GraphicsManager) {
		this.justResearched = null;
		if (null !== this.evictedSlot.ball) {
			this.justResearched = this.evictedSlot.ball;
			this.evictedSlot.ball = null;
			this.researchTimer = 0;
			economy.addKnowledge(this.justResearched.knowledgeYield);
		}
		if (null !== this.slot.ball) {
			this.researchTimer++;
		}
	}
	public override manualReset(): void {
		if (null === this.slot.ball) {
			this.researchTimer = 0;
		}
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += ResearchFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	public override get upgradeCost(): number {
		return ResearchFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override hasBallToPush(): boolean {
		return false;
	}

	public override getIncomingCapacity(balls: Ball[], _cellId: string): number {
		return balls.length >= 1 ? 0 : 1;
	}

	public override canAcceptBall(balls: Ball[], _movingBall: Ball, _cellId: string): boolean {
		return balls.length === 0;
	}

	public override renderVisualOverlay(graphics: GraphicsManager): void {
		graphics.renderCellIcon(`cell_icon_${this.id}`, this.cell, this.icon);
		graphics.renderCellStars(`cell_stars_${this.id}`, this.cell, this.level);
		graphics.renderCellProgressRing(`cell_progress_ring_${this.id}`, this.cell, this.researchTimer, this.researchDuration);

		if (this.justResearched || this.researchTimer === 0) {
			document.getElementById(`cell_progress_ring_${this.id}`)?.remove();
		}
		if (this.researchTimer > 0) {
			graphics.renderCellProgressRing(`cell_progress_ring_${this.id}`, this.cell, this.researchTimer, this.researchDuration);
		}

		if (this.justResearched) {
			this.justResearched.burn();
			graphics.displayIncinerationAnimation(this.cell.x, this.cell.y, this.justResearched.level);
			graphics.displayFloatingText(Icons.knowledge, this.justResearched.knowledgeYield, this.cell.x, this.cell.y);
		}
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_icon_${this.id}`)?.remove();
		document.getElementById(`cell_stars_${this.id}`)?.remove();
		document.getElementById(`cell_progress_ring_${this.id}`)?.remove();
	}

	public override getMenuHTML(economy: EconomyManager, graphics: GraphicsManager): string {
		const requiredTech = `research_center_lvl${this.level + 1}` as TechnologyId;
		const levelMarkup = graphics.getFactoryLevelHTML(economy, requiredTech, this, [
			{
				name: 'Speed',
				before: `${ResearchFactory.RESEARCH_DURATIONS[this.level]} ticks`,
				after: `${ResearchFactory.RESEARCH_DURATIONS[this.level + 1]} ticks`,
			},
		]);

		let s = `timer:${this.researchTimer} `;
		for (const slot of this.getSlots()) {
			s += `${slot.id}: ${slot.ball?.id ?? '-'}, `;
		}
		return `
            <div class="factory-menu-title">
                ${this.icon} Research Center ${levelMarkup}
            </div>
            <div style="color: #88c0d0; font-size: 12px; margin: 12px 0 8px 0;">${s}</div>
            <div class="spacer-right"></div>
            ${graphics.getFactoryDemolishButtonHTML(economy, this)}
        `;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			researchTimer: this.researchTimer,
			slot: this.slot.serialize(),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.researchTimer = tryNumber(data?.researchTimer) ?? 0;
		this.slot.load(tryObject(data.slot) ?? {});
	}
}
