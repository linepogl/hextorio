// factories/StorageFactory.ts

import type { JsonObject } from '../_';
import type { Ball, BallMove } from '../ball';
import type { Economy } from '../economy';
import type { Graphics } from '../graphics';
import type { HexBoard } from '../hexBoard';
import type { HexCell } from '../hexCell';
import type { TechnologyId } from '../technologies';
import type { FactoryType } from './_factory';
import { tryArray, tryObject } from '../_';
import { Icons } from '../icons';
import { Factory, Slot } from './_factory';

export class StorageFactory extends Factory {
	public override readonly type: FactoryType = 'storage';
	public override readonly name = 'Storage';
	public override readonly icon = Icons.storage;
	public override readonly description = 'Stores balls up to a maximum capacity';
	public override readonly absorbsBalls = true;
	public override readonly requiredTech: TechnologyId = 'storage_lvl1';

	private static readonly CAPACITIES = [2, 4, 8, 16, 32];
	private static readonly UPGRADE_COSTS = [10, 20, 30, 50, 80];
	private get capacity(): number {
		return StorageFactory.CAPACITIES[this.level - 1] ?? 2;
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
		while (this.slots.length < this.capacity) this.slots.push(new Slot(this, false));
		while (this.slots.length > this.capacity) this.slots.pop();
	}
	public override *calculateMoves(_board: HexBoard): Iterable<BallMove> {}

	public override get upgradeCost(): number {
		return StorageFactory.UPGRADE_COSTS[this.level] ?? +Infinity;
	}

	public override get totalCost(): number {
		let total = 0;
		for (let i = 0; i < this.level; i++) {
			total += StorageFactory.UPGRADE_COSTS[i];
		}
		return total;
	}

	public override renderVisualOverlay(graphics: Graphics): void {
		const svgElement = graphics.svgElement;

		graphics.renderCellStars(`cell_stars_${this.id}`, this.cell, this.level);

		// Clean up old holes
		for (let i = 0; i < this.slots.length; i++) {
			document.getElementById(`storage_hole_${this.id}_${i}`)?.remove();
		}

		// Render storage holes in a grid (up to 4 per row)
		const capacity = this.capacity;
		const colorMap = ['#88c0d0', '#a3be8c', '#ebcb8b', '#d08770', '#b48ead'];
		const holeRadius = 4;
		const holeSpacing = 10;
		const holesPerRow = 4;
		const rowSpacing = 12;
		const cols = Math.min(capacity, holesPerRow);
		const rows = Math.ceil(capacity / holesPerRow);
		const gridWidth = (cols - 1) * holeSpacing;
		const gridHeight = (rows - 1) * rowSpacing;
		const startX = this.cell.x - gridWidth / 2;
		const startY = this.cell.y - gridHeight / 2;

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
	}

	public override cleanupVisualOverlay(): void {
		document.getElementById(`cell_stars_${this.id}`)?.remove();
		for (let i = 0; i < this.slots.length; i++) {
			document.getElementById(`storage_hole_${this.id}_${i}`)?.remove();
		}
	}

	public override getMenuHTML(economy: Economy, graphics: Graphics): string {
		const hasBalls = this.slots.some(slot => slot.ball !== null);
		const requiredTech = `storage_lvl${this.level + 1}` as TechnologyId;
		const currentCapacity = StorageFactory.CAPACITIES[this.level - 1];
		const nextCapacity = StorageFactory.CAPACITIES[this.level];
		const levelMarkup = graphics.getFactoryLevelHTML(economy, requiredTech, this, [
			{
				name: 'Capacity',
				before: `${currentCapacity} balls`,
				after: `${nextCapacity} balls`,
			},
		]);
		let s = '';
		for (const slot of this.slots) {
			s += `${slot.id}: ${slot.ball?.id ?? '-'}, `;
		}

		return `
            <div class="factory-menu-title">
                ${this.icon} Storage ${levelMarkup}
            </div>
            <div class="tray-divider"></div>
            <button onclick="event.stopPropagation();window.game.selectedCell.incinerateBalls(window.game.economy,window.game.graphics)" class="tray-action-btn incinerate" ${hasBalls ? '' : 'disabled'}>${Icons.incinerate} Incinerate Balls</button>
            <div style="color: #88c0d0; font-size: 12px; margin: 12px 0 8px 0;">${s}</div>
            <div class="spacer-right"></div>
            ${graphics.getFactoryDemolishButtonHTML(economy, this)}
        `;
	}

	public override serialize(): JsonObject {
		return {
			...super.serialize(),
			slots: this.slots.map(slot => slot.serialize()),
		};
	}

	public override load(data: JsonObject): void {
		super.load(data);
		const slotsData = tryArray(data.slots) ?? [];
		for (let i = 0; i < this.slots.length; i++) this.slots[i].load(tryObject(slotsData[i]) ?? {});
	}
}
