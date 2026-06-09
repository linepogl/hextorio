import type { BallLevel } from './ball';

export type RecipeId = BallLevel;

export interface Recipe {
	level: BallLevel;
	input: ReadonlyArray<BallLevel>;
}

export const RECIPES: Record<RecipeId, Recipe> = {
	1: { level: 1, input: [0, 0] },
	2: { level: 2, input: [1, 0, 0] },
	3: { level: 3, input: [2, 1, 0] },
	4: { level: 4, input: [3, 2, 1] },
	5: { level: 5, input: [4, 4] },
	6: { level: 6, input: [5, 4, 3, 2] },
};
