// game.ts

import { tryArray, tryNumber, tryObject, tryString } from './_';
import { initializeAmbientMusic, playManualIncinerationSound, playRotateSound } from './ambientMusic';
import type { Ball, BallId, BallLevel, BallMove } from './ball';
import { Factory, type FactoryType, isOrientable } from './factories/_factory';
import { EmptyFactory } from './factories/EmptyFactory';
import { GeneratorFactory } from './factories/GeneratorFactory';
import { Icons } from './icons';
import { openResearchModal, refreshResearchModal } from './researchModal';
import { DEFAULT_ACQUIRED_TECHS, TECHNOLOGIES, type TechnologyId, tryTechnologyId } from './technologies';

export interface EconomyManager {
	addEnergy(amount: number): void;
	deductEnergy(amount: number): void;
	getEnergy(): number;
	addKnowledge(amount: number): void;
	deductKnowledge(amount: number): void;
	getKnowledge(): number;
	isTechnologyAcquired(technology: TechnologyId): boolean;
	startResearch(tech: TechnologyId): boolean;
	getResearchingTechnology(): TechnologyId | null;
	getFactoryCount(type: FactoryType): number;
}

export interface GraphicsManager {
	readonly svgElement: SVGElement;
	readonly hexSize: number;
	displayFloatingText(icon: string | null, text: string | number, x: number, y: number): void;
	refreshEconomyHUD(): void;
	flashEconomyHUD(): void;
	renderSimulationOverlay(): void;
	refreshCellVisualState(cell: HexCell): void;
	openFactoryMenu(cell: HexCell): void;
	cleanupBallVisuals(ballId: BallId): void;
	renderCellStars(id: string, cell: HexCell, level: number): void;
	renderCellPushOrientationArrow(id: string, cell: HexCell, pushOrientation: number): void;
	renderCellPullOrientationArrow(id: string, cell: HexCell, pullOrientation: number): void;
	renderCellIcon(id: string, cell: HexCell, icon: string): void;
	renderCellProgressBar(id: string, cell: HexCell, points: number, totalPoints: number): void;
	renderCellProgressRing(id: string, cell: HexCell, points: number, totalPoints: number): void;
	displayIncinerationAnimation(x: number, y: number, level: BallLevel): void;
	getFactoryLevelHTML(
		economy: EconomyManager,
		requiredTechnologyId: TechnologyId,
		factory: Factory,
		specs: Iterable<{ name: string; before: string; after: string }>,
	): string;
	refreshMenu(): void;
	refreshTechnologyHUD(): void;
	getFactoryDemolishButtonHTML(economy: EconomyManager, factory: Factory): string;
}

const CENTER_X = 400;
const CENTER_Y = 400;
const HEX_SIZE = 45;

export class HexCell {
	public readonly id: string;
	public readonly x: number;
	public readonly y: number;
	public factory: Factory;

	constructor(
		public readonly q: number,
		public readonly r: number,
		public readonly cellLayout: 'playable' | 'half-cell' = 'playable',
		public readonly cutSector: number = -1,
	) {
		this.id = `hex_${this.q}_${this.r}`;
		this.x = HEX_SIZE * (Math.sqrt(3) * this.q + (Math.sqrt(3) / 2) * this.r) + CENTER_X;
		this.y = HEX_SIZE * ((3 / 2) * r) + CENTER_Y;
		this.factory = new EmptyFactory(this);
	}
}

export class HexBoard implements EconomyManager, GraphicsManager {
	public svgElement: SVGElement;
	public readonly hexSize: number = HEX_SIZE;
	private menuElement: HTMLElement;
	private cells: Map<string, HexCell> = new Map();
	private selectedCell: HexCell | null = null;
	private totalEnergy = 0;
	private totalKnowledge = 0;
	private acquiredTechs: Set<TechnologyId> = new Set();
	private researchingTech: TechnologyId | null = null;
	private researchTimer: number = 0;
	private animatingBalls: Map<string, { elementId: string; startTime: number }> = new Map();

	private readonly boardRadius = 4;

	private lastTickTime: number = 0;
	public tickCounter: number = 0;
	private readonly tickInterval: number = 1000;

	constructor(svgId: string, menuId: string) {
		this.svgElement = document.getElementById(svgId) as unknown as SVGElement;
		this.menuElement = document.getElementById(menuId) as unknown as HTMLElement;

		this.generateBoard();
		this.renderBaseGrid();
		this.setupGlobalClickCloser();

		// Initialize asynchronously
		this.initialize();
	}

	private async initialize(): Promise<void> {
		// Try to load saved state, otherwise use default
		if (!(await this.loadGameState())) {
			this.initializeDefaultState();
		}

		this.cells.forEach(this.refreshCellVisualState);
		this.refreshEconomyHUD();
		this.refreshTechnologyHUD();

		// Start ambient music
		initializeAmbientMusic();

		// Trigger loop frame iterations
		requestAnimationFrame(ts => this.gameLoop(ts));
	}

