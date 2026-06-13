import type { Economy } from './economy';
import type { Graphics } from './graphics';
import type { TechnologyId } from './technologies';
import { formatNumber, formatSeconds } from './formatting';
import { Icons } from './icons';
import { TECHNOLOGIES } from './technologies';

function computeTechDepths(): Map<TechnologyId, number> {
	const depths = new Map<TechnologyId, number>();

	// Initialize root nodes (no requirements)
	Object.entries(TECHNOLOGIES).forEach(([id, tech]) => {
		if (tech.requirements.length === 0) {
			depths.set(id as TechnologyId, 0);
		}
	});

	// Iterate until depths stabilize
	let changed = true;
	while (changed) {
		changed = false;
		Object.entries(TECHNOLOGIES).forEach(([id, tech]) => {
			const techId = id as TechnologyId;
			if (tech.requirements.length === 0) return;

			// Compute depth as 1 + max depth of all requirements
			const maxReqDepth = Math.max(...tech.requirements.map(req => depths.get(req) ?? -1));

			if (maxReqDepth >= 0) {
				const newDepth = maxReqDepth + 1;
				const oldDepth = depths.get(techId);
				if (oldDepth === undefined || newDepth > oldDepth) {
					depths.set(techId, newDepth);
					changed = true;
				}
			}
		});
	}

	return depths;
}

function getAvailableDependencies(techId: TechnologyId): ReadonlyArray<TechnologyId> {
	const tech = TECHNOLOGIES[techId];
	if (tech === undefined) return [];
	return tech.requirements;
}

export function openTechnologyModal(economy: Economy, graphics: Graphics): void {
	// Prevent multiple modals
	const existing = document.getElementById('technology-modal-overlay');
	if (existing) {
		existing.remove();
	}

	const depths = computeTechDepths();
	const rowMap = new Map<number, TechnologyId[]>();

	// Group techs by depth
	Object.keys(TECHNOLOGIES).forEach(id => {
		const depth = depths.get(id as TechnologyId) ?? 0;
		if (!rowMap.has(depth)) {
			rowMap.set(depth, []);
		}
		rowMap.get(depth)?.push(id as TechnologyId);
	});

	// Create modal overlay
	const overlay = document.createElement('div');
	overlay.id = 'technology-modal-overlay';
	overlay.className = 'technology-modal-overlay';

	// Create modal panel
	const modal = document.createElement('div');
	modal.className = 'technology-modal';

	// Header with close button
	const header = document.createElement('div');
	header.className = 'technology-modal-header';

	const closeBtn = document.createElement('button');
	closeBtn.className = 'technology-modal-close';
	closeBtn.textContent = '✕';
	closeBtn.onclick = () => overlay.remove();
	header.appendChild(closeBtn);

	modal.appendChild(header);

	// Tree container
	const container = document.createElement('div');
	container.className = 'research-tree-container';

	// Create SVG for dependency lines
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('class', 'tech-node-lines-svg');
	svg.setAttribute('width', '100%');
	svg.setAttribute('height', '100%');
	container.appendChild(svg);

	// Render rows and create tech nodes
	const rows = Array.from(rowMap.entries()).sort(([depthA], [depthB]) => depthA - depthB);

	rows.forEach(([_depth, techIds]) => {
		const row = document.createElement('div');
		row.className = 'research-tree-row';

		techIds.forEach(techId => {
			const tech = TECHNOLOGIES[techId];
			if (!tech) return;

			const node = document.createElement('button');
			node.className = 'tech-node';
			node.id = `tech-node-${techId}`;
			node.type = 'button';

			const iconEl = document.createElement('div');
			iconEl.className = 'tech-node-icon';
			iconEl.innerHTML = tech.icon;
			node.appendChild(iconEl);

			const nameEl = document.createElement('div');
			nameEl.className = 'tech-node-name';
			nameEl.textContent = tech.name;
			node.appendChild(nameEl);

			const specsEl = document.createElement('div');
			specsEl.className = 'tech-node-specs';
			specsEl.innerHTML = tech.specs.map(spec => `<div class="tech-spec">${spec}</div>`).join('');
			node.appendChild(specsEl);

			const costEl = document.createElement('div');
			costEl.className = 'tech-node-cost';
			const costText = `${Icons.knowledge} ${formatNumber(tech.cost)}`;
			const timeText = `${Icons.clock} ${formatSeconds(economy.getDevelopmentTimeFor(tech))}`;
			costEl.innerHTML = `${costText}${costText ? '<br/>' : ''}${timeText}`;
			node.appendChild(costEl);

			const badge = document.createElement('div');
			badge.className = 'tech-node-badge';
			badge.textContent = '✓ ACQUIRED';
			node.appendChild(badge);

			row.appendChild(node);
		});

		container.appendChild(row);
	});

	modal.appendChild(container);
	overlay.appendChild(modal);

	// Close on ESC
	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key === 'Escape') {
			overlay.remove();
			document.removeEventListener('keydown', onKeyDown);
		}
	};
	document.addEventListener('keydown', onKeyDown);

	// Close on backdrop click
	overlay.onclick = (e: MouseEvent) => {
		if (e.target === overlay) {
			overlay.remove();
			document.removeEventListener('keydown', onKeyDown);
		}
	};

	document.body.appendChild(overlay);

	// Draw dependency lines after layout
	setTimeout(() => {
		const containerRect = container.getBoundingClientRect();

		Object.entries(TECHNOLOGIES).forEach(([id, tech]) => {
			const techId = id as TechnologyId;
			const techNode = document.getElementById(`tech-node-${techId}`);
			if (!techNode) return;

			const techRect = techNode.getBoundingClientRect();
			const techX = techRect.left - containerRect.left + techRect.width / 2;
			const techY = techRect.top - containerRect.top + techRect.height / 2;

			// Draw lines to dependencies
			tech.requirements.forEach(depId => {
				const depNode = document.getElementById(`tech-node-${depId}`);
				if (!depNode) return;

				const depRect = depNode.getBoundingClientRect();
				const depX = depRect.left - containerRect.left + depRect.width / 2;
				const depY = depRect.top - containerRect.top + depRect.height / 2;

				const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
				line.setAttribute('x1', depX.toString());
				line.setAttribute('y1', depY.toString());
				line.setAttribute('x2', techX.toString());
				line.setAttribute('y2', techY.toString());
				line.setAttribute('class', 'tech-dependency-line');
				svg.appendChild(line);
			});
		});
	}, 0);

	// Update all tech node states
	refreshResearchModal(economy, graphics);
}

