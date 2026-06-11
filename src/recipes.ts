import type { BallLevel } from './ball';

export type RecipeId = string;

export interface Recipe {
	id: RecipeId;
	name: string;
	cost: number;
	output: BallLevel;
	input: ReadonlyArray<BallLevel>;
	requirements: ReadonlyArray<RecipeId>;
}

export const RECIPES: Record<RecipeId, Recipe> = {
	level_1: {
		id: 'level_1',
		name: 'Level 1',
		cost: 20,
		output: 1,
		input: [0, 0],
		requirements: [],
	},

	level_2: {
		id: 'level_2',
		name: 'Level 2',
		cost: 100,
		output: 2,
		input: [1, 1],
		requirements: ['level_1'],
	},
	level_2_a: {
		id: 'level_2_a',
		name: 'Level 2 (alt)',
		cost: 100,
		output: 2,
		input: [1, 0, 0],
		requirements: ['level_1'],
	},
	level_3: { id: 'level_3', name: 'Level 3', cost: 1_000, output: 3, input: [2, 1, 0], requirements: ['level_2'] },
	level_4: { id: 'level_4', name: 'Level 4', cost: 10_000, output: 4, input: [3, 2, 1], requirements: ['level_3'] },
	level_5: { id: 'level_5', name: 'Level 5', cost: 100_000, output: 5, input: [4, 4], requirements: ['level_4'] },
	level_6: { id: 'level_6', name: 'Level 6', cost: 1_000_000, output: 6, input: [5, 4, 3, 2], requirements: ['level_5'] },
};
