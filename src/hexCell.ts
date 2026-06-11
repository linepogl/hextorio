import type { Economy } from './economy';
import type { Factory, FactoryType } from './factories/_factory';
import type { Graphics } from './graphics';
import { playManualIncinerationSound, playRotateSound } from './ambientMusic';
import { isOrientable } from './factories/_factory';
import { EmptyFactory } from './factories/EmptyFactory';
import { Icons } from './icons';

export const HEX_SIZE = 45;
const CENTER_X = 400;
const CENTER_Y = 400;

export class HexCell {
	public readonly id: string;
	public readonly x: number;
	public readonly y: number;
	public factory: Factory;

	public constructor(
		public readonly q: number,
		public readonly r: number,
		public readonly cellLayout: 'playable' | 'half-cell' = 'playable',
	) {
		this.id = `hex_${this.q}_${this.r}`;
		this.x = HEX_SIZE * (Math.sqrt(3) * this.q + (Math.sqrt(3) / 2) * this.r) + CENTER_X;
		this.y = HEX_SIZE * ((3 / 2) * r) + CENTER_Y;
		this.factory = new EmptyFactory(this);
	}

	public incinerateBalls(economy: Economy, graphics: Graphics): void {
		let totalEnergy = 0;
		for (const slot of this.factory.getSlots()) {
			const ball = slot.ball;
			if (ball === null) continue;
			totalEnergy += 10 ** ball.level;
			slot.ball = null;
			graphics.cleanupBallVisuals(ball.id);
		}
		if (totalEnergy === 0) return;
		graphics.refreshCellVisualState(this);
		this.factory.renderVisualOverlay(graphics);
		graphics.displayFloatingText(Icons.energy, totalEnergy, this.x, this.y);
		economy.addEnergy(totalEnergy);
		graphics.refreshEconomyHUD();
		graphics.refreshMenu();
		playManualIncinerationSound();
	}

	public startConstruction(factoryType: FactoryType, economy: Economy, graphics: Graphics): void {
		if (this.factory.type !== 'empty') return;
		const factory = this.factory as EmptyFactory;
		factory.startConstruction(factoryType, economy, graphics);
	}

	public cancelConstruction(economy: Economy, graphics: Graphics): void {
		if (this.factory.type !== 'empty') return;
		const factory = this.factory as EmptyFactory;
		factory.cancelConstruction(this, economy, graphics);
	}

	public startDemolition(economy: Economy, graphics: Graphics): void {
		if (this.factory.type === 'empty') return;
		const originalFactory = this.factory;
		const emptyFactory = new EmptyFactory(this);
		this.factory = emptyFactory;
		emptyFactory.startDemolition(this, originalFactory, economy, graphics);
	}

	public rotateStructure(steps: number, graphics: Graphics): void {
		if (!isOrientable(this.factory)) return;
		this.factory.pushOrientation = (this.factory.pushOrientation + steps + 6) % 6;
		graphics.refreshCellVisualState(this);
		this.factory.renderVisualOverlay(graphics);
		graphics.refreshMenu();
		playRotateSound();
	}
}
