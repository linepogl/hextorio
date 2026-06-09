import { type JsonObject, tryArray, tryBoolean, tryNumber, tryObject } from '../_';
import type { Ball, BallMove } from '../ball';
import type { EconomyManager, GraphicsManager, HexBoard, HexCell } from '../game';
import { Icons } from '../icons';
import type { TechnologyId } from '../technologies';
import { Factory, type FactoryType, Slot } from './_factory';

export class RouterFactory extends Factory {
	public override readonly type: FactoryType = 'router';
	public override readonly name = 'Router';
	public override readonly icon = Icons.router;
	public override readonly description = 'Routes balls to configurable directions';
	public override readonly absorbsBalls = false;
	public override readonly acceptsPushedBalls = true;
	public override readonly requiredTech: TechnologyId = 'router_lvl1';

	private static readonly UPGRADE_COSTS = [30, 800, 1000, 10000, 100000];
	private static readonly THROUGHPUTS = [1, 2, 3, 4, 5];
	private get throughput(): number {
		return RouterFactory.THROUGHPUTS[this.level - 1] ?? 1;
	}

	private slots: Array<Slot> = [];
	public constructor(cell: HexCell) {
		super(cell);
		this.ensureSlots();
	}

	public override getSlots(): Iterable<Slot> {
		return this.slots;
	}
	public override getPushSlots(_ball: Ball): Iterable<Slot> {
		return this.slots;
	}
	public override getPullSlots(): Iterable<Slot> {
		return this.slots;
	}
	public override ensureSlots() {
		while (this.slots.length < this.throughput) this.slots.push(new Slot(this));
		while (this.slots.length > this.throughput) this.slots.pop();
	}

	public override *calculateMoves(board: HexBoard): Iterable<BallMove> {
		for (const slot of this.slots) {
			if (null === slot.ball) continue;
			for (let direction = 0; direction < 6; direction++) {
				if (!this.activeDirections[direction]) continue;
				const pushCell = board.getNeighborCell(this.cell, direction);
				if (null === pushCell) continue;
				for (const pushSlot of pushCell.factory.getPushSlots(slot.ball)) {
					yield {
						type: 'push',
						ball: slot.ball,
						from: slot,
						to: pushSlot,
						priority: 0,
					};
				}
			}
		}
	}