	public refreshTechnologyHUD(): void {
		refreshResearchModal(this, this);

		const totalTechs = Object.keys(TECHNOLOGIES).length;
		const acquiredCount = this.acquiredTechs.size;

		// Update technology HUD content
		const technologyHud = document.getElementById('technology-hud');

		if (technologyHud) {
			const technologyHtml = `
				<button class="tech-tree-btn" id="tech-tree-btn">
					${Icons.technology}
					<span class="tech-counter">${acquiredCount}/${totalTechs}</span>
				</button>
			`;
			if (technologyHtml !== this.snapshotTechnologyHUDContent) {
				technologyHud.innerHTML = technologyHtml;
				this.snapshotTechnologyHUDContent = technologyHtml;

				// Attach click handler to tech tree button
				const techTreeBtn = document.getElementById('tech-tree-btn');
				if (techTreeBtn) {
					techTreeBtn.onclick = () => {
						const existingModal = document.getElementById('research-modal-overlay');
						if (existingModal) {
							existingModal.remove();
						} else {
							openResearchModal(this, this);
						}
					};
				}
			}
		}

		// Update researching class
		const mainHudEl = document.querySelector('.hud');
		if (mainHudEl) {
			mainHudEl.classList.toggle('researching', this.researchingTech !== null);
		}

		// Update research drawer below HUD
		const appContainer = document.getElementById('app-container');
		if (!appContainer) return;

		let researchDrawer = document.getElementById('research-drawer') as HTMLElement | null;

		if (this.researchingTech !== null) {
			const tech = TECHNOLOGIES[this.researchingTech];
			if (tech) {
				// Create research drawer if it doesn't exist
				if (!researchDrawer) {
					researchDrawer = document.createElement('div');
					researchDrawer.id = 'research-drawer';
					researchDrawer.className = 'research-drawer';

					const progressBar = document.createElement('div');
					progressBar.className = 'research-drawer-progress-bar';
					const progressFill = document.createElement('div');
					progressFill.className = 'research-drawer-progress-fill';
					progressFill.id = 'research-drawer-progress-fill';
					progressFill.style.width = '0';
					progressBar.appendChild(progressFill);

					const header = document.createElement('div');
					header.className = 'research-drawer-header';

					const label = document.createElement('div');
					label.className = 'research-drawer-label';
					label.id = 'research-drawer-label';

					const cancelBtn = document.createElement('button');
					cancelBtn.id = 'research-drawer-cancel-btn';
					cancelBtn.className = 'research-drawer-cancel-btn';
					cancelBtn.innerHTML = Icons.cancel;
					cancelBtn.onclick = () => {
						if (this.researchingTech) {
							const cancelledTech = TECHNOLOGIES[this.researchingTech];
							if (cancelledTech) {
								this.addKnowledge(cancelledTech.cost);
								this.refreshEconomyHUD();
							}

							this.researchingTech = null;
							this.researchTimer = 0;
							this.refreshTechnologyHUD();
						}
					};

					header.appendChild(label);
					header.appendChild(cancelBtn);

					researchDrawer.appendChild(progressBar);
					researchDrawer.appendChild(header);
					appContainer.appendChild(researchDrawer);
				}

				// Update existing elements
				const label = document.getElementById('research-drawer-label') as HTMLElement | null;
				const progressFill = document.getElementById('research-drawer-progress-fill') as HTMLElement | null;

				if (label) {
					label.textContent = tech.name;
				}

				if (progressFill) {
					const progressPercent = ((this.researchTimer + 1) / tech.researchTime) * 100;
					setTimeout(() => (progressFill.style.width = `${progressPercent}%`), 0);
				}
			}
		} else {
			// Remove research drawer if no tech is researching
			researchDrawer?.remove();
		}
	}

	private snapshotMenuContent: string = '';
	public refreshMenu(): void {
		if (null !== this.selectedCell) {
			const newMenuHTML = this.selectedCell.factory.getMenuHTML(this, this);
			if (newMenuHTML !== this.snapshotMenuContent) {
				this.menuElement.innerHTML = newMenuHTML;
				this.snapshotMenuContent = newMenuHTML;
			}
		}
	}

	private snapshotEconomyHUDContent: string = '';
	private snapshotTechnologyHUDContent: string = '';

	public refreshEconomyHUD(): void {
		const economyHud = document.getElementById('economy-hud');
		if (economyHud) {
			const economyHtml = `
				<div class="economy-item energy">
					<span>${Icons.energy}</span>
					<span>${this.totalEnergy.toLocaleString()}</span>
				</div>
				<div class="economy-item knowledge">
					<span>${Icons.knowledge}</span>
					<span>${this.totalKnowledge.toLocaleString()}</span>
				</div>
			`;
			if (economyHtml !== this.snapshotEconomyHUDContent) {
				economyHud.innerHTML = economyHtml;
				this.snapshotEconomyHUDContent = economyHtml;
			}
		}

		// Update researching class
		const mainHudEl = document.querySelector('.hud');
		if (mainHudEl) {
			mainHudEl.classList.toggle('researching', this.researchingTech !== null);
		}
	}

	public flashEconomyHUD(): void {
		const hudElement = document.querySelector('.hud');
		if (hudElement) {
			hudElement.classList.add('flash');
			setTimeout(() => hudElement.classList.remove('flash'), 1000);
		}
	}

