import type { BallId, BallLevel } from './ball';
import type { Economy } from './economy';
import type { Factory } from './factories/_factory';
import type { HexBoard } from './hexBoard';
import type { HexCell } from './hexCell';
import type { TechnologyId } from './technologies';
import { HEX_SIZE } from './hexCell';
import { Icons } from './icons';
import { closeRecipeDrawer } from './recipeDrawer';
import { openResearchModal, refreshResearchModal } from './researchModal';
import { TECHNOLOGIES } from './technologies';

export class Graphics {
	public readonly svgElement: SVGElement;
	public readonly hexSize: number = HEX_SIZE;

	private readonly menuElement: HTMLElement;
	private readonly board: HexBoard;
	private readonly economy: Economy;
	public readonly baseGridLayer: SVGGElement;
	public readonly cellOverlaysLayer: SVGGElement;
	public readonly ballsLayer: SVGGElement;
	public readonly floatingTextsLayer: SVGGElement;

	private selectedCell: HexCell | null = null;
	private readonly animatingBalls: Map<string, { elementId: string; startTime: number }> = new Map();
	private snapshotMenuContent: string = '';
	private snapshotEconomyHUDContent: string = '';
	private snapshotTechnologyHUDContent: string = '';

	public constructor(svgId: string, menuId: string, board: HexBoard, economy: Economy) {
		this.svgElement = document.getElementById(svgId) as unknown as SVGElement;
		this.menuElement = document.getElementById(menuId) as unknown as HTMLElement;
		this.board = board;
		this.economy = economy;
		this.baseGridLayer = document.getElementById('layer-base-grid') as unknown as SVGGElement;
		this.cellOverlaysLayer = document.getElementById('layer-cell-overlays') as unknown as SVGGElement;
		this.ballsLayer = document.getElementById('layer-balls') as unknown as SVGGElement;
		this.floatingTextsLayer = document.getElementById('layer-floating-texts') as unknown as SVGGElement;
		this.setupGlobalClickCloser();
	}

	public getSelectedCell(): HexCell | null {
		return this.selectedCell;
	}

	public renderBaseGrid(): void {
		this.baseGridLayer.innerHTML = '';
		this.board.cells.forEach(cell => {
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
			this.baseGridLayer.appendChild(polygon);
		});
	}

	public openFactoryMenu(cell: HexCell): void {
		this.svgElement.querySelectorAll('.hex-cell.selected').forEach(el => {
			el.classList.remove('selected');
		});

		closeRecipeDrawer();
		this.selectedCell = cell;

		const activePolygon = document.getElementById(cell.id);
		if (activePolygon !== null) {
			activePolygon.classList.add('selected');
		}

		this.refreshMenu();

		this.menuElement.className = 'tray';
		this.menuElement.style.transform = 'translateY(0%)';
	}

	private closeFactoryMenu(): void {
		this.svgElement.querySelectorAll('.hex-cell.selected').forEach(el => {
			el.classList.remove('selected');
		});

		closeRecipeDrawer();
		this.menuElement.style.transform = 'translateY(100%)';
		this.selectedCell = null;
	}

	private setupGlobalClickCloser(): void {
		document.addEventListener('click', e => {
			if (!this.menuElement.contains(e.target as Node)) {
				this.closeFactoryMenu();
			}
		});
	}

	public tick(): void {
		this.refreshEconomyHUD();
		this.renderSimulationOverlay();
		this.refreshMenu();
		this.refreshTechnologyHUD();
	}

	public refreshMenu(): void {
		if (this.selectedCell !== null) {
			const newMenuHTML = this.selectedCell.factory.getMenuHTML(this.economy, this);
			if (newMenuHTML !== this.snapshotMenuContent) {
				this.menuElement.innerHTML = newMenuHTML;
				this.snapshotMenuContent = newMenuHTML;
			}
		}
	}

	public refreshEconomyHUD(): void {
		const economyHud = document.getElementById('economy-hud');
		if (economyHud !== null) {
			const economyHtml = `
				<div class="economy-item energy">
					<span>${Icons.energy}</span>
					<span>${this.economy.getEnergy().toLocaleString()}</span>
				</div>
				<div class="economy-item knowledge">
					<span>${Icons.knowledge}</span>
					<span>${this.economy.getKnowledge().toLocaleString()}</span>
				</div>
			`;
			if (economyHtml !== this.snapshotEconomyHUDContent) {
				economyHud.innerHTML = economyHtml;
				this.snapshotEconomyHUDContent = economyHtml;
			}
		}

		const mainHudEl = document.querySelector('.hud');
		if (mainHudEl !== null) {
			mainHudEl.classList.toggle('researching', this.economy.getResearchingTechnology() !== null);
		}
	}

