// factories/EmptyFactory.ts

import { type JsonObject, tryNumber, tryObject } from '../_';
import { playCancelConstructionSound, playConstructionSound, playDemolitionSound } from '../ambientMusic';
import type { Ball, BallMove } from '../ball';
import { type EconomyManager, type GraphicsManager, type HexBoard, HexCell } from '../game';
import { Icons } from '../icons';
import type { TechnologyId } from '../technologies';
import { Factory, type FactoryType, type Slot, tryFactoryType } from './_factory';
import { BeltFactory } from './BeltFactory';
import { CraneFactory } from './CraneFactory';
import { GeneratorFactory } from './GeneratorFactory';
import { IncineratorFactory } from './IncineratorFactory';
import { ReactorFactory } from './ReactorFactory';
import { ResearchFactory } from './ResearchFactory';
import { RouterFactory } from './RouterFactory';
import { StorageFactory } from './StorageFactory';

export class EmptyFactory extends Factory {
	public override readonly type: FactoryType = 'empty';
	public override readonly name = 'Empty';
	public override readonly icon = '';
	public override readonly description = '';
	public override readonly totalCost = 0;
	public override readonly upgradeCost = +Infinity;
	public override readonly absorbsBalls = false;
	public override readonly acceptsPushedBalls = false;
	public override readonly requiredTech: TechnologyId | null = null;

	private timer: number = 0;
	private constructing: null | { type: FactoryType } = null;
	private demolishing: null | { refund: number } = null;
	private justDemolished: null | { refund: number } = null;

	public override *getSlots(): Iterable<Slot> {}
	public override *getPullSlots(): Iterable<Slot> {}
	public override *getPushSlots(_ball: Ball): Iterable<Slot> {}
	public override ensureSlots() {}
	public override *calculateMoves(_board: HexBoard): Iterable<BallMove> {}

	public override hasBallToPush(_balls: Ball[]): boolean {
		return false;
	}

	public override getIncomingCapacity(_balls: Ball[], _cellId: string): number {
		return 0;
	}

	public override canAcceptBall(_balls: Ball[], _movingBall: Ball, _cellId: string): boolean {
		return false;
	}

	private static _factoryPrototypes?: Record<FactoryType, Factory>;
	private static getFactoryPrototypes() {
		if (undefined === EmptyFactory._factoryPrototypes) {
			const nullCell = new HexCell(0, 0, 'playable');
			EmptyFactory._factoryPrototypes = {
				empty: new EmptyFactory(nullCell),
				generator: new GeneratorFactory(nullCell),
				belt: new BeltFactory(nullCell),
				crane: new CraneFactory(nullCell),
				router: new RouterFactory(nullCell),
				storage: new StorageFactory(nullCell),
				incinerator: new IncineratorFactory(nullCell),
				research: new ResearchFactory(nullCell),
				reactor: new ReactorFactory(nullCell),
			} as const;
		}

		return EmptyFactory._factoryPrototypes;
	}

	private static getFactoryPrototype(factoryType: FactoryType): Factory {
		return EmptyFactory.getFactoryPrototypes()[factoryType];
	}

	private static _factoryBuilders?: ReadonlyArray<Factory>;
	public static getFactoryBuilders() {
		if (undefined === EmptyFactory._factoryBuilders) {
			const factoryPrototypes = EmptyFactory.getFactoryPrototypes();
			EmptyFactory._factoryBuilders = [
				factoryPrototypes.generator,
				factoryPrototypes.belt,
				factoryPrototypes.crane,
				factoryPrototypes.router,
				factoryPrototypes.storage,
				factoryPrototypes.reactor,
				factoryPrototypes.incinerator,
				factoryPrototypes.research,
			] as const;
		}

		return EmptyFactory._factoryBuilders;
	}

	public startConstruction(target: FactoryType, economy: EconomyManager, graphics: GraphicsManager): void {
		if (target === 'empty') return;

		const factoryPrototype = EmptyFactory.getFactoryPrototype(target);

		// Check if technology is required and acquired
		const requiredTech = factoryPrototype.requiredTech;
		if (requiredTech && !economy.isTechnologyAcquired(requiredTech)) {
			const hud = document.getElementById('economy-hud');
			if (hud) {
				hud.style.borderColor = '#bf616a';
				setTimeout(() => (hud.style.borderColor = '#4c566a'), 300);
			}
			return;
		}

		const cost = factoryPrototype.totalCost;

		if (economy.getEnergy() < cost) {
			const hud = document.getElementById('economy-hud');
			if (hud) {
				hud.style.borderColor = '#bf616a';
				setTimeout(() => (hud.style.borderColor = '#4c566a'), 300);
			}
			return;
		}

		economy.deductEnergy(cost);
		graphics.refreshEconomyHUD();

		this.constructing = { type: target };
		this.timer = 0;

		graphics.refreshMenu();
		graphics.refreshCellVisualState(this.cell);
		graphics.renderSimulationOverlay();
		playConstructionSound();
	}

	public cancelConstruction(cell: HexCell, economy: EconomyManager, graphics: GraphicsManager): void {
		if (null === this.constructing) return;

		const factoryPrototype = EmptyFactory.getFactoryPrototype(this.constructing.type);
		const refundAmount = factoryPrototype.totalCost;

		graphics.displayFloatingText(Icons.energy, refundAmount, cell.x, cell.y);
		economy.addEnergy(refundAmount);
		graphics.refreshEconomyHUD();

		this.constructing = null;
		this.timer = 0;
		this.cleanupVisualOverlay();
		graphics.renderSimulationOverlay();
		graphics.refreshMenu();
		playCancelConstructionSound();
	}

