import type { JsonObject } from './_';
import type { RecipeId } from './recipes';
import type { TechnologyId } from './technologies';
import { tryArray, tryNumber, tryString } from './_';
import { DEFAULT_ACQUIRED_TECHS, TECHNOLOGIES, tryTechnologyId } from './technologies';

export class Economy {
	private energy: number = 0;
	private knowledge: number = 0;
	private acquiredTechs: Set<TechnologyId> = new Set(DEFAULT_ACQUIRED_TECHS);
	private acquiredRecipes: Set<RecipeId> = new Set();
	private researchingTech: TechnologyId | null = null;
	private researchTimer: number = 0;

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

	public startResearch(tech: TechnologyId): boolean {
		if (this.researchingTech !== null) return false;
		this.researchingTech = tech;
		this.researchTimer = 0;
		return true;
	}

	public cancelResearch(): TechnologyId | null {
		const tech = this.researchingTech;
		this.researchingTech = null;
		this.researchTimer = 0;
		return tech;
	}

	public getResearchingTechnology(): TechnologyId | null {
		return this.researchingTech;
	}

	public getResearchTimer(): number {
		return this.researchTimer;
	}

	public getAcquiredTechCount(): number {
		return this.acquiredTechs.size;
	}

	public tick(): void {
		if (this.researchingTech === null) return;
		const tech = TECHNOLOGIES[this.researchingTech];
		if (tech === undefined) return;
		this.researchTimer++;
		if (this.researchTimer >= tech.researchTime) {
			this.acquireTechnology(this.researchingTech);
			this.researchingTech = null;
			this.researchTimer = 0;
		}
	}

	public serialize(): JsonObject {
		return {
			energy: this.energy,
			knowledge: this.knowledge,
			acquiredTechs: Array.from(this.acquiredTechs),
			acquiredRecipes: Array.from(this.acquiredRecipes),
			researchingTech: this.researchingTech,
			researchTimer: this.researchTimer,
		};
	}

	public load(data: JsonObject): void {
		this.energy = tryNumber(data.energy) ?? 0;
		this.knowledge = tryNumber(data.knowledge) ?? 0;
		this.researchingTech = tryTechnologyId(data.researchingTech) ?? null;
		this.researchTimer = tryNumber(data.researchTimer) ?? 0;
		this.acquiredTechs = new Set([
			...(tryArray(data.acquiredTechs) ?? []).map(d => tryTechnologyId(d)).filter(x => x !== undefined),
			...DEFAULT_ACQUIRED_TECHS,
		]);
		this.acquiredRecipes = new Set((tryArray(data.acquiredRecipes) ?? []).map(d => tryString(d)).filter(x => x !== undefined));
	}
}
