import { type JsonObject, tryArray, tryNumber, tryObject } from '../_';
import { Ball, type BallLevel, type BallMove } from '../ball';
import type { Economy } from '../economy';
import type { Graphics } from '../graphics';
import type { HexBoard } from '../hexBoard';
import type { HexCell } from '../hexCell';
import { Icons } from '../icons';
import { RECIPES, type Recipe, type RecipeId } from '../recipes';
import type { TechnologyId } from '../technologies';
import { Factory, type FactoryType, Slot } from './_factory';

export class ReactorFactory extends Factory {
	public override readonly type: FactoryType = 'reactor';
	public override readonly name = 'Reactor';
	public override readonly icon = Icons.reactor;
	public override readonly description = 'Fuses 5 level 0 balls into 1 level 1 ball';

	public override readonly absorbsBalls = true;
	public override readonly requiredTech: TechnologyId = 'reactor_lvl1';

	private static readonly UPGRADE_COSTS = [100, 20_000, 1_000_000, 5_000_000_000, 25_000_000_000_000];
	private static readonly CAPACITIES = [2, 3, 4, 5, 6];
	private get capacity(): number {
		return ReactorFactory.CAPACITIES[this.level - 1] ?? 2;
	}

	private outSlot: Slot = new Slot(this);
	private slots: Array<Slot> = [];

	public constructor(cell: HexCell) {
		super(cell);
		this.ensureSlots();
	}

	public override *getSlots(): Iterable<Slot> {
		yield* this.slots;
		yield this.outSlot;
	}
	public override *getPullSlots(): Iterable<Slot> {
		yield this.outSlot;
	}
	public override *getPushSlots(ball: Ball): Iterable<Slot> {
		const recipe = this.activeRecipe;
		if (recipe === null) return;
		for (let i = 0; i < recipe.input.length; i++) {
			if (ball.level === recipe.input[i]) {
				yield this.slots[i];
			}
		}
	}
	public override ensureSlots() {
		while (this.slots.length < this.capacity) this.slots.push(new Slot(this));
		while (this.slots.length > this.capacity) this.slots.pop();
	}

	public override *calculateMoves(_board: HexBoard): Iterable<BallMove> {
		const recipe = this.activeRecipe;
		if (recipe === null) return;

		for (let i = 0; i < recipe.input.length; i++) {
			if (recipe.input[i] !== this.slots[i].ball?.level) {
				return; // recipe not ready
			}
		}

		for (let i = 0; i < recipe.input.length; i++) {
			const slot = this.slots[i];
			if (slot.ball === null) continue;
			yield {
				type: 'implode',
				from: slot,
				to: null,
				ball: slot.ball,
				priority: 0,
				conditionOn: this.outSlot,
			};
		}
		yield {
			type: 'react',
			from: null,
			to: this.outSlot,
			ball: new Ball(recipe.level, this.outSlot),
			priority: 0,
			conditionOn: null,
		};
	}
	public override tick(_economy: Economy, _graphics: Graphics): void {}

	public get activeRecipe(): Recipe | null {
		return this.activeRecipeId === null ? null : (RECIPES[this.activeRecipeId] ?? null);
	}

	private activeRecipeId: BallLevel | null = null;
	public justFused: boolean = false;

	public override get upgradeCost(): number {
		return ReactorFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += ReactorFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	public changeRecipe(recipeId: RecipeId | null, graphics: Graphics): void {
		this.activeRecipeId = recipeId;
		graphics.refreshMenu();
		graphics.renderSimulationOverlay();
	}

	public override renderVisualOverlay(graphics: Graphics): void {
		graphics.renderCellStars(`cell_stars_${this.id}`, this.cell, this.level);
		const svgElement = graphics.svgElement;

		// Clean up old holes
		for (let i = 0; i < this.slots.length; i++) {
			document.getElementById(`reactor_hole_${this.id}_${i}`)?.remove();
		}

		// Render storage holes in a grid (up to 4 per row)
		const capacity = this.capacity;
		const colorMap = ['#88c0d0', '#a3be8c', '#ebcb8b', '#d08770', '#b48ead'];
		const holeRadius = 4;
		const holeSpacing = 10;
		const holesPerRow = 6;
		const rowSpacing = 12;
		const cols = Math.min(capacity, holesPerRow);
		const gridWidth = (cols - 1) * holeSpacing;
		const startX = this.cell.x - gridWidth / 2;
		const startY = this.cell.y - 16;

		// Draw holes in grid
		let i = 0;
		for (const slot of this.slots) {
			const col = i % holesPerRow;
			const row = Math.floor(i / holesPerRow);
			const holeX = startX + col * holeSpacing;
			const holeY = startY + row * rowSpacing;
			const hole = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			hole.setAttribute('id', `storage_hole_${this.id}_${i}`);
			hole.setAttribute('cx', holeX.toString());
			hole.setAttribute('cy', holeY.toString());
			hole.setAttribute('r', holeRadius.toString());
			hole.setAttribute('fill', null === slot.ball ? '#000000' : colorMap[slot.ball.level]);
			hole.setAttribute('class', 'storage-hole');
			svgElement.appendChild(hole);
			i++;
		}

		const outHole = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		outHole.setAttribute('id', `storage_hole_${this.id}_out`);
		outHole.setAttribute('cx', this.cell.x.toString());
		outHole.setAttribute('cy', this.cell.y.toString());
		outHole.setAttribute('r', '6');
		outHole.setAttribute('fill', null === this.outSlot.ball ? '#000000' : colorMap[this.outSlot.ball.level]);
		outHole.setAttribute('class', 'storage-hole');
		svgElement.appendChild(outHole);
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_stars_${this.id}`)?.remove();
		for (let i = 0; i < this.slots.length; i++) {
			document.getElementById(`storage_hole_${this.id}_${i}`)?.remove();
		}
		document.getElementById(`storage_hole_${this.id}_out`)?.remove();
	}

	public override getMenuHTML(economy: Economy, graphics: Graphics): string {
		let s = '';
		for (const slot of this.getSlots()) {
			s += `${slot.id}: ${slot.ball?.id ?? '-'}, `;
		}

		return `
            <div class="factory-menu-title">${this.icon} Reactor</div>
            <div class="tray-divider"></div>
            <button onclick="event.stopPropagation();window.game.selectedCell.factory.changeRecipe(null, window.game)" class="tray-action-btn btn-recipe-toggle ${this.activeRecipe === null ? 'active' : ''}">Recipe: None</button>
            <button onclick="event.stopPropagation();window.game.selectedCell.factory.changeRecipe(1, window.game)" class="tray-action-btn btn-recipe-toggle ${this.activeRecipeId === 1 ? 'active' : ''}">Recipe: Level 1</button>
            <button onclick="event.stopPropagation();window.game.selectedCell.incinerateBalls(window.game.economy,window.game.graphics)" class="tray-action-btn incinerate">${Icons.incinerate} Incinerate Balls</button>
            <div style="color: #88c0d0; font-size: 12px; margin: 12px 0 8px 0;">${s}</div>
            <div class="spacer-right"></div>
            ${graphics.getFactoryDemolishButtonHTML(economy, this)}
        `;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			activeRecipeId: this.activeRecipeId,
			slots: this.slots.map(slot => slot.serialize()),
			outSlot: this.outSlot.serialize(),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		this.activeRecipeId = tryNumber(data?.activeRecipeId) ?? null;

		const slotsData = tryArray(data.slots) ?? [];
		for (let i = 0; i < this.slots.length; i++) this.slots[i].load(tryObject(slotsData[i]) ?? {});
		this.outSlot.load(tryObject(data.outSlot) ?? {});
	}
}