	public startDemolition(cell: HexCell, originalFactory: Factory, economy: EconomyManager, graphics: GraphicsManager): void {
		// Immediately incinerate all balls and refund their value
		let ballsRefund = 0;
		for (const slot of originalFactory.getSlots()) {
			if (null === slot.ball) continue;
			ballsRefund += 10 ** slot.ball.level;
			graphics.cleanupBallVisuals(slot.ball.id);
		}

		if (ballsRefund > 0) {
			graphics.displayFloatingText(Icons.energy, ballsRefund, cell.x, cell.y);
			economy.addEnergy(ballsRefund);
			graphics.refreshEconomyHUD();
		}

		originalFactory.cleanupVisualOverlay();

		this.demolishing = { refund: originalFactory.totalCost };
		this.timer = 0;

		graphics.refreshCellVisualState(cell);
		graphics.refreshMenu();
		graphics.renderSimulationOverlay();
		playDemolitionSound();
	}

	public override altTick(economy: EconomyManager, graphics: GraphicsManager) {
		this.justDemolished = null;

		if (this.constructing) {
			this.timer++;

			if (this.timer >= 5) {
				this.cleanupVisualOverlay();
				Factory.create(this.constructing.type, this.cell).then(newFactory => {
					this.cell.factory = newFactory;
					graphics.refreshCellVisualState(this.cell);
					this.cell.factory.renderVisualOverlay(graphics);
					graphics.refreshMenu();
				});
				this.constructing = null;
				this.timer = 0;
			}
		} else if (this.demolishing) {
			this.timer++;

			if (this.timer >= 2) {
				this.justDemolished = this.demolishing;
				economy.addEnergy(this.justDemolished.refund);
				this.demolishing = null;
				this.timer = 0;
			}
		}
	}
	// public override tick(_cellId: string, economy: EconomyManager) {
	// 	this.justDemolished = null;
	//
	// 	}
	//
	// 	return { updatedNextTickBalls: this.nextTickBalls };
	// }

	public override renderVisualOverlay(graphics: GraphicsManager): void {
		const cellPolygon = document.getElementById(this.cell.id);
		if (cellPolygon) cellPolygon.classList.toggle('under-demolition', this.demolishing !== null);
		if (cellPolygon) cellPolygon.classList.toggle('under-construction', this.constructing !== null);

		if (this.justDemolished) {
			graphics.displayFloatingText(Icons.energy, this.justDemolished.refund, this.cell.x, this.cell.y);
		}

		if (this.constructing) {
			graphics.renderCellProgressBar(`cell_progress_bar_${this.id}`, this.cell, this.timer, 5);
		} else if (this.demolishing) {
			graphics.renderCellProgressBar(`cell_progress_bar_${this.id}`, this.cell, this.timer, 2);
		} else {
			document.getElementById(`cell_progress_bar_${this.id}`)?.remove();
		}
	}

	public override cleanupVisualOverlay(): void {
		const cellPolygon = document.getElementById(this.cell.id);
		if (cellPolygon) cellPolygon.classList.remove('under-demolition');
		if (cellPolygon) cellPolygon.classList.remove('under-construction');
		document.getElementById(`cell_progress_bar_${this.id}`)?.remove();
	}

	public override getMenuHTML(economy: EconomyManager, _graphics: GraphicsManager): string {
		if (this.demolishing) {
			return `
                <div class="factory-menu-header">
                    ${Icons.demolish} Demolishing...
                </div>
                <div class="spacer-right"></div>
            `;
		}

		if (this.constructing) {
			const targetFactory = EmptyFactory.getFactoryPrototypes()[this.constructing.type];
			return `
                <div class="factory-menu-header">
                    ${targetFactory.icon} Building ${targetFactory.name}...
                </div>
                <div class="spacer-right"></div>
                <button onclick="event.stopPropagation();window.gameBoard.cancelConstruction()" class="tray-action-btn btn-action-demolish">
                    ${Icons.cancel} Cancel Construction
                </button>
            `;
		}

		let shopButtonsHTML = '';
		const currentEnergy = economy.getEnergy();

		EmptyFactory.getFactoryBuilders().forEach(factory => {
			// Check if the required technology is acquired
			const requiredTech = factory.requiredTech;
			const isTechAcquired = !requiredTech || economy.isTechnologyAcquired(requiredTech);

			if (isTechAcquired) {
				const canAfford = currentEnergy >= factory.totalCost;
				const disabledAttr = canAfford ? '' : 'disabled';

				shopButtonsHTML += `
                <button onclick="event.stopPropagation();window.gameBoard.startConstruction('${factory.type}', window.gameBoard, window.gameBoard)" class="tray-action-btn btn-build-${factory.type}" style="position: relative;" ${disabledAttr}>
                    ${factory.icon}
                    <div class="build-info-panel">
                        <div class="build-info-panel-title">Build ${factory.name}</div>
                        <div class="build-info-panel-description">${factory.description}</div>
                        <div class="build-info-panel-cost ${!canAfford ? 'unaffordable' : ''}">${Icons.energy} ${factory.totalCost.toLocaleString()}</div>
                    </div>
                </button>
            `;
			}
		});

		return shopButtonsHTML;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			timer: this.timer,
			constructing: this.constructing,
			demolishing: this.demolishing,
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.timer = tryNumber(data.buildTimer) ?? 0;

		const constructingData = tryObject(data.constructing) ?? null;
		const constructingFactoryType = tryFactoryType(constructingData?.type) ?? null;
		this.constructing = constructingFactoryType === null ? null : { type: constructingFactoryType };

		const demolishingData = tryObject(data.demolishing) ?? null;
		const demolishingRefund = tryNumber(demolishingData?.refund) ?? null;
		this.demolishing = demolishingRefund === null ? null : { refund: demolishingRefund };
	}
}