	public override get upgradeCost(): number {
		return RouterFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += RouterFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	private nextDirection: number = 5; // 0-5, tracks which direction to output to next
	private ballDirection: number = 5; // Direction for the last ball pushed
	public activeDirections: boolean[] = [true, true, true, true, true, true]; // All directions active by default

	public override hasBallToPush(balls: Ball[]): boolean {
		return balls.some(ball => !(ball as any).pulledThisTick);
	}

	public override getIncomingCapacity(balls: Ball[], _cellId: string): number {
		return balls.length === 0 ? 1 : 0;
	}

	public getBallDirection(): number {
		return this.ballDirection;
	}

	public toggleDirection(direction: number, graphics: GraphicsManager): void {
		this.activeDirections[direction] = !this.activeDirections[direction];
		graphics.renderSimulationOverlay();
	}

	public override canAcceptBall(balls: Ball[], _movingBall: Ball, _cellId: string): boolean {
		return balls.length === 0;
	}

	// public override tick(_cellId: string, _economy: EconomyManager) {
	// 	// Process each ball through the router to the next active direction
	// 	for (const ball of this.balls) {
	// 		this.ballDirection = this.nextDirection;
	//
	// 		ball.sourceId = null;
	// 		this.nextTickBalls.push(ball);
	//
	// 		// Move to next active direction
	// 		for (let i = 0; i < 6; i++) {
	// 			this.nextDirection = (this.nextDirection - 1 + 6) % 6;
	// 			if (this.activeDirections[this.nextDirection]) {
	// 				break; // Found an active direction
	// 			}
	// 		}
	// 	}
	//
	// 	return { updatedNextTickBalls: this.nextTickBalls };
	// }

	public override renderVisualOverlay(graphics: GraphicsManager): void {
		graphics.renderCellIcon(`cell_icon_${this.id}`, this.cell, this.icon);
		for (const orientation of [0, 1, 2, 3, 4, 5]) {
			if (this.activeDirections[orientation]) {
				graphics.renderCellPushOrientationArrow(`cell_push_arrow_${orientation}_${this.id}`, this.cell, orientation);
			} else {
				document.getElementById(`cell_push_arrow_${orientation}_${this.id}`)?.remove();
			}
		}
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_icon_${this.id}`)?.remove();
		for (const orientation of [0, 1, 2, 3, 4, 5]) {
			document.getElementById(`cell_push_arrow_${orientation}_${this.id}`)?.remove();
		}
	}

	public override getMenuHTML(economy: EconomyManager, graphics: GraphicsManager): string {
		const angles = [-Math.PI / 3, (-Math.PI * 2) / 3, Math.PI, (Math.PI * 2) / 3, Math.PI / 3, 0];
		const directionOrder = [2, 1, 3, 0, 4, 5];
		const directionButtons = directionOrder
			.map(dir => {
				const angle = angles[dir];
				const isActive = this.activeDirections[dir];
				const btnClass = isActive ? 'router-dir-btn-active' : 'router-dir-btn-inactive';

				// Create a hex wireframe with a triangle inside pointing in the direction
				const hexSize = 16;
				const hexPoints = [];
				for (let i = 0; i < 6; i++) {
					const hexAngle = (i * 60 + 30) * (Math.PI / 180); // Rotate 30 degrees to match cell orientation
					hexPoints.push(`${hexSize * Math.cos(hexAngle)},${hexSize * Math.sin(hexAngle)}`);
				}

				const triangleSize = 2.5;
				const triangleOffset = 8;
				const offsetX = triangleOffset * Math.cos(angle);
				const offsetY = triangleOffset * Math.sin(angle);

				const p1X = offsetX + triangleSize * Math.cos(angle);
				const p1Y = offsetY + triangleSize * Math.sin(angle);
				const p2X = offsetX + triangleSize * Math.cos(angle + (Math.PI * 2) / 3);
				const p2Y = offsetY + triangleSize * Math.sin(angle + (Math.PI * 2) / 3);
				const p3X = offsetX + triangleSize * Math.cos(angle - (Math.PI * 2) / 3);
				const p3Y = offsetY + triangleSize * Math.sin(angle - (Math.PI * 2) / 3);

				const svg = `<svg width="32" height="32" viewBox="-16 -16 32 32" style="display: block;">
          <polygon points="${hexPoints.join(' ')}" fill="none" stroke="currentColor" stroke-width="1" />
          <polygon points="${p1X},${p1Y} ${p2X},${p2Y} ${p3X},${p3Y}" fill="currentColor" />
        </svg>`;

				return `<button onclick="event.stopPropagation();window.gameBoard.selectedCell.factory.toggleDirection(${dir}, window.gameBoard)" class="router-dir-btn ${btnClass}">${svg}</button>`;
			})
			.join('');

		return `
            <div class="factory-menu-title">${this.icon} Router</div>
            <div class="tray-divider"></div>
            <div class="router-directions-grid">
              ${directionButtons}
            </div>
            <div class="spacer-right"></div>
            ${graphics.getFactoryDemolishButtonHTML(economy, this)}
        `;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			nextDirection: this.nextDirection,
			ballDirection: this.ballDirection,
			activeDirections: this.activeDirections,

			slots: this.slots.map(slot => slot.serialize()),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.nextDirection = tryNumber(data.nextDirection) ?? 5;
		this.ballDirection = tryNumber(data.ballDirection) ?? 5;
		const a = (tryArray(data.activeDirections) ?? []).map(dir => tryBoolean(dir) ?? true);
		this.activeDirections = [a[0] ?? true, a[1] ?? true, a[2] ?? true, a[3] ?? true, a[4] ?? true, a[5] ?? true];

		const slotsData = tryArray(data.slots) ?? [];
		for (let i = 0; i < this.slots.length; i++) this.slots[i].load(tryObject(slotsData[i]) ?? {});
	}
}
