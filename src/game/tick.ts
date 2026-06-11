import type { Ball, BallId, BallMove } from '../ball';
import type { HexBoard } from '../game';

function tryBallMove(move: BallMove, initialBall: Ball, seen: Set<BallId> = new Set<BallId>()): boolean {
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
					success = tryBallMove(blockingBallMove, initialBall, nextSeen);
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

	return true;
}

export function tick(board: HexBoard): void {
	// 0. Reset all balls
	for (const cell of board.cells.values()) {
		for (const slot of cell.factory.getSlots()) {
			if (null === slot.ball) continue;
			slot.ball.move = null;
			slot.ball.moves = [];
		}
	}

	// 1. Find all possible moves
	const moves = [];
	for (const cell of board.cells.values()) {
		for (const move of cell.factory.calculateMoves(board)) {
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
			tryBallMove(move, move.ball);
		}
	}

	// 3. Apply moves
	for (const cell of board.cells.values()) {
		cell.factory.tick(board, board);
	}
}
