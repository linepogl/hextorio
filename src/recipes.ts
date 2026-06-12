import type { BallLevel } from './ball';

export type RecipeId = string;

export interface Recipe {
	id: RecipeId;
	cost: number;
	reactionTime: number;
	output: BallLevel;
	input: ReadonlyArray<BallLevel>;
	requirements: ReadonlyArray<RecipeId>;
}

export const RECIPES: Record<RecipeId, Recipe> = {
	level_2: { id: 'level_2', cost: 20, reactionTime: 5, output: 2, input: [1, 1], requirements: [] },

	level_3: { id: 'level_3', cost: 100, reactionTime: 6, output: 3, input: [2, 2, 2], requirements: ['level_1'] },
	level_3_a: { id: 'level_3_a', cost: 500, reactionTime: 7, output: 3, input: [2, 1, 1], requirements: ['level_2'] },
	level_3_b: { id: 'level_3_b', cost: 1_000, reactionTime: 8, output: 3, input: [1, 1, 1, 1], requirements: ['level_3a'], },
	level_3_c: { id: 'level_3_b', cost: 10_000, reactionTime: 7, output: 3, input: [1, 1, 1], requirements: ['level_3b'], },

	level_4: { id: 'level_4', cost: 1_000, reactionTime: 12, output: 4, input: [2, 1, 0], requirements: ['level_4'] },
	level_5: { id: 'level_5', cost: 10_000, reactionTime: 15, output: 5, input: [3, 2, 1], requirements: ['level_5'] },
	level_6: { id: 'level_6', cost: 100_000, reactionTime: 10, output: 6, input: [4, 4], requirements: ['level_6'] },
	level_7: { id: 'level_7', cost: 1_000_000, reactionTime: 20, output: 7, input: [5, 4, 3, 2], requirements: ['level_7'] },
};
