import type { HexCell } from './hexCell';
import { tryObject } from './_';
import { initializeAmbientMusic } from './ambientMusic';
import { Economy } from './economy';
import { GeneratorFactory } from './factories/GeneratorFactory';
import { Graphics } from './graphics';
import { HexBoard } from './hexBoard';

export class Game {
	public readonly board: HexBoard;
	public readonly economy: Economy;
	public readonly graphics: Graphics;

	private lastTickTime: number = 0;
	public tickCounter: number = 0;
	private readonly tickInterval: number = 1000;

	public constructor(svgId: string, menuId: string) {
		this.board = new HexBoard();
		this.economy = new Economy();
		this.graphics = new Graphics(svgId, menuId, this.board, this.economy);
		this.graphics.renderBaseGrid();
		this.initialize();
	}

	public get selectedCell(): HexCell | null {
		return this.graphics.getSelectedCell();
	}

	private async initialize(): Promise<void> {
		if (!(await this.loadGameState())) {
			this.initializeDefaultState();
		}
		for (const cell of this.board.cells.values()) {
			this.graphics.refreshCellVisualState(cell);
		}
		this.graphics.refreshEconomyHUD();
		this.graphics.refreshTechnologyHUD();
		initializeAmbientMusic();
		requestAnimationFrame(ts => this.gameLoop(ts));
	}

	private gameLoop(timestamp: number): void {
		if (this.lastTickTime === 0) this.lastTickTime = timestamp - this.tickInterval;
		const elapsed = timestamp - this.lastTickTime;

		if (elapsed >= this.tickInterval) {
			this.lastTickTime = timestamp;
			this.tickCounter++;

			this.board.tick(this.economy, this.graphics);
			this.economy.tick();
			this.graphics.tick();
			this.saveGameState();
			// return;
		}
		requestAnimationFrame(ts => this.gameLoop(ts));
	}

	private initializeDefaultState(): void {
		const centerCell = this.board.cells.get('hex_0_0');
		if (centerCell !== undefined) {
			centerCell.factory = new GeneratorFactory(centerCell);
		}
	}

	private async loadGameState(): Promise<boolean> {
		const json = localStorage.getItem('hexGameState');
		if (json === null) return false;
		const data = tryObject(JSON.parse(json)) ?? null;
		if (data === null) return false;

		this.economy.load(data);
		await this.board.load(data);
		return true;
	}

	private saveGameState(): void {
		const state = {
			...this.economy.serialize(),
			...this.board.serialize(),
		};
		localStorage.setItem('hexGameState', JSON.stringify(state));
	}
}

window.addEventListener('DOMContentLoaded', () => {
	// biome-ignore lint/suspicious/noExplicitAny: global game board instance
	(window as any).game = new Game('game-board', 'factory-menu');
});
