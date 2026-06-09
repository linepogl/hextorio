import { type JsonObject, tryArray, tryNumber, tryObject } from '../_';
import type { Ball, BallMove } from '../ball';
import type { EconomyManager, GraphicsManager, HexBoard, HexCell } from '../game';
import { Icons } from '../icons';
import type { TechnologyId } from '../technologies';
import { Factory, type FactoryType, Slot } from './_factory';

export class BeltFactory extends Factory {
	public override readonly type: FactoryType = 'belt';
	public override readonly name = 'Belt';
	public override readonly icon = Icons.belt;
	public override readonly description = 'Moves balls in the direction it faces';
	public override readonly absorbsBalls = false;
	public override readonly acceptsPushedBalls = true;
	public override readonly requiredTech: TechnologyId = 'belt_lvl1';

	public pushOrientation: number = 5;

	private slots: Array<Slot> = [];
	public constructor(cell: HexCell) {
		super(cell);
		this.ensureSlots();
	}

	private static readonly UPGRADE_COSTS = [10, 200, 1000, 5000, 25000];
	private static readonly THROUGHPUTS = [1, 2, 3, 4, 5];
	private get throughput(): number {
		return BeltFactory.THROUGHPUTS[this.level - 1] ?? 1;
	}

	public override ensureSlots() {
		while (this.slots.length < this.throughput) this.slots.push(new Slot(this));
		while (this.slots.length > this.throughput) this.slots.pop();
	}
	public override getSlots(): Iterable<Slot> {
		return this.slots;
	}
	public override getPullSlots(): Iterable<Slot> {
		return this.slots;
	}
	public override getPushSlots(_ball: Ball): Iterable<Slot> {
		return this.slots;
	}
	public override *calculateMoves(board: HexBoard): Iterable<BallMove> {
		const pushCell = board.getNeighborCell(this.cell, this.pushOrientation);
		if (null !== pushCell) {
			for (const slot of this.slots) {
				const ball = slot.ball;
				if (null === ball) continue;
				for (const pushSlot of pushCell.factory.getPushSlots(ball)) {
					yield {
						type: 'push',
						ball: ball,
						from: slot,
						to: pushSlot,
						priority: 0,
					};
				}
			}
		}
	}

	public override hasBallToPush(balls: Ball[]): boolean {
		return balls.some(ball => !(ball as any).pulledThisTick);
	}
	public override getIncomingCapacity(balls: Ball[], _cellId: string): number {
		return Math.max(0, this.level - balls.length);
	}
	public override canAcceptBall(balls: Ball[], _movingBall: Ball, _cellId: string): boolean {
		return balls.length < this.level;
	}

	public override get upgradeCost(): number {
		return BeltFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += BeltFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	// public override tick(_cellId: string, _economy: EconomyManager) {
	// 	return { updatedNextTickBalls: this.nextTickBalls };
	// }

	public override renderVisualOverlay(graphics: GraphicsManager): void {
		graphics.renderCellPushOrientationArrow(`cell_push_arrow_${this.id}`, this.cell, this.pushOrientation);
		graphics.renderCellStars(`cell_stars_${this.id}`, this.cell, this.level);
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_push_arrow_${this.id}`)?.remove();
		document.getElementById(`cell_stars_${this.id}`)?.remove();
	}

	public override getMenuHTML(economy: EconomyManager, graphics: GraphicsManager): string {
		const requiredTech = `belt_lvl${this.level + 1}` as TechnologyId;
		const levelMarkup = graphics.getFactoryLevelHTML(economy, requiredTech, this, [
			{
				name: 'Capacity',
				before: `${this.level} balls`,
				after: `${this.level + 1} balls`,
			},
		]);
		let s = '';
		for (const slot of this.slots) {
			s += `${slot.id}: ${slot.ball?.id ?? '-'}, `;
		}

		return `
            <div class="factory-menu-title">
                ${this.icon} Belt ${levelMarkup}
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
			pushOrientation: this.pushOrientation,
			slots: this.slots.map(slot => slot.serialize()),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.pushOrientation = tryNumber(data.pushOrientation) ?? 5;

		const slotsData = tryArray(data.slots) ?? [];
		for (let i = 0; i < this.slots.length; i++) this.slots[i].load(tryObject(slotsData[i]) ?? {});
	}
}