	private generateBoard(): void {
		const N = this.boardRadius;
		for (let q = -N * 2; q <= N * 2; q++) {
			for (let r = -N * 2; r <= N * 2; r++) {
				const x = q;
				const z = r;
				const y = -x - z;
				if (Math.abs(y) <= N && Math.abs(x) <= N && Math.abs(z) <= N) {
					if (this.isOuterTip(x, y, z)) continue;
					const sector = this.getHalfCellSector(q, r, x, y, z);
					this.cells.set(`hex_${q}_${r}`, new HexCell(q, r, sector !== -1 ? 'half-cell' : 'playable', sector));
				}
			}
		}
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

	private getNeighborCoordinate(
		q: number,
		r: number,
		orientation: number,
	): {
		q: number;
		r: number;
	} {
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

	public getNeighborCell(cell: HexCell, direction: number): HexCell | null {
		const { q, r } = this.getNeighborCoordinate(cell.q, cell.r, direction);
		return this.cells.get(`hex_${q}_${r}`) ?? null;
	}

	public getEnergy(): number {
		return this.totalEnergy;
	}

	public deductEnergy(amount: number): void {
		this.totalEnergy -= amount;
	}

	public addEnergy(amount: number): void {
		this.totalEnergy += amount;
	}

	public getKnowledge(): number {
		return this.totalKnowledge;
	}

	public deductKnowledge(amount: number): void {
		this.totalKnowledge -= amount;
	}

	public addKnowledge(amount: number): void {
		this.totalKnowledge += amount;
	}

	public cleanupBallVisuals(ballId: string): void {
		const anim = this.animatingBalls.get(ballId);
		if (anim) {
			const elem = document.getElementById(anim.elementId);
			if (elem) elem.remove();
			this.animatingBalls.delete(ballId);
		}
	}

	public displayFloatingText(icon: string | null, text: string | number, x: number, y: number): void {
		const animGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
		animGroup.setAttribute('class', 'anim-float-up');
		animGroup.style.transformOrigin = `${x}px ${y}px`;

		const contentGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
		contentGroup.setAttribute('transform', `translate(${x},${y - 15})`);
		contentGroup.setAttribute('class', 'float-up-text');

		const textElement = document.createElementNS('http://www.w3.org/2000/svg', 'text');
		textElement.textContent = String(text);
		textElement.setAttribute('x', '0');
		textElement.setAttribute('y', '0');
		contentGroup.appendChild(textElement);
		animGroup.appendChild(contentGroup);
		this.svgElement.appendChild(animGroup);

		if (icon) {
			const iconWrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			iconWrapper.innerHTML = icon;
			iconWrapper.setAttribute('x', '0');
			iconWrapper.setAttribute('y', '0');
			contentGroup.appendChild(iconWrapper);

			// Measure widths
			const spacing = 4;
			const iconBBox = iconWrapper.getBBox();
			const iconWidth = iconBBox.width;
			const textBBox = textElement.getBBox();
			const textWidth = textBBox.width;
			const totalWidth = iconWidth + spacing + textWidth;
			const iconX = Math.round(-totalWidth / 2 - iconWidth / 2 - spacing);
			const textX = Math.round(iconWidth / 2 + spacing / 2);
			iconWrapper.setAttribute('transform', `translate(${iconX}, -10)`);
			textElement.setAttribute('transform', `translate(${textX}, 0)`);
		}

		setTimeout(() => animGroup.remove(), 1000);
	}

	public renderCellStars(id: string, cell: HexCell, level: number): void {
		let starTextElement = document.getElementById(id) as SVGTextElement | null;
		if (starTextElement) {
			starTextElement.textContent = '★'.repeat(level);
		} else {
			starTextElement = document.createElementNS('http://www.w3.org/2000/svg', 'text');
			starTextElement.setAttribute('id', id);
			starTextElement.setAttribute('class', `${cell.factory.type} cell-stars`);
			starTextElement.setAttribute('x', cell.x.toString());
			starTextElement.setAttribute('y', (cell.y + HEX_SIZE * 0.5).toString());
			starTextElement.textContent = '★'.repeat(level);
			this.svgElement.appendChild(starTextElement);
		}
	}

	public renderCellPushOrientationArrow(id: string, cell: HexCell, pushOrientation: number): void {
		let arr = document.getElementById(id) as SVGPolygonElement | null;
		const angles = [-Math.PI / 3, (-Math.PI * 2) / 3, Math.PI, (Math.PI * 2) / 3, Math.PI / 3, 0];
		const sideAngleRad = angles[pushOrientation];
		const dist = HEX_SIZE * 0.7;
		const size = 6;
		const acX = cell.x + dist * Math.cos(sideAngleRad);
		const acY = cell.y + dist * Math.sin(sideAngleRad);
		const points =
			`${(acX + size * Math.cos(sideAngleRad)).toFixed(1)},${(acY + size * Math.sin(sideAngleRad)).toFixed(1)} ` +
			`${(acX + size * Math.cos(sideAngleRad + (Math.PI * 2) / 3)).toFixed(1)},${(acY + size * Math.sin(sideAngleRad + (Math.PI * 2) / 3)).toFixed(1)} ` +
			`${(acX + size * Math.cos(sideAngleRad - (Math.PI * 2) / 3)).toFixed(1)},${(acY + size * Math.sin(sideAngleRad - (Math.PI * 2) / 3)).toFixed(1)}`;

		if (arr) {
			arr.setAttribute('points', points);
		} else {
			arr = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
			arr.setAttribute('id', id);
			arr.setAttribute('class', `${cell.factory.type} cell-push-arrow`);
			arr.setAttribute('points', points);
			this.svgElement.appendChild(arr);
		}
	}

	public renderCellPullOrientationArrow(id: string, cell: HexCell, pullOrientation: number): void {
		let arr = document.getElementById(id) as SVGPolygonElement | null;
		const angles = [-Math.PI / 3, (-Math.PI * 2) / 3, Math.PI, (Math.PI * 2) / 3, Math.PI / 3, 0];
		const sideAngleRad = angles[pullOrientation];
		const dist = HEX_SIZE * 0.85 - 5;
		const size = 6;
		const acX = cell.x + dist * Math.cos(sideAngleRad);
		const acY = cell.y + dist * Math.sin(sideAngleRad);

		const flippedAngle = sideAngleRad + Math.PI;
		const points =
			`${(acX + size * Math.cos(flippedAngle)).toFixed(1)},${(acY + size * Math.sin(flippedAngle)).toFixed(1)} ` +
			`${(acX + size * Math.cos(flippedAngle + (Math.PI * 2) / 3)).toFixed(1)},${(acY + size * Math.sin(flippedAngle + (Math.PI * 2) / 3)).toFixed(1)} ` +
			`${(acX + size * Math.cos(flippedAngle - (Math.PI * 2) / 3)).toFixed(1)},${(acY + size * Math.sin(flippedAngle - (Math.PI * 2) / 3)).toFixed(1)}`;

		if (arr) {
			arr.setAttribute('points', points);
		} else {
			arr = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
			arr.setAttribute('id', id);
			arr.setAttribute('class', `${cell.factory.type} pull-orientation-arrow`);
			arr.setAttribute('points', points);
			arr.setAttribute('fill', '#a83838');
			this.svgElement.appendChild(arr);
		}
	}

	public renderCellIcon(id: string, cell: HexCell, icon: string): void {
		let iconGroup = document.getElementById(id) as SVGGElement | null;
		if (iconGroup) {
			iconGroup.setAttribute('transform', `translate(${cell.x - 8}, ${cell.y - 8})`);
			iconGroup.innerHTML = icon;
		} else {
			iconGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			iconGroup.setAttribute('id', id);
			iconGroup.setAttribute('transform', `translate(${cell.x - 8}, ${cell.y - 8})`);
			iconGroup.setAttribute('class', `${cell.factory.type} cell-icon`);
			iconGroup.innerHTML = icon;
			this.svgElement.appendChild(iconGroup);
		}
	}

	public renderCellProgressBar(id: string, cell: HexCell, points: number, totalPoints: number): void {
		let group = document.getElementById(id) as SVGGElement | null;

		const barWidth = 32;
		const barHeight = 5;
		const barX = cell.x - barWidth / 2;
		const barY = cell.y - barHeight / 2;
		const activeFillWidth = barWidth * (points / totalPoints);
		const nextActiveFillWidth = barWidth * ((points + 1) / totalPoints);

		const bgId = `${id}_bg`;
		const fillId = `${id}_fill`;

		if (!group) {
			group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			group.setAttribute('id', id);
			this.svgElement.appendChild(group);

			const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
			bgRect.setAttribute('id', bgId);
			bgRect.setAttribute('class', `${cell.factory.type} cell-progress-bar-bg`);
			bgRect.setAttribute('x', barX.toString());
			bgRect.setAttribute('y', barY.toString());
			bgRect.setAttribute('width', barWidth.toString());
			bgRect.setAttribute('height', barHeight.toString());
			group.appendChild(bgRect);

			const fillRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
			fillRect.setAttribute('id', fillId);
			fillRect.setAttribute('class', `${cell.factory.type} cell-progress-bar-fill`);
			fillRect.setAttribute('x', barX.toString());
			fillRect.setAttribute('y', barY.toString());
			fillRect.setAttribute('height', barHeight.toString());
			fillRect.setAttribute('width', activeFillWidth.toString());
			fillRect.style.width = `${activeFillWidth}px`;
			group.appendChild(fillRect);
		}

		setTimeout(() => {
			const fillRect = document.getElementById(fillId) as SVGRectElement | null;
			if (fillRect) {
				fillRect.setAttribute('width', nextActiveFillWidth.toString());
				fillRect.style.width = `${nextActiveFillWidth}px`;
			}
		}, 0);
	}

	public renderCellProgressRing(id: string, cell: HexCell, points: number, totalPoints: number): void {
		let ring = document.getElementById(id) as SVGCircleElement | null;

		const circumference = 2 * Math.PI * 13;
		const offset = circumference * (1 - (points - 1) / totalPoints);
		const nextOffset = circumference * (1 - points / totalPoints);

		if (!ring) {
			ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			ring.setAttribute('id', id);
			ring.setAttribute('class', `${cell.factory.type} cell-progress-ring`);
			ring.setAttribute('cx', cell.x.toString());
			ring.setAttribute('cy', cell.y.toString());
			ring.style.strokeDasharray = circumference.toString();
			this.svgElement.appendChild(ring);
		}
		ring.style.strokeDashoffset = offset.toString();

		setTimeout(() => {
			const ring = document.getElementById(id) as SVGCircleElement | null;
			if (ring) {
				ring.style.strokeDashoffset = nextOffset.toString();
			}
		});
	}

	public displayIncinerationAnimation(x: number, y: number, level: BallLevel): void {
		const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		circle.setAttribute('class', `resource-ball lvl-${level} anim-incinerate`);
		circle.setAttribute('cx', x.toString());
		circle.setAttribute('cy', y.toString());
		circle.setAttribute('r', '10');
		circle.style.transformOrigin = `${x}px ${y}px`;
		this.svgElement.appendChild(circle);
		setTimeout(() => circle.remove(), 600);
	}

	public getFactoryLevelHTML(
		economy: EconomyManager,
		requiredTechnologyId: TechnologyId,
		factory: Factory,
		specs: Iterable<{ name: string; before: string; after: string }>,
	): string {
		let upgradeButtonMarkup = '';

		const cost = factory.upgradeCost;
		if (cost !== +Infinity && economy.isTechnologyAcquired(requiredTechnologyId)) {
			const isDisabled = economy.getEnergy() < factory.upgradeCost;

			const specsHtml = Array.from(specs)
				.map(
					spec => `
				<div class="upgrade-info-spec-column">
					<div class="upgrade-info-spec-label">Current (Lvl ${factory.level})</div>
					<div class="upgrade-info-spec-row"><span>${spec.name}:</span><span>${spec.before}</span></div>
				</div>
				<div class="upgrade-info-spec-column">
					<div class="upgrade-info-spec-label">Upgraded (Lvl ${factory.level + 1})</div>
					<div class="upgrade-info-spec-row"><span>${spec.name}:</span><span>${spec.after}</span></div>
				</div>
			`,
				)
				.join('');

			upgradeButtonMarkup = `
				<button onclick="event.stopPropagation();window.gameBoard.selectedCell.factory.upgrade(window.gameBoard, window.gameBoard)" class="upgrade-icon-btn" ${isDisabled ? 'disabled' : ''}>
					${Icons.upgrade}
					<div class="info-panel">
						<div class="info-panel-title">${factory.name.toUpperCase()} UPGRADE</div>
						<div class="info-panel-cost ${isDisabled ? 'unaffordable' : ''}">${isDisabled ? `${Icons.warning} ` : ''}${Icons.energy} ${cost.toLocaleString()}</div>
						<div class="info-panel-specs">
							${specsHtml}
						</div>
					</div>
				</button>
			`;
		}

		return `<span class="factory-level">Lvl ${factory.level}</span>${upgradeButtonMarkup}`;
	}

	public getFactoryDemolishButtonHTML(economy: EconomyManager, factory: Factory): string {
		const isDisabled = factory.type === 'generator' && economy.getFactoryCount(factory.type) <= 1;
		const disabled = isDisabled ? 'disabled' : '';

		return `
			<button onclick="event.stopPropagation();window.gameBoard.startDemolition()" class="tray-action-btn btn-action-demolish" ${disabled}>
				${Icons.demolish} Demolish
				<div class="info-panel">
					<div class="info-panel-title">REFUND</div>
					<div class="info-panel-cost">${Icons.energy} ${factory.totalCost.toLocaleString()}</div>
				</div>
			</button>
		`;
	}

	public isTechnologyAcquired(tech: TechnologyId): boolean {
		return this.acquiredTechs.has(tech);
	}

	public acquireTechnology(tech: TechnologyId): void {
		this.acquiredTechs.add(tech);
		this.refreshTechnologyHUD();
	}

	public startResearch(tech: TechnologyId): boolean {
		if (this.researchingTech !== null) return false;
		this.researchingTech = tech;
		this.researchTimer = 0;
		return true;
	}

	public getResearchingTechnology(): TechnologyId | null {
		return this.researchingTech;
	}

	public getFactoryCount(type: FactoryType): number {
		let count = 0;
		this.cells.forEach(cell => {
			if (cell.factory.type === type) {
				count++;
			}
		});
		return count;
	}

	public getResearchProgress(): number {
		return this.researchTimer;
	}

	private tryBallMove(move: BallMove, initialBall: Ball, seen: Set<BallId> = new Set<BallId>()): boolean {
		seen.add(move.ball.id);
		const blockingBall = move.to.ball;
		if (null !== blockingBall) {
			if (!seen.has(blockingBall.id)) {
				if (blockingBall.move !== null) return false; // the blocking ball has already moved.
				let success = false;
				for (const blockingBallMove of blockingBall.moves) {
					success = this.tryBallMove(blockingBallMove, initialBall, seen);
					if (success) break;
				}
				if (!success) return false; // impossible to move the blocking ball
				if (move.to.ball !== null && move.to.ball.move !== null) return false; // some other ball has taken the slot!
			}
		}
		if (null !== move.from) {
			if (move.from.ball?.id === move.ball.id) {
				move.from.ball = null;
			}
		}
		move.to.ball = move.ball; // move or spawn ball
		move.ball.slot = move.to;
		move.ball.move = move;

		return true;
	}

	private async gameLoop(timestamp: number): Promise<void> {
		if (!this.lastTickTime) this.lastTickTime = timestamp - this.tickInterval;
		const elapsed = timestamp - this.lastTickTime;

		if (elapsed >= this.tickInterval) {
			this.lastTickTime = timestamp;
			this.tickCounter++;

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
					this.tryBallMove(move, move.ball);
				}
			}

			// 3. Apply moves
			for (const cell of this.cells.values()) {
				cell.factory.altTick(this, this);
			}

			// const intendedMovements = new Map<string, string>();
			// const targetCompetitors = new Map<string, string[]>();
			// const pulledBalls = new Set<string>();
			//
			// // PHASE 0: Handle Crane Pulling (highest priority)
			// this.cells.forEach(cell => {
			// 	if (cell.factory.type === 'crane') {
			// 		const crane = cell.factory as any;
			// 		const pullCoord = this.getNeighborCoordinate(cell.q, cell.r, crane.getPullOrientation());
			// 		const pullId = `hex_${pullCoord.q}_${pullCoord.r}`;
			// 		const sourceCell = this.cells.get(pullId);
			//
			// 		if (sourceCell && sourceCell.factory.balls.length > 0) {
			// 			const pulledBall = sourceCell.factory.balls[0];
			// 			// Mark the ball as pulled so source factory doesn't process it
			// 			(pulledBall as any).pulledThisTick = true;
			// 			pulledBalls.add(pulledBall.id);
			// 			// Register intention to transfer to crane
			// 			intendedMovements.set(pullId, cell.id);
			// 			if (!targetCompetitors.has(cell.id)) targetCompetitors.set(cell.id, []);
			// 			targetCompetitors.get(cell.id)?.push(pullId);
			// 		}
			// 	}
			// });
			//
			// // PHASE 1: Route Transport Path Objectives
			// this.cells.forEach(cell => {
			// 	const factory = cell.factory;
			//
			// 	// Query if the factory wants to push items down its active orientation vector
			// 	// Skip if the first ball was pulled by a crane
			// 	if (factory.hasBallToPush(cell.factory.balls) && !(cell.factory.balls[0] as any).pulledThisTick) {
			// 		const targetCell = isOrientable(factory) ? this.getNeighborCell(cell, factory.pushOrientation) : null;
			//
			// 		if (null !== targetCell) {
			// 			const targetFactory = targetCell.factory;
			//
			// 			// Check if the downstream module is willing to accept this specific entity type
			// 			if (targetFactory.canAcceptBall(targetCell.factory.balls, cell.factory.balls[0], targetCell.id)) {
			// 				intendedMovements.set(cell.id, targetCell.id);
			// 				if (!targetCompetitors.has(targetCell.id)) targetCompetitors.set(targetCell.id, []);
			// 				targetCompetitors.get(targetCell.id)?.push(cell.id);
			// 			}
			// 		}
			// 	}
			// });
			//
			// // PHASE 2: Arbitrate Crossroad Merge Collision Battles
			// const filteredMovements = new Map<string, string>();
			// intendedMovements.forEach((targetId, sourceId) => {
			// 	const competitors = targetCompetitors.get(targetId)!;
			// 	// Deterministic string sort tie-breaker creates a stable round-robin sequence
			// 	if (competitors.length === 1 || sourceId === competitors.sort()[0]) {
			// 		filteredMovements.set(sourceId, targetId);
			// 	}
			// });
			//
			// // PHASE 3: Evaluate Structural Capacities Downstream (Backpressure Propagation)
			// const approvedMovements = new Map<string, string>();
			// let movementsChanged = true;
			//
			// while (movementsChanged) {
			// 	movementsChanged = false;
			//
			// 	filteredMovements.forEach((targetId, sourceId) => {
			// 		if (!approvedMovements.has(sourceId)) {
			// 			const targetCell = this.cells.get(targetId)!;
			// 			const targetFactory = targetCell.factory;
			//
			// 			let incomingCount = 0;
			// 			approvedMovements.forEach(tId => {
			// 				if (tId === targetId) incomingCount++;
			// 			});
			//
			// 			// Use getIncomingCapacity to check if there's room for the incoming ball
			// 			const availableCapacity = targetFactory.getIncomingCapacity(targetCell.factory.balls, targetCell.id);
			//
			// 			// Check if adding this incoming ball plus already-approved incoming exceeds capacity
			// 			if (incomingCount + 1 <= availableCapacity) {
			// 				approvedMovements.set(sourceId, targetId);
			// 				movementsChanged = true;
			// 			}
			// 		}
			// 	});
			// }
			//
			// // Lock Resolution Passes (Circular Buffer Deadlock Breaks)
			// // Allows full rings of completely filled conveyor belts to rotate simultaneously
			// filteredMovements.forEach((_startTargetId, startSourceId) => {
			// 	if (!approvedMovements.has(startSourceId)) {
			// 		const path = new Set<string>();
			// 		let currentId = startSourceId;
			// 		let isLoop = false;
			// 		while (filteredMovements.has(currentId) && !approvedMovements.has(currentId)) {
			// 			path.add(currentId);
			// 			const nextId = filteredMovements.get(currentId)!;
			// 			if (nextId === startSourceId) {
			// 				isLoop = true;
			// 				break;
			// 			}
			// 			if (path.has(nextId)) break;
			// 			currentId = nextId;
			// 		}
			// 		if (isLoop) {
			// 			path.forEach(id => {
			// 				approvedMovements.set(id, filteredMovements.get(id)!);
			// 			});
			// 		}
			// 	}
			// });
			//
			// // PHASE 4: Execute Transport Dispatches (Shift Moving Pieces)
			// this.cells.forEach(c => {
			// 	c.factory.nextTickBalls = [];
			// });
			// this.cells.forEach(cell => {
			// 	cell.factory.balls.forEach((ball, idx) => {
			// 		if (idx === 0 && approvedMovements.has(cell.id)) {
			// 			const targetCell = this.cells.get(approvedMovements.get(cell.id)!)!;
			// 			// Stamp sourceId so the front-end can calculate interpolation paths
			// 			const newBall: any = new Ball(ball.level, ball.id);
			// 			newBall.sourceId = cell.id;
			// 			if ((ball as any).absorbAnimationStarted) {
			// 				newBall.absorbAnimationStarted = true;
			// 			}
			// 			targetCell.factory.nextTickBalls.push(newBall);
			// 		} else {
			// 			const newBall: any = new Ball(ball.level, ball.id);
			// 			if ((ball as any).absorbAnimationStarted) {
			// 				newBall.absorbAnimationStarted = true;
			// 			}
			// 			cell.factory.nextTickBalls.push(newBall);
			// 		}
			// 	});
			// });
			//
			// // PHASE 5: Process Internal Module Logical Operations (Ticks & Mutations)
			// this.cells.forEach(cell => {
			// 	const factory = cell.factory;
			// 	const result = factory.tick(cell.id, this);
			//
			// 	cell.factory.nextTickBalls = result.updatedNextTickBalls;
			//
			// 	// DECENTRALIZED MUTATION INTERCEPTION
			// 	// Triggers when a blueprint timer finishes charging
			// 	if (result.triggerMutation) {
			// 		// Force the old factory to clear its own custom overlay nodes completely
			// 		cell.factory.cleanupVisualOverlay();
			//
			// 		Factory.create(result.triggerMutation).then(newFactory => {
			// 			cell.factory = newFactory;
			// 			cell.factory.balls = [];
			// 			cell.factory.nextTickBalls = [];
			//
			// 			this.refreshCellVisualState(cell);
			// 		});
			// 	}
			// });
			//
			// // Flush temporary buffers into active registries
			// this.cells.forEach(cell => {
			// 	cell.factory.balls = [...cell.factory.nextTickBalls];
			// });
			//
			// // Set frame residency anchors to prevent spawning animation loops from running endlessly
			// this.cells.forEach(cell => {
			// 	cell.factory.balls.forEach(ball => {
			// 		if (ball.sourceId === null) {
			// 			ball.sourceId = cell.id;
			// 		}
			// 	});
			// });

			// Handle research progress
			this.tickResearch();

			this.refreshEconomyHUD();
			this.renderSimulationOverlay();
			this.refreshMenu();
			this.refreshTechnologyHUD();
			this.saveGameState();
		}
		requestAnimationFrame(async ts => await this.gameLoop(ts));
	}

