import type { JsonObject } from './_';
import type { Ball, BallId, BallMove } from './ball';
import type { Economy } from './economy';
import type { FactoryType } from './factories/_factory';
import type { Graphics } from './graphics';
import { tryArray, tryObject, tryString } from './_';
import { Factory } from './factories/_factory';
import { HEX_SIZE, HexCell } from './hexCell';

export class HexBoard {
	public readonly cells: Map<string, HexCell> = new Map();

	public constructor() {
		const N = 4;
		for (let q = -N * 2; q <= N * 2; q++) {
			for (let r = -N * 2; r <= N * 2; r++) {
				const x = q;
				const z = r;
				const y = -x - z;
				if (Math.abs(y) <= N && Math.abs(x) <= N && Math.abs(z) <= N) {
					if (this.isOuterTip(x, y, z)) continue;
					const sector = this.getHalfCellSector(q, r, x, y, z);
					this.cells.set(`hex_${q}_${r}`, new HexCell(q, r, sector !== -1 ? 'half-cell' : 'playable'));
				}
			}
		}
	}

	public serialize(): JsonObject {
		return {
			cells: Array.from(this.cells.entries()).map(([id, cell]) => ({
				id,
				factory: cell.factory.serialize(),
			})),
		};
	}

	public async load(data: JsonObject): Promise<void> {
		for (const cellData of (tryArray(data.cells) ?? []).map(tryObject)) {
			if (cellData === undefined) continue;
			const id = tryString(cellData.id);
			if (id === undefined) continue;
			const cell = this.cells.get(id);
			if (cell === undefined) continue;
			cell.factory = await Factory.deserialize(tryObject(cellData.factory) ?? {}, cell);
		}
	}

	public getFactoryCount(type: FactoryType): number {
		let count = 0;
		for (const cell of this.cells.values()) {
			if (cell.factory.type === type) count++;
		}
		return count;
	}

	public getNeighborCell(cell: HexCell, direction: number): HexCell | null {
		const { q, r } = this.getNeighborCoordinate(cell.q, cell.r, direction);
		return this.cells.get(`hex_${q}_${r}`) ?? null;
	}

	public tick(economy: Economy, graphics: Graphics): void {
		// 0. Reset all balls
		for (const cell of this.cells.values()) {
			for (const slot of cell.factory.getSlots()) {
				if (null === slot.ball) continue;
				slot.ball.move = null;
				slot.ball.moves = [];
			}
		}

		// 1. Find all possible moves
		const moves = [];
		for (const cell of this.cells.values()) {
			for (const move of cell.factory.calculateMoves(this)) {
				moves.push({
					...move,
					priority: Math.random(),
				});
			}
		}

		moves.sort((a, b) => b.priority - a.priority);
		for (const move of moves) {
			move.ball.moves.push(move);
		}

		// 2. Examine moves
		while (moves.length > 0) {
			const move = moves.pop();
			if (undefined === move) continue;
			if (move.ball.move === null) {
				this.tryMove(move, move.ball);
			}
		}

		// 3. Apply moves
		for (const cell of this.cells.values()) {
			cell.factory.tick(economy, graphics);
		}
	}

	private applyMove(move: BallMove): void {
		if (null !== move.from) {
			if (move.from.ball?.id === move.ball.id) {
				move.from.ball = null;
			}
		}
		if (null !== move.to) {
			move.to.ball = move.ball; // move or spawn ball
			move.ball.slot = move.to;
		}
		move.ball.move = move;

		if (move.batch !== undefined) {
			for (const move2 of move.batch) {
				this.applyMove(move2);
			}
		}
	}

	private tryMove(move: BallMove, initialBall: Ball, seen: Set<BallId> = new Set<BallId>()): boolean {
		const nextSeen = new Set([...seen, move.ball.id]);
		const blockingSlot = move.to ?? move.conditionOn;
		if (null !== blockingSlot) {
			const blockingBall = blockingSlot.ball;
			if (null !== blockingBall) {
				if (!seen.has(blockingBall.id)) {
					if (blockingBall.move !== null) {
						return false;
					} // the blocking ball has already moved.
					let success = false;
					for (const blockingBallMove of blockingBall.moves) {
						success = this.tryMove(blockingBallMove, initialBall, nextSeen);
						if (success) break;
					}
					if (!success) {
						return false;
					} // impossible to move the blocking ball
					if (blockingSlot.ball !== null && blockingSlot.ball.move !== null) {
						return false;
					} // some other ball has taken the slot!
				}
			}
		}

		this.applyMove(move);
		return true;
	}

	private isOuterTip(x: number, y: number, z: number): boolean {
		const profile = [Math.abs(x), Math.abs(y), Math.abs(z)].sort((a, b) => a - b);
		return profile[0] === 0 && profile[1] === 4 && profile[2] === 4;
	}

	private getHalfCellSector(q: number, r: number, x: number, y: number, z: number): number {
		const profile = [Math.abs(x), Math.abs(y), Math.abs(z)].sort((a, b) => a - b);
		if (profile[0] === 1 && profile[1] === 3 && profile[2] === 4) {
			const pixelX = HEX_SIZE * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
			const pixelY = HEX_SIZE * ((3 / 2) * r);
			let angle = Math.atan2(pixelY, pixelX);
			if (angle < 0) angle += Math.PI * 2;
			return Math.floor(angle / (Math.PI / 3));
		}
		return -1;
	}

	private getNeighborCoordinate(q: number, r: number, orientation: number): { q: number; r: number } {
		const neighbors = [
			{ dq: 1, dr: -1 },
			{ dq: 0, dr: -1 },
			{ dq: -1, dr: 0 },
			{ dq: -1, dr: 1 },
			{ dq: 0, dr: 1 },
			{ dq: 1, dr: 0 },
		];
		const offset = neighbors[orientation];
		return { q: q + offset.dq, r: r + offset.dr };
	}
}
