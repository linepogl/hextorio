import type { JsonObject } from './_';
import type { RecipeId } from './recipes';
import type { Technology, TechnologyId } from './technologies';
import { tryArray, tryNumber, tryString } from './_';
import { DEFAULT_ACQUIRED_TECHS, TECHNOLOGIES, tryTechnologyId } from './technologies';

export class Economy {
	private energy: number = 0;
	private knowledge: number = 0;
	private acquiredTechs: Set<TechnologyId> = new Set(DEFAULT_ACQUIRED_TECHS);
	private acquiredRecipes: Set<RecipeId> = new Set();
	private developingTech: TechnologyId | null = null;
	private developmentTimer: number = 0;

	public addEnergy(amount: number): void {
		this.energy += amount;
	}
	public deductEnergy(amount: number): void {
		this.energy -= amount;
	}
	public getEnergy(): number {
		return this.energy;
	}

	public addKnowledge(amount: number): void {
		this.knowledge += amount;
	}
	public deductKnowledge(amount: number): void {
		this.knowledge -= amount;
	}
	public getKnowledge(): number {
		return this.knowledge;
	}

	public hasAcquiredRecipe(id: RecipeId): boolean {
		return this.acquiredRecipes.has(id);
	}

	public acquireRecipe(id: RecipeId): void {
		this.acquiredRecipes.add(id);
	}

	public isTechnologyAcquired(tech: TechnologyId): boolean {
		return this.acquiredTechs.has(tech);
	}

	public acquireTechnology(tech: TechnologyId): void {
		this.acquiredTechs.add(tech);
	}

	public startDevelopment(tech: TechnologyId): boolean {
		if (this.developingTech !== null) return false;
		this.developingTech = tech;
		this.developmentTimer = 0;
		return true;
	}

	public cancelDevelopment(): TechnologyId | null {
		const tech = this.developingTech;
		this.developingTech = null;
		this.developmentTimer = 0;
		return tech;
	}

	public getDevelopingTechnology(): TechnologyId | null {
		return this.developingTech;
	}

	public getDevelopmentTimer(): number {
		return this.developmentTimer;
	}

	public getDevelopmentTimeFor(tech: Technology): number {
		return Math.ceil(tech.developmentTime * this.getDevelopmentEfficiency());
	}

	public getDevelopmentEfficiency(): number {
		switch (true) {
			case this.acquiredTechs.has('technology_lvl5'):
				return 0.2;
			case this.acquiredTechs.has('technology_lvl4'):
				return 0.4;
			case this.acquiredTechs.has('technology_lvl3'):
				return 0.6;
			case this.acquiredTechs.has('technology_lvl2'):
				return 0.8;
			default:
				return 1;
		}
	}

	public getAcquiredTechCount(): number {
		return this.acquiredTechs.size;
	}

	public tick(): void {
		if (this.developingTech === null) return;
		const tech = TECHNOLOGIES[this.developingTech];
		if (tech === undefined) return;
		this.developmentTimer++;
		if (this.developmentTimer >= this.getDevelopmentTimeFor(tech)) {
			this.acquireTechnology(this.developingTech);
			this.developingTech = null;
			this.developmentTimer = 0;
		}
	}

	public serialize(): JsonObject {
		return {
			energy: this.energy,
			knowledge: this.knowledge,
			acquiredTechs: Array.from(this.acquiredTechs),
			acquiredRecipes: Array.from(this.acquiredRecipes),
			developingTech: this.developingTech,
			developmentTimer: this.developmentTimer,
		};
	}

	public load(data: JsonObject): void {
		this.energy = tryNumber(data.energy) ?? 0;
		this.knowledge = tryNumber(data.knowledge) ?? 0;
		this.developingTech = tryTechnologyId(data.developingTech) ?? null;
		this.developmentTimer = tryNumber(data.developmentTimer) ?? 0;
		this.acquiredTechs = new Set([
			...(tryArray(data.acquiredTechs) ?? []).map(d => tryTechnologyId(d)).filter(x => x !== undefined),
			...DEFAULT_ACQUIRED_TECHS,
		]);
		this.acquiredRecipes = new Set((tryArray(data.acquiredRecipes) ?? []).map(d => tryString(d)).filter(x => x !== undefined));
	}
}