	public flashEconomyHUD(): void {
		const hudElement = document.querySelector('.hud');
		if (hudElement !== null) {
			hudElement.classList.add('flash');
			setTimeout(() => hudElement.classList.remove('flash'), 1000);
		}
	}

	public refreshTechnologyHUD(): void {
		refreshResearchModal(this.economy, this);

		const totalTechs = Object.keys(TECHNOLOGIES).length;
		const acquiredCount = this.economy.getAcquiredTechCount();

		const technologyHud = document.getElementById('technology-hud');
		if (technologyHud !== null) {
			const technologyHtml = `
				<button class="tech-tree-btn" id="tech-tree-btn">
					${Icons.technology}
					<span class="tech-counter">${acquiredCount}/${totalTechs}</span>
				</button>
			`;
			if (technologyHtml !== this.snapshotTechnologyHUDContent) {
				technologyHud.innerHTML = technologyHtml;
				this.snapshotTechnologyHUDContent = technologyHtml;

				const techTreeBtn = document.getElementById('tech-tree-btn');
				if (techTreeBtn !== null) {
					techTreeBtn.onclick = () => {
						const existingModal = document.getElementById('research-modal-overlay');
						if (existingModal !== null) {
							existingModal.remove();
						} else {
							openResearchModal(this.economy, this);
						}
					};
				}
			}
		}

		const mainHudEl = document.querySelector('.hud');
		if (mainHudEl !== null) {
			mainHudEl.classList.toggle('researching', this.economy.getResearchingTechnology() !== null);
		}

		const appContainer = document.getElementById('app-container');
		if (appContainer === null) return;

		let researchDrawer = document.getElementById('research-drawer') as HTMLElement | null;

		const researchingTechId = this.economy.getResearchingTechnology();
		if (researchingTechId !== null) {
			const tech = TECHNOLOGIES[researchingTechId];
			if (tech !== undefined) {
				if (researchDrawer === null) {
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
						const cancelledTechId = this.economy.cancelResearch();
						if (cancelledTechId !== null) {
							const cancelledTech = TECHNOLOGIES[cancelledTechId];
							if (cancelledTech !== undefined) {
								this.economy.addKnowledge(cancelledTech.cost);
								this.refreshEconomyHUD();
							}
						}
						this.refreshTechnologyHUD();
					};

					header.appendChild(label);
					header.appendChild(cancelBtn);

					researchDrawer.appendChild(progressBar);
					researchDrawer.appendChild(header);
					appContainer.appendChild(researchDrawer);
				}

				const label = document.getElementById('research-drawer-label') as HTMLElement | null;
				const progressFill = document.getElementById('research-drawer-progress-fill') as HTMLElement | null;

				if (label !== null) {
					label.textContent = tech.name;
				}

				if (progressFill !== null) {
					const progressPercent = ((this.economy.getResearchTimer() + 1) / tech.researchTime) * 100;
					setTimeout(() => (progressFill.style.width = `${progressPercent}%`), 0);
				}
			}
		} else {
			researchDrawer?.remove();
		}
	}

	public renderSimulationOverlay(): void {
		this.board.cells.forEach(cell => {
			this.refreshCellVisualState(cell);
			cell.factory.renderVisualOverlay(this);

			for (const slot of cell.factory.getSlots()) {
				const ball = slot.ball;
				if (ball === null) continue;

				if (!slot.isOverlay) {
					if (ball.move === null) {
						continue;
					}
				}

				const ballId = `ball_${ball.id}`;
				let ballElement = document.getElementById(ballId) as SVGCircleElement | null;
				const origin = ball.move?.from?.cell ?? cell;
				const spawn = ball.move !== null && ball.move.from === null;
				if (ballElement === null) {
					ballElement = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
					ballElement.setAttribute('id', ballId);
					ballElement.setAttribute('class', `resource-ball lvl-${ball.level}`);
					ballElement.setAttribute('cx', `${origin.x}`);
					ballElement.setAttribute('cy', `${origin.y}`);
					ballElement.setAttribute('r', `${spawn ? '1' : '10'}`);
					ballElement.addEventListener('click', (event: MouseEvent) => {
						event.stopPropagation();
						ball.incinerateManually(this.economy, this);
					});
					this.ballsLayer.appendChild(ballElement);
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
						if (ball.move?.to?.isOverlay === false) {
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
		});
	}

	public refreshCellVisualState(cell: HexCell): void {
		const poly = document.getElementById(cell.id);
		if (poly === null) return;
		const isSelected = poly.classList.contains('selected');
		poly.setAttribute('class', `${cell.cellLayout === 'half-cell' ? 'hex-cell-half' : 'hex-cell'} ${cell.factory.type}${isSelected ? ' selected' : ''}`);
	}

	public cleanupBallVisuals(ballId: BallId): void {
		const anim = this.animatingBalls.get(ballId);
		if (anim !== undefined) {
			const elem = document.getElementById(anim.elementId);
			if (elem !== null) elem.remove();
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
		this.floatingTextsLayer.appendChild(animGroup);

		if (icon !== null) {
			const iconWrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			iconWrapper.innerHTML = icon;
			iconWrapper.setAttribute('x', '0');
			iconWrapper.setAttribute('y', '0');
			contentGroup.appendChild(iconWrapper);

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
		if (starTextElement !== null) {
			starTextElement.textContent = '★'.repeat(level);
		} else {
			starTextElement = document.createElementNS('http://www.w3.org/2000/svg', 'text');
			starTextElement.setAttribute('id', id);
			starTextElement.setAttribute('class', `${cell.factory.type} cell-stars`);
			starTextElement.setAttribute('x', cell.x.toString());
			starTextElement.setAttribute('y', (cell.y + HEX_SIZE * 0.5).toString());
			starTextElement.textContent = '★'.repeat(level);
			this.cellOverlaysLayer.appendChild(starTextElement);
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

		if (arr !== null) {
			arr.setAttribute('points', points);
		} else {
			arr = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
			arr.setAttribute('id', id);
			arr.setAttribute('class', `${cell.factory.type} cell-push-arrow`);
			arr.setAttribute('points', points);
			this.cellOverlaysLayer.appendChild(arr);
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

		if (arr !== null) {
			arr.setAttribute('points', points);
		} else {
			arr = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
			arr.setAttribute('id', id);
			arr.setAttribute('class', `${cell.factory.type} pull-orientation-arrow`);
			arr.setAttribute('points', points);
			arr.setAttribute('fill', '#a83838');
			this.cellOverlaysLayer.appendChild(arr);
		}
	}

	public renderCellIcon(id: string, cell: HexCell, icon: string): void {
		let iconGroup = document.getElementById(id) as SVGGElement | null;
		if (iconGroup !== null) {
			iconGroup.setAttribute('transform', `translate(${cell.x - 8}, ${cell.y - 8})`);
			iconGroup.innerHTML = icon;
		} else {
			iconGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			iconGroup.setAttribute('id', id);
			iconGroup.setAttribute('transform', `translate(${cell.x - 8}, ${cell.y - 8})`);
			iconGroup.setAttribute('class', `${cell.factory.type} cell-icon`);
			iconGroup.innerHTML = icon;
			this.cellOverlaysLayer.appendChild(iconGroup);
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

		if (group === null) {
			group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			group.setAttribute('id', id);
			this.cellOverlaysLayer.appendChild(group);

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
			if (fillRect !== null) {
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

		if (ring === null) {
			ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			ring.setAttribute('id', id);
			ring.setAttribute('class', `${cell.factory.type} cell-progress-ring`);
			ring.setAttribute('cx', cell.x.toString());
			ring.setAttribute('cy', cell.y.toString());
			ring.style.strokeDasharray = circumference.toString();
			this.cellOverlaysLayer.appendChild(ring);
		}
		ring.style.strokeDashoffset = offset.toString();

		setTimeout(() => {
			const r = document.getElementById(id) as SVGCircleElement | null;
			if (r !== null) {
				r.style.strokeDashoffset = nextOffset.toString();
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
		this.floatingTextsLayer.appendChild(circle);
		setTimeout(() => circle.remove(), 600);
	}

	public getFactoryLevelHTML(
		economy: Economy,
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
				<button onclick="event.stopPropagation();window.game.selectedCell.factory.upgrade(window.game.economy, window.game.graphics)" class="upgrade-icon-btn" ${isDisabled ? 'disabled' : ''}>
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

	public getFactoryDemolishButtonHTML(_economy: Economy, factory: Factory): string {
		const isDisabled = factory.type === 'generator' && this.board.getFactoryCount(factory.type) <= 1;
		const disabled = isDisabled ? 'disabled' : '';

		return `
			<button onclick="event.stopPropagation();window.game.selectedCell.startDemolition(window.game.economy,window.game.graphics)" class="tray-action-btn btn-action-demolish" ${disabled}>
				${Icons.demolish} Demolish
				<div class="info-panel">
					<div class="info-panel-title">REFUND</div>
					<div class="info-panel-cost">${Icons.energy} ${factory.totalCost.toLocaleString()}</div>
				</div>
			</button>
		`;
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
}