	private tickResearch(): void {
		if (this.researchingTech !== null) {
			const tech = TECHNOLOGIES[this.researchingTech];
			if (tech) {
				this.researchTimer++;
				if (this.researchTimer >= tech.researchTime) {
					this.acquireTechnology(this.researchingTech);
					this.researchingTech = null;
					this.researchTimer = 0;
				}
			}
		}
	}

	public incinerateBalls(): void {
		if (!this.selectedCell) return;
		const cell = this.selectedCell;

		let totalEnergy = 0;
		for (const slot of cell.factory.getSlots()) {
			const ball = slot.ball;
			if (null === ball) continue;
			totalEnergy += 10 ** ball.level;
			slot.ball = null;
			this.cleanupBallVisuals(ball.id);
		}

		if (totalEnergy === 0) return;

		this.refreshCellVisualState(this.selectedCell);
		this.displayFloatingText(Icons.energy, totalEnergy, cell.x, cell.y);
		this.addEnergy(totalEnergy);
		this.refreshEconomyHUD();
		this.refreshMenu();
		playManualIncinerationSound();
	}

	public startConstruction(factoryType: FactoryType): void {
		if (!this.selectedCell) return;
		const cell = this.selectedCell;
		if (cell.factory.type !== 'empty') return;
		const factory = cell.factory as EmptyFactory;
		factory.startConstruction(factoryType, this, this);
	}

