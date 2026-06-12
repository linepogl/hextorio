import type { Economy } from './economy';
import type { ReactorFactory } from './factories/ReactorFactory';
import type { Graphics } from './graphics';
import type { Recipe } from './recipes';
import { Icons } from './icons';
import { RECIPES } from './recipes';

const DRAWER_ID = 'recipe-drawer';

function dotHTML(level: number): string {
	return `<span class="recipe-ball-dot lvl-${level}"></span>`;
}

export function recipeVisualHTML(recipe: Recipe | null): string {
	if (recipe === null) {
		return `<span class="recipe-visual"><span class="recipe-ball-dot recipe-ball-dot--empty"></span></span>`;
	}
	const inputHTML = recipe.input.map(dotHTML).join('<span>+</span>');
	return `<span class="recipe-visual">${inputHTML}<span>→</span>${dotHTML(recipe.output)}</span>`;
}

export function toggleRecipeDrawer(factory: ReactorFactory, economy: Economy, graphics: Graphics): void {
	const existing = document.getElementById(DRAWER_ID);
	if (existing !== null) {
		closeRecipeDrawer();
		return;
	}

	const drawer = document.createElement('div');
	drawer.id = DRAWER_ID;
	drawer.className = 'recipe-drawer';

	const noneBtn = document.createElement('button');
	noneBtn.type = 'button';
	noneBtn.className = `tray-action-btn${factory.activeRecipeId === null ? ' active' : ''}`;
	noneBtn.innerHTML = recipeVisualHTML(null);
	noneBtn.onclick = e => {
		e.stopPropagation();
		factory.changeRecipe(null, economy, graphics);
		closeRecipeDrawer();
	};
	drawer.appendChild(noneBtn);

	for (const [id, recipe] of Object.entries(RECIPES).filter(
		([id, r]) => r.input.length <= factory.capacity && (economy.hasAcquiredRecipe(id) || r.requirements.every(reqId => economy.hasAcquiredRecipe(reqId))),
	)) {
		const acquired = economy.hasAcquiredRecipe(id);
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = `tray-action-btn${factory.activeRecipeId === id ? ' active' : ''}${acquired ? '' : ' recipe-btn--locked'}`;
		const reactionTimeHTML = `<span class="recipe-reaction-time">${Icons.clock} ${recipe.reactionTime}</span>`;
		const metaHTML = acquired
			? `<span class="recipe-meta">${reactionTimeHTML}</span>`
			: `<span class="recipe-meta"><span class="recipe-cost">${Icons.knowledge} ${recipe.cost.toLocaleString()}</span>${reactionTimeHTML}</span>`;
		btn.innerHTML = `${recipeVisualHTML(recipe)}${metaHTML}`;
		btn.onclick = e => {
			e.stopPropagation();
			if (!acquired) {
				if (economy.getKnowledge() < recipe.cost) {
					graphics.flashEconomyHUD();
					return;
				}
				economy.deductKnowledge(recipe.cost);
				economy.acquireRecipe(id);
				graphics.refreshEconomyHUD();
			}
			factory.changeRecipe(id, economy, graphics);
			closeRecipeDrawer();
		};
		drawer.appendChild(btn);
	}

	document.getElementById('app-container')?.appendChild(drawer);
	requestAnimationFrame(() => drawer.classList.add('open'));
}

export function closeRecipeDrawer(): void {
	const drawer = document.getElementById(DRAWER_ID);
	if (drawer === null) return;
	drawer.classList.remove('open');
	drawer.addEventListener('transitionend', () => drawer.remove(), { once: true });
}
