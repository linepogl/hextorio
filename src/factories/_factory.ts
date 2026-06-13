import type { JsonObject, JsonValue } from '../_';
import type { BallMove } from '../ball';
import type { Economy } from '../economy';
import type { Graphics } from '../graphics';
import type { HexBoard } from '../hexBoard';
import type { HexCell } from '../hexCell';
import type { TechnologyId } from '../technologies';
import { tryNumber, tryObject } from '../_';
import { playUpgradeSound } from '../ambientMusic';
import { Ball } from '../ball';

const FACTORY_TYPES = ['empty', 'generator', 'belt', 'reactor', 'incinerator', 'storage', 'router', 'research', 'crane'] as const;
export type FactoryType = (typeof FACTORY_TYPES)[number];
export function tryFactoryType(value?: JsonValue): FactoryType | undefined {
	return FACTORY_TYPES.includes(value as FactoryType) ? (value as FactoryType) : undefined;
}

export type FactoryId = string;
let nextFactoryIdCounter: number = 0;
function nextFactoryId(): FactoryId {
	nextFactoryIdCounter++;
	return `F${nextFactoryIdCounter.toString(16).toUpperCase().padStart(4, '0')}`;
}

export type SlotId = string;
let nextSlotIdCounter: number = 0;
function nextSlotId(): FactoryId {
	nextSlotIdCounter++;
	return `S${nextSlotIdCounter.toString(16).toUpperCase().padStart(4, '0')}`;
}

export class Slot {
	public readonly id: SlotId;
	public ball: Ball | null = null;
	public constructor(
		public readonly factory: Factory,
		public readonly isOverlay: boolean,
	) {
		this.id = nextSlotId();
	}

	public serialize(): JsonObject {
		return {
			ball: this.ball?.serialize() ?? null,
		};
	}
	public load(data: JsonObject): void {
		const ballData = tryObject(data.ball) ?? null;
		this.ball = null === ballData ? null : Ball.deserialize(ballData, this);
	}
	public get cell(): HexCell {
		return this.factory.cell;
	}
}

export abstract class Factory {
	public readonly id: FactoryId;
	public constructor(public readonly cell: HexCell) {
		this.id = nextFactoryId();
	}

	// public balls: Ball[] = [];
	// public nextTickBalls: Ball[] = [];
	// public altNextTickBalls: Record<Slot, Ball | null> = {};
	public abstract getSlots(): Iterable<Slot>;
	public abstract getPullSlots(): Iterable<Slot>;
	public abstract getPushSlots(_ball: Ball): Iterable<Slot>;
	public tick(_economy: Economy, _graphics: Graphics): void {}
	public manualReset(): void {}
	public level: number = 1;

	public abstract get type(): FactoryType;
	public abstract get name(): string;
	public abstract get icon(): string;
	public abstract get description(): string;
	public abstract get requiredTech(): TechnologyId | null;
	public abstract get absorbsBalls(): boolean;

	public abstract renderVisualOverlay(graphics: Graphics): void;
	public abstract getMenuHTML(economy: Economy, graphics: Graphics): string;
	public abstract cleanupVisualOverlay(): void;

	public abstract get totalCost(): number;
	public abstract get upgradeCost(): number;
	public abstract ensureSlots(): void;
	public upgrade(economy: Economy, graphics: Graphics): void {
		const nextLevelCost = this.upgradeCost;
		if (nextLevelCost === +Infinity) return;

		if (economy.getEnergy() < nextLevelCost) {
			graphics.flashEconomyHUD();
			return;
		}
		economy.deductEnergy(nextLevelCost);
		graphics.refreshEconomyHUD();
		this.level += 1;
		this.ensureSlots();
		graphics.renderSimulationOverlay();
		graphics.refreshMenu();
		playUpgradeSound();
	}

	private static factoryClasses?: Record<FactoryType, new (cell: HexCell) => Factory>;
	public static async create(type: FactoryType, cell: HexCell): Promise<Factory> {
		Factory.factoryClasses ??= {
			generator: (await import('./GeneratorFactory')).GeneratorFactory,
			belt: (await import('./BeltFactory')).BeltFactory,
			storage: (await import('./StorageFactory')).StorageFactory,
			reactor: (await import('./ReactorFactory')).ReactorFactory,
			incinerator: (await import('./IncineratorFactory')).IncineratorFactory,
			router: (await import('./RouterFactory')).RouterFactory,
			research: (await import('./ResearchFactory')).ResearchFactory,
			crane: (await import('./CraneFactory')).CraneFactory,
			empty: (await import('./EmptyFactory')).EmptyFactory,
		};

		const FactoryClass = Factory.factoryClasses[type] ?? Factory.factoryClasses.empty;
		return new FactoryClass(cell);
	}

	public static async deserialize(data: JsonObject, cell: HexCell): Promise<Factory> {
		const type = tryFactoryType(data?.type) ?? 'empty';
		const factory = await Factory.create(type, cell);
		factory.load(data);
		return factory;
	}

	public serialize(): JsonObject {
		return {
			type: this.type,
			level: this.level,
		};
	}

	public load(data: JsonObject): void {
		this.level = tryNumber(data?.level) ?? 1;
		this.ensureSlots();
	}

	public abstract calculateMoves(board: HexBoard): Iterable<BallMove>;
}

export interface HasPushOrientation extends Factory {
	pushOrientation: number;
}

export function hasPushOrientation(factory: Factory): factory is HasPushOrientation {
	return 'pushOrientation' in factory;
}

export interface HasPullOrientation extends Factory {
	pullOrientation: number;
}

export function hasPullOrientation(factory: Factory): factory is HasPullOrientation {
	return 'pullOrientation' in factory;
}