	public cancelConstruction(): void {
		if (!this.selectedCell) return;
		const cell = this.selectedCell;
		if (cell.factory.type !== 'empty') return;
		const factory = cell.factory as EmptyFactory;
		factory.cancelConstruction(cell, this, this);
	}

	public startDemolition(): void {
		if (!this.selectedCell) return;
		const cell = this.selectedCell;
		if (cell.factory.type === 'empty') return;
		const originalFactory = cell.factory;
		const factory = new EmptyFactory(cell);
		cell.factory = factory;
		factory.startDemolition(cell, originalFactory, this, this);
	}

	private calculateHexPoints(cx: number, cy: number, size: number, cell: HexCell): string {
		const points: string[] = [];
		const q = cell.q;
		const r = cell.r;
		if (cell.cellLayout === 'playable') {
			for (let i = 0; i < 6; i++) {
				const angleRad = (Math.PI / 3) * i - Math.PI / 6;
				points.push(`${(cx + size * Math.cos(angleRad)).toFixed(1)},${(cy + size * Math.sin(angleRad)).toFixed(1)}`);
			}
		} else {
			let vertices: number[] = [0, 1, 2, 3];
			if ((q === -3 && r === -1) || (q === -4 && r === 1)) vertices = [0, 1, 2, 5];
			else if ((q === 1 && r === -4) || (q === -1 && r === -3)) vertices = [0, 1, 2, 3];
			else if ((q === 3 && r === -4) || (q === 4 && r === -3)) vertices = [1, 2, 3, 4];
			else if ((q === 4 && r === -1) || (q === 3 && r === 1)) vertices = [2, 3, 4, 5];
			else if ((q === 1 && r === 3) || (q === -1 && r === 4)) vertices = [0, 3, 4, 5];
			else if ((q === -4 && r === 3) || (q === -3 && r === 4)) vertices = [0, 1, 4, 5];
			for (const i of vertices) {
				const angleRad = (Math.PI / 3) * i - Math.PI / 6;
				points.push(`${(cx + size * Math.cos(angleRad)).toFixed(1)},${(cy + size * Math.sin(angleRad)).toFixed(1)}`);
			}
		}
		return points.join(' ');
	}

