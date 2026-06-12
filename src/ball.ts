import type { JsonObject } from './_';
import type { Economy } from './economy';
import type { Slot } from './factories/_factory';
import type { Graphics } from './graphics';
import { tryNumber } from './_';
import { playManualIncinerationSound } from './ambientMusic';
import { Icons } from './icons';

export type BallId = string;
let nextBallIdCounter: number = 0;
export function nextBallId(): BallId {
	nextBallIdCounter++;
	return `B${nextBallIdCounter.toString(16).toUpperCase().padStart(8, '0')}`;
}
export type BallLevel = number;

export class Ball {
	public move: BallMove | null = null;
	public moves: Array<BallMove> = [];

	public readonly id: BallId;
	constructor(
		public readonly level: BallLevel,
		public slot: Slot,
	) {
		this.id = nextBallId();
	}

	public get energyYield(): number {
		return Math.floor(1.5 * (this.level ** 2));
	}

	public get knowledgeYield(): number {
		return Math.floor(1.5 * (this.level ** 2));
	}

	public burn(): void {
		const ballElement = document.getElementById(`ball_${this.id}`) as SVGCircleElement | null;
		if (ballElement) {
			ballElement.classList.add('anim-incinerate');
			setTimeout(() => ballElement.remove(), 500);
		}
	}

	public incinerateManually(economy: Economy, graphics: Graphics): void {
		if (this.slot.ball !== this) {
			console.log(`Ball ${this.id} (${JSON.stringify(this.move?.type)}) was clicked but no longer exists in the simulation`);
			return;
		} // Check if the ball still exists to prevent double-clicking
		// Instantly delete the clicked ball from the active simulation inventory array
		this.slot.ball = null;

		const circleElement = document.getElementById(`ball_${this.id}`) as SVGCircleElement | null;
		if (null === circleElement) return;

		// Calculate yield matching the Incinerator equations (10^level)
		const directClickYield = 10 ** this.level;
		economy.addEnergy(directClickYield);
		graphics.refreshEconomyHUD();

		// Create an explosive, manual visual pop effect in place before stripping the node
		circleElement.classList.add('anim-incinerate');
		circleElement.style.transformOrigin = `${circleElement.getAttribute('cx')}px ${circleElement.getAttribute('cy')}px`;
		setTimeout(() => {
			circleElement.remove();
		}, 500);
		const currentCx = parseFloat(circleElement.getAttribute('cx') ?? '0');
		const currentCy = parseFloat(circleElement.getAttribute('cy') ?? '0');
		graphics.displayFloatingText(Icons.energy, directClickYield, currentCx, currentCy);

		this.slot.factory.manualReset();
		this.slot.factory.renderVisualOverlay(graphics);
		graphics.refreshMenu();

		// Play incineration sound effect
		playManualIncinerationSound();
	}

	public serialize(): JsonObject {
		return {
			level: this.level,
		};
	}

	public static deserialize(data: JsonObject, slot: Slot): Ball {
		return new Ball(tryNumber(data.level) ?? 0, slot);
	}
}

export type BallMoveType = 'push' | 'pull' | 'burn' | 'spawn' | 'react' | 'implode';
export interface BallMove {
	readonly type: BallMoveType;
	readonly ball: Ball;
	readonly from: null | Slot;
	readonly to: null | Slot;
	readonly priority: number;
	readonly conditionOn: null | Slot;
}
