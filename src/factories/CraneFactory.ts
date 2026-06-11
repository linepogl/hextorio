import type { JsonObject } from '../_';
import type { Ball, BallMove } from '../ball';
import type { Economy } from '../economy';
import type { Graphics } from '../graphics';
import type { HexBoard } from '../hexBoard';
import type { HexCell } from '../hexCell';
import type { TechnologyId } from '../technologies';
import type { FactoryType } from './_factory';
import { tryArray, tryNumber, tryObject } from '../_';
import { playRotateSound } from '../ambientMusic';
import { Icons } from '../icons';
import { Factory, Slot } from './_factory';

export class CraneFactory extends Factory {
	public override readonly type: FactoryType = 'crane';
	public override readonly name = 'Crane';
	public override readonly icon = Icons.crane;
	public override readonly description = 'Pulls balls from one direction and pushes in another';
	public override readonly absorbsBalls = false;
	public override readonly requiredTech: TechnologyId = 'crane_lvl1';

	public pullOrientation: number = 2;
	public pushOrientation: number = 5;
	private slots: Array<Slot> = [];

	public constructor(cell: HexCell) {
		super(cell);
		this.ensureSlots();
	}

	private static readonly UPGRADE_COSTS = [20, 500, 1000, 10000, 100000];
	private static readonly THROUGHPUTS = [1, 2, 3, 4, 5];
	private get throughput(): number {
		return CraneFactory.THROUGHPUTS[this.level - 1] ?? 1;
	}

	public override getSlots(): Iterable<Slot> {
		return this.slots;
	}
	public override *getPullSlots(): Iterable<Slot> {
		// none
	}
	public override *getPushSlots(_ball: Ball): Iterable<Slot> {
		// none
	}
	public override ensureSlots() {
		while (this.slots.length < this.throughput) this.slots.push(new Slot(this, true));
		while (this.slots.length > this.throughput) this.slots.pop();
	}

	public override *calculateMoves(board: HexBoard): Iterable<BallMove> {
		const pullCell = board.getNeighborCell(this.cell, this.pullOrientation);
		if (null !== pullCell) {
			for (const pullSlot of pullCell.factory.getPullSlots()) {
				if (null === pullSlot.ball) continue;
				for (const slot of this.slots) {
					yield {
						type: 'pull',
						ball: pullSlot.ball,
						from: pullSlot,
						to: slot,
						priority: 0,
						conditionOn: null,
					};
				}
			}
		}

		const pushCell = board.getNeighborCell(this.cell, this.pushOrientation);
		if (null !== pushCell) {
			for (const slot of this.slots) {
				if (null === slot.ball) continue;
				for (const pushSlot of pushCell.factory.getPushSlots(slot.ball)) {
					yield {
						type: 'push',
						ball: slot.ball,
						from: slot,
						to: pushSlot,
						priority: 0,
						conditionOn: null,
					};
				}
			}
		}
	}

	public override get upgradeCost(): number {
		return CraneFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += CraneFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	getPullOrientation(): number {
		return this.pullOrientation;
	}

	public rotatePullOrientation(direction: number, cell: HexCell, graphics: Graphics): void {
		this.pullOrientation = (this.pullOrientation + direction + 6) % 6;
		graphics.refreshCellVisualState(cell);
		graphics.renderSimulationOverlay();
		playRotateSound();
	}

	// public override tick(_cellId: string, _economy: Economy) {
	// 	return { updatedNextTickBalls: this.nextTickBalls };
	// }

	public override renderVisualOverlay(graphics: Graphics): void {
		graphics.renderCellPullOrientationArrow(`cell_pull_arrow_${this.id}`, this.cell, this.pullOrientation);
		graphics.renderCellPushOrientationArrow(`cell_push_arrow_${this.id}`, this.cell, this.pushOrientation);
		graphics.renderCellStars(`cell_stars_${this.id}`, this.cell, this.level);
		graphics.renderCellIcon(`cell_icon_${this.id}`, this.cell, this.icon);
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_pull_arrow_${this.id}`)?.remove();
		document.getElementById(`cell_push_arrow_${this.id}`)?.remove();
		document.getElementById(`cell_icon_${this.id}`)?.remove();
		document.getElementById(`cell_stars_${this.id}`)?.remove();
	}

	public override getMenuHTML(economy: Economy, graphics: Graphics): string {
		const requiredTech = `crane_lvl${this.level + 1}` as TechnologyId;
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
                ${this.icon} Crane ${levelMarkup}
            </div>
            <div class="tray-divider"></div>
            <button onclick="event.stopPropagation();window.game.selectedCell.rotateStructure(1,window.game.graphics)" class="tray-action-btn btn-utility-rotate">${Icons.rotateLeft}</button>
            <button onclick="event.stopPropagation();window.game.selectedCell.rotateStructure(-1,window.game.graphics)" class="tray-action-btn btn-utility-rotate">${Icons.rotateRight}</button>
            <div style="color: #88c0d0; font-size: 12px; margin: 12px 0 8px 0;">Pull Direction</div>
            <button onclick="event.stopPropagation();window.game.selectedCell.factory.rotatePullOrientation(1, window.game.selectedCell, window.game)" class="tray-action-btn btn-utility-rotate">${Icons.rotateLeft}</button>
            <button onclick="event.stopPropagation();window.game.selectedCell.factory.rotatePullOrientation(-1, window.game.selectedCell, window.game)" class="tray-action-btn btn-utility-rotate">${Icons.rotateRight}</button>
            <div style="color: #88c0d0; font-size: 12px; margin: 12px 0 8px 0;">${s}</div>
            <div class="spacer-right"></div>
            ${graphics.getFactoryDemolishButtonHTML(economy, this)}
        `;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			pullOrientation: this.pullOrientation,
			pushOrientation: this.pushOrientation,
			slots: this.slots.map(slot => slot.serialize()),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.pullOrientation = tryNumber(data?.pullOrientation) ?? 2;
		this.pushOrientation = tryNumber(data?.pushOrientation) ?? 5;

		const slotsData = tryArray(data.slots) ?? [];
		for (let i = 0; i < this.slots.length; i++) this.slots[i].load(tryObject(slotsData[i]) ?? {});
	}
}