	public renderBaseGrid(): void {
		this.svgElement.innerHTML = '';
		this.cells.forEach(cell => {
			const isHalf = cell.cellLayout === 'half-cell';
			const points = this.calculateHexPoints(cell.x, cell.y, HEX_SIZE + (isHalf ? 0 : -2), cell);
			const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
			polygon.setAttribute('id', cell.id);
			polygon.setAttribute('points', points);
			polygon.setAttribute('class', isHalf ? 'hex-cell-half' : 'hex-cell');
			if (!isHalf)
				polygon.addEventListener('click', event => {
					event.stopPropagation();
					this.openFactoryMenu(cell);
				});
			this.svgElement.appendChild(polygon);
		});
	}

	public openFactoryMenu(cell: HexCell): void {
		// 1. FIX: Instantly strip the selection ring from whatever cell previously held it
		this.svgElement.querySelectorAll('.hex-cell.selected').forEach(el => {
			el.classList.remove('selected');
		});

		this.selectedCell = cell;

		// 2. FIX: Target the raw DOM polygon of the active hex and attach the glowing selection border
		const activePolygon = document.getElementById(cell.id);
		if (activePolygon) {
			activePolygon.classList.add('selected');
		}

		this.refreshMenu();

		// Fire off our CSS-driven upward translation slide ease
		this.menuElement.className = 'tray';
		this.menuElement.style.transform = 'translateY(0%)';
	}

