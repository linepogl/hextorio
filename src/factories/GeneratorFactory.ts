import { type JsonObject, tryNumber, tryObject } from '../_';
import { Ball, type BallMove } from '../ball';
import type { EconomyManager, GraphicsManager, HexBoard, HexCell } from '../game';
import { Icons } from '../icons';
import type { TechnologyId } from '../technologies';
import { Factory, type FactoryType, Slot } from './_factory';

export class GeneratorFactory extends Factory {
	public override readonly type: FactoryType = 'generator';
	public override readonly name = 'Generator';
	public override readonly icon = Icons.generator;
	public override readonly description = 'Produces level 0 balls';
	public override readonly absorbsBalls = false;
	public override readonly acceptsPushedBalls = false;
	public override readonly requiredTech: TechnologyId = 'generator_lvl1';

	public pushOrientation: number = 5;
	private generationTimer: number = 0;

	private static readonly UPGRADE_COSTS = [50, 50, 100, 200, 400];
	private static readonly GENERATION_DURATIONS = [5, 4, 3, 2, 1];
	private get generationDuration(): number {
		return GeneratorFactory.GENERATION_DURATIONS[this.level - 1] ?? 5;
	}

	private slot: Slot = new Slot(this);

	public override *getSlots(): Iterable<Slot> {
		yield this.slot;
	}
	public override *getPullSlots(): Iterable<Slot> {
		yield this.slot;
	}
	public override *getPushSlots(_ball: Ball): Iterable<Slot> {
		// none
	}
	public override ensureSlots() {}

	public *calculateMoves(_board: HexBoard): Iterable<BallMove> {
		if (this.generationTimer + 1 >= this.generationDuration) {
			// Always propose a new ball. If the slot is emptied, it will be spawned
			yield {
				type: 'spawn',
				ball: new Ball(0, this.slot),
				from: null,
				to: this.slot,
				priority: 0,
			};
		}
	}

	public override altTick(_economy: EconomyManager, _graphics: GraphicsManager) {
		if (null === this.slot.ball) {
			this.generationTimer++;
		} else {
			this.generationTimer = 0;
		}
	}

	public override hasBallToPush(balls: Ball[]): boolean {
		return balls.some(ball => !(ball as any).pulledThisTick);
	}
	public override getIncomingCapacity(_balls: Ball[], _cellId: string): number {
		return 0;
	}
	public override canAcceptBall(_balls: Ball[], _movingBall: Ball, _cellId: string): boolean {
		return false;
	}

	public override get upgradeCost(): number {
		return GeneratorFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += GeneratorFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	// public override tick(_cellId: string, _economy: EconomyManager) {
	// 	const requiredTicks = GeneratorFactory.GENERATION_DURATIONS[this.level - 1];
	//
	// 	if (this.nextTickBalls.length === 0) {
	// 		this.generationTimer += 1;
	//
	// 		if (this.generationTimer >= requiredTicks) {
	// 			this.nextTickBalls.push(new Ball(0));
	// 			this.generationTimer = 0;
	// 		}
	// 	} else {
	// 		this.generationTimer = 0;
	// 	}
	//
	// 	return { updatedNextTickBalls: this.nextTickBalls };
	// }

	/**
	 * EXTENDED OVERLAY DRAW ENGINE
	 * Renders both the centered loading bar AND the star level panel layers
	 */
	public override renderVisualOverlay(graphics: GraphicsManager): void {
		graphics.renderCellPushOrientationArrow(`cell_push_arrow_${this.id}`, this.cell, this.pushOrientation);
		graphics.renderCellStars(`cell_stars_${this.id}`, this.cell, this.level);
		graphics.renderCellIcon(`cell_icon_${this.id}`, this.cell, this.icon);

		if (this.slot.ball === null) {
			graphics.renderCellProgressRing(`cell_progress_${this.id}`, this.cell, this.generationTimer, this.generationDuration - 1);
		} else {
			document.getElementById(`cell_progress_${this.id}`)?.remove();
		}
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_progress_${this.id}`)?.remove();
		document.getElementById(`cell_icon_${this.id}`)?.remove();
		document.getElementById(`cell_stars_${this.id}`)?.remove();
		document.getElementById(`cell_push_arrow_${this.id}`)?.remove();
	}

	/**
	 * DYNAMIC GENERATOR CONTEXT INTERFACE
	 * Generates custom text feedback and displays the contextual Level-up actions
	 */
	public override getMenuHTML(economy: EconomyManager, graphics: GraphicsManager): string {
		const requiredTech = `generator_lvl${this.level + 1}` as TechnologyId;
		const currentSpeed = GeneratorFactory.GENERATION_DURATIONS[this.level - 1];
		const nextSpeed = GeneratorFactory.GENERATION_DURATIONS[this.level];
		const levelMarkup = graphics.getFactoryLevelHTML(economy, requiredTech, this, [
			{
				name: 'Speed',
				before: `${currentSpeed} ticks`,
				after: `${nextSpeed} ticks`,
			},
		]);

		let s = `timer: ${this.generationTimer} `;
		for (const slot of this.getSlots()) {
			s += `${slot.id}: ${slot.ball?.id ?? '-'}, `;
		}

		return `
            <div class="factory-menu-title">
                ${this.icon} Generator ${levelMarkup}
            </div>
            <div class="tray-divider"></div>
            <button onclick="event.stopPropagation();window.gameBoard.rotateStructure(1)" title="Rotate Left" class="tray-action-btn btn-utility-rotate">${Icons.rotateLeft}</button>
            <button onclick="event.stopPropagation();window.gameBoard.rotateStructure(-1)" title="Rotate Right" class="tray-action-btn btn-utility-rotate">${Icons.rotateRight}</button>
            <div style="color: #88c0d0; font-size: 12px; margin: 12px 0 8px 0;">${s}</div>
            <div class="spacer-right"></div>
            ${graphics.getFactoryDemolishButtonHTML(economy, this)}
        `;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			generationTimer: this.generationTimer,
			pushOrientation: this.pushOrientation,
			slot: this.slot.serialize(),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.generationTimer = tryNumber(data.generationTimer) ?? 0;
		this.pushOrientation = tryNumber(data.pushOrientation) ?? 5;
		this.slot.load(tryObject(data.slot) ?? {});
	}
}