export function refreshResearchModal(economy: Economy, graphics: Graphics): void {
	const overlay = document.getElementById('technology-modal-overlay');
	if (!overlay) return;

	Object.entries(TECHNOLOGIES).forEach(([id, tech]) => {
		const techId = id as TechnologyId;
		const nodeElement = document.getElementById(`tech-node-${techId}`) as HTMLButtonElement | null;
		if (!nodeElement) return;

		const isAcquired = economy.isTechnologyAcquired(techId);
		const requiredDeps = getAvailableDependencies(techId);
		const allDepsAcquired = requiredDeps.every(depId => economy.isTechnologyAcquired(depId));
		const isAvailable = !isAcquired && allDepsAcquired;
		const hasEnoughKnowledge = economy.getKnowledge() >= tech.cost;
		const isResearching = economy.getDevelopingTechnology() === techId;
		const anyTechResearching = economy.getDevelopingTechnology() !== null;
		const canResearch = isAvailable && hasEnoughKnowledge && !anyTechResearching;

		// Update classes
		nodeElement.classList.remove('acquired', 'available', 'locked', 'researching');
		if (isAcquired) {
			nodeElement.classList.add('acquired');
		} else if (isResearching) {
			nodeElement.classList.add('researching');
		} else if (isAvailable) {
			nodeElement.classList.add('available');
		} else {
			nodeElement.classList.add('locked');
		}

		// Show/hide elements based on state
		const nameEl = nodeElement.querySelector('.tech-node-name') as HTMLElement | null;
		const specsEl = nodeElement.querySelector('.tech-node-specs') as HTMLElement | null;
		const costEl = nodeElement.querySelector('.tech-node-cost') as HTMLElement | null;
		const badgeEl = nodeElement.querySelector('.tech-node-badge') as HTMLElement | null;

		if (nameEl) {
			nameEl.style.display = isAcquired || isAvailable ? '' : 'none';
		}

		if (specsEl) {
			specsEl.style.display = isAcquired || isAvailable ? '' : 'none';
		}

		if (costEl) {
			costEl.style.display = isAvailable ? '' : 'none';
		}

		if (badgeEl) {
			badgeEl.style.display = isAcquired ? '' : 'none';
		}

		// Update disabled state and click handler
		nodeElement.disabled = !canResearch;
		nodeElement.onclick = canResearch
			? (e: MouseEvent) => {
					e.stopPropagation();
					economy.deductKnowledge(tech.cost);
					economy.startDevelopment(techId);
					graphics.refreshEconomyHUD();
					graphics.refreshTechnologyHUD();
					// Close the modal after starting research
					const overlay = document.getElementById('technology-modal-overlay');
					if (overlay) {
						overlay.remove();
					}
				}
			: null;
	});
}