	private closeFactoryMenu(): void {
		// 3. FIX: Strip the selection ring entirely when the control tray slides closed
		this.svgElement.querySelectorAll('.hex-cell.selected').forEach(el => {
			el.classList.remove('selected');
		});

		// Slide out beneath viewport edge seamlessly via pure CSS transitions
		this.menuElement.style.transform = 'translateY(100%)';
		this.selectedCell = null;
	}

	public rotateStructure(steps: number): void {
		if (!this.selectedCell) return;

		// FIX: Reject rotation instructions instantly if the module type doesn't support them
		if (!isOrientable(this.selectedCell.factory)) return;

		this.selectedCell.factory.pushOrientation = (this.selectedCell.factory.pushOrientation + steps + 6) % 6;

		this.refreshCellVisualState(this.selectedCell);
		this.selectedCell.factory.renderVisualOverlay(this);
		this.refreshMenu();
		playRotateSound();
	}

	private setupGlobalClickCloser(): void {
		document.addEventListener('click', e => {
			if (!this.menuElement.contains(e.target as Node)) {
				this.closeFactoryMenu();
			}
		});
	}
	public refreshCellVisualState(cell: HexCell): void {
		const poly = document.getElementById(cell.id);
		if (!poly) return;
		const isSelected = poly.classList.contains('selected');
		poly.setAttribute('class', `${cell.cellLayout === 'half-cell' ? 'hex-cell-half' : 'hex-cell'} ${cell.factory.type}${isSelected ? ' selected' : ''}`);
	}

	public renderSimulationOverlay(): void {
		this.cells.forEach(cell => {
			this.refreshCellVisualState(cell);
			cell.factory.renderVisualOverlay(this);

			for (const slot of cell.factory.getSlots()) {
				const ball = slot.ball;
				if (null === ball) continue;

				if (cell.factory.absorbsBalls) {
					if (ball.move === null) {
						continue; // don't render absorbed balls, unless when just moved
					}
				}

				const ballId = `ball_${ball.id}`;
				let ballElement = document.getElementById(ballId) as SVGCircleElement | null;
				const origin = ball.move?.from?.cell ?? cell;
				const spawn = ball.move !== null && ball.move.from === null;
				if (null === ballElement) {
					ballElement = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
					ballElement.setAttribute('id', ballId);
					ballElement.setAttribute('class', `resource-ball lvl-${ball.level}`);
					ballElement.setAttribute('cx', `${origin.x}`);
					ballElement.setAttribute('cy', `${origin.y}`);
					ballElement.setAttribute('r', `${spawn ? '1' : '10'}`);
					ballElement.addEventListener('click', (event: MouseEvent) => {
						event.stopPropagation();
						ball.incinerateManually(this, this);
					});
					this.svgElement.appendChild(ballElement);
				}
				ballElement.style.transformOrigin = `${cell.x}px ${cell.y}px`;

				switch (ball.move?.type) {
					case 'spawn':
						ballElement.classList.add('anim-ball-spawn');
						ballElement.setAttribute('r', `10`);
						setTimeout(() => ballElement.classList.remove('anim-ball-spawn'), 500);
						break;
					case 'push':
					case 'pull':
						if (ball.move?.to?.cell.factory.absorbsBalls) {
							ballElement.classList.add('anim-transfer-absorb');
							setTimeout(() => ballElement.remove(), 500);
						}
						setTimeout(() => {
							ballElement.setAttribute('cx', `${cell.x}`);
							ballElement.setAttribute('cy', `${cell.y}`);
						}, 0);
						break;
					case 'burn':
					case 'implode':
					case 'react':
						ballElement.classList.add('anim-incinerate');
						setTimeout(() => ballElement.remove(), 500);
						break;
				}
			}

			// 2. Render standard item transit paths uniformly
			// cell.factory.balls.forEach((ball, index) => {
			// 	// For absorbing factories, don't render the ball visually (it's absorbed)
			// 	if (cell.factory.absorbsBalls && ball.sourceId === cell.id) {
			// 		return;
			// 	}
			//
			// 	// For other factories, render normally
			// 	const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			// 	const ballId = `ball_${ball.id}`;
			// 	c.setAttribute('id', ballId);
			// 	c.setAttribute('class', `resource-ball lvl-${ball.level}`);
			//
			// 	// Interactive manual incineration
			// 	c.addEventListener('click', (event: MouseEvent) => {
			// 		event.stopPropagation();
			// 		ball.incinerateManually(cell, this, this);
			// 	});
			//
			// 	this.svgElement.appendChild(c);
			//
			// 	// Only apply offset if balls are visible on top (not absorbed)
			// 	let offsetX = 0;
			// 	if (cell.factory.balls.length > 1 && !cell.factory.absorbsBalls) {
			// 		offsetX = (index - (cell.factory.balls.length - 1) / 2) * 6;
			// 	}
			//
			// 	const fx = x + offsetX;
			// 	const fy = y;
			//
			// 	// Track visual transitions or local generator spawns smoothly
			// 	if (ball.sourceId && ball.sourceId !== cell.id) {
			// 		// Standard Slide Animation (sourceId indicates it just arrived from another cell)
			// 		const src = this.cells.get(ball.sourceId);
			// 		if (src) {
			// 			const sp = this.hexToPixel(src.q, src.r);
			// 			c.setAttribute('cx', sp.x.toString());
			// 			c.setAttribute('cy', sp.y.toString());
			// 			c.setAttribute('r', '10');
			//
			// 			// Set transform origins dynamically so hover states scale from the absolute center
			// 			c.style.transformOrigin = `${fx}px ${fy}px`;
			//
			// 			setTimeout(() => {
			// 				// Move circle to destination
			// 				c.setAttribute('cx', fx.toString());
			// 				c.setAttribute('cy', fy.toString());
			//
			// 				// If factory absorbs balls, apply the combined transfer+absorb animation
			// 				if (cell.factory.absorbsBalls) {
			// 					c.classList.add('anim-transfer-absorb');
			// 					// Override transition timing for combined animation (500ms total for movement + shrink)
			// 					c.style.transition = 'cx 0.5s cubic-bezier(0.25, 1, 0.5, 1), cy 0.5s cubic-bezier(0.25, 1, 0.5, 1), filter 0.15s ease';
			// 					// Track animation with proper element ID
			// 					this.animatingBalls.set(ball.id, {
			// 						elementId: ballId,
			// 						startTime: performance.now(),
			// 					});
			// 					// Clean up after animation completes (500ms)
			// 					setTimeout(() => {
			// 						c.remove();
			// 						this.animatingBalls.delete(ball.id);
			// 					}, 500);
			// 				}
			//
			// 				// Update sourceId to mark transfer as complete
			// 				ball.sourceId = cell.id;
			// 			}, 0);
			// 		}
			// 	} else if (ball.sourceId === null && cell.factory.type === 'generator') {
			// 		// Generator Spawning Path (sourceId === null indicates freshly generated)
			// 		c.setAttribute('cx', fx.toString());
			// 		c.setAttribute('cy', fy.toString());
			// 		c.setAttribute('r', '10');
			// 		c.classList.add('anim-ball-spawn');
			// 		c.style.transformOrigin = `${fx}px ${fy}px`;
			// 		// Mark animation as done by setting sourceId to current cell
			// 		ball.sourceId = cell.id;
			// 	} else {
			// 		// Stationary / Resting Path
			// 		c.setAttribute('cx', fx.toString());
			// 		c.setAttribute('cy', fy.toString());
			// 		c.setAttribute('r', '10');
			//
			// 		// FIX: Maps the transform point for resting items so mouse scales remain perfectly centered
			// 		c.style.transformOrigin = `${fx}px ${fy}px`;
			// 	}
			// });
		});
	}

	private initializeDefaultState(): void {
		this.totalEnergy = 0;
		this.totalKnowledge = 0;
		this.acquiredTechs = new Set([...DEFAULT_ACQUIRED_TECHS]);
		const centerCell = this.cells.get('hex_0_0');
		if (centerCell) {
			centerCell.factory = new GeneratorFactory(centerCell);
		}
	}

	private async loadGameState(): Promise<boolean> {
		const json = localStorage.getItem('hexGameState');
		if (null === json) return false;
		const data = tryObject(JSON.parse(json)) ?? null;
		if (null === data) return false;

		this.totalEnergy = tryNumber(data.energy) ?? 0;
		this.totalKnowledge = tryNumber(data.knowledge) ?? 0;
		this.researchingTech = tryTechnologyId(data.researchingTech) ?? null;
		this.researchTimer = tryNumber(data.researchTimer) ?? 0;
		this.acquiredTechs = new Set([
			...(tryArray(data.acquiredTechs) ?? []).map(data => tryTechnologyId(data)).filter(x => x !== undefined),
			...DEFAULT_ACQUIRED_TECHS,
		]);

		for (const cellData of (tryArray(data.cells) ?? []).map(tryObject)) {
			if (undefined === cellData) continue;
			const id = tryString(cellData.id);
			if (undefined === id) continue;
			const cell = this.cells.get(id);
			if (undefined === cell) continue;
			cell.factory = await Factory.deserialize(tryObject(cellData.factory) ?? {}, cell);
		}
		return true;
	}

	private saveGameState(): void {
		const state = {
			energy: this.totalEnergy,
			knowledge: this.totalKnowledge,
			acquiredTechs: Array.from(this.acquiredTechs),
			researchingTech: this.researchingTech,
			researchTimer: this.researchTimer,
			cells: Array.from(this.cells.entries()).map(([id, cell]) => ({
				id,
				factory: cell.factory.serialize(),
			})),
		};
		localStorage.setItem('hexGameState', JSON.stringify(state));
	}
}

window.addEventListener('DOMContentLoaded', () => {
	// biome-ignore lint/suspicious/noExplicitAny: let's accept this one.
	(window as any).gameBoard = new HexBoard('game-board', 'factory-menu');
});
