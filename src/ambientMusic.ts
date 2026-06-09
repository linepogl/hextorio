// Octave 2
const G2 = 97.99;
const _Ab2 = 103.83; // Ab2 / G#2
const A2 = 110.0;
const Bb2 = 116.54; // Bb2 / A#2
const B2 = 123.47;

// Octave 3
const C3 = 130.81;
const _Db3 = 138.59; // Db3 / C#3
const D3 = 146.83;
const _Eb3 = 155.56; // Eb3 / D#3
const E3 = 164.81;
const _F3 = 174.61;
const Gb3 = 185.0; // Gb3 / F#3
const G3 = 196.0;
const _Ab3 = 207.65; // Ab3 / G#3
const A3 = 220.0;
const _Bb3 = 233.08; // Bb3 / A#3
const _B3 = 246.94;

// Octave 4
const C4 = 261.63;
const _Db4 = 277.18; // Db4 / C#4
const D4 = 293.66;
const _Eb4 = 311.13; // Eb4 / D#4
const E4 = 329.63;
const _F4 = 349.23;
const Gb4 = 369.99; // Gb4 / F#4
const G4 = 392.0;
const _Ab4 = 415.3; // Ab4 / G#4
const A4 = 440.0;
const _Bb4 = 466.16; // Bb4 / A#4
const B4 = 493.88;

// Octave 5
const C5 = 523.25;
const _Db5 = 554.37; // Db5 / C#5
const D5 = 587.33;
const _Eb5 = 622.25; // Eb5 / D#5
const E5 = 659.25;
const _F5 = 698.46;
const _Gb5 = 739.99; // Gb5 / F#5
const G5 = 783.99;
const Ab5 = 830.61; // Ab5 / G#5
const A5 = 880.0;
const Bb5 = 932.33; // Bb5 / A#5
const B5 = 987.77;

// Octave 6
const _C6 = 1046.5;

let hexAudioContext: AudioContext | undefined;
let _hexMusicGain: GainNode | undefined;
let hexSoundGain: GainNode | undefined;

function playNote(audioContext: AudioContext, gain: GainNode, frequency: number, startTime: number, duration: number): void {
	const osc = audioContext.createOscillator();
	osc.type = 'sine';
	osc.frequency.value = frequency;

	// Envelope (ADSR-like for piano)
	const envelope = audioContext.createGain();
	envelope.gain.setValueAtTime(0, startTime);
	envelope.gain.linearRampToValueAtTime(1, startTime + 0.05); // Quick attack
	envelope.gain.exponentialRampToValueAtTime(0.1, startTime + duration); // Decay

	osc.connect(envelope);
	envelope.connect(gain);

	osc.start(startTime);
	osc.stop(startTime + duration);
}

export function initializeAmbientMusic(): void {
	// biome-ignore lint/suspicious/noExplicitAny: webkit
	const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

	// Music volume
	const musicGain = audioContext.createGain();
	musicGain.gain.value = 0.2;
	musicGain.connect(audioContext.destination);
	// Sound volume
	const soundGain = audioContext.createGain();
	soundGain.gain.value = 0.5;
	soundGain.connect(audioContext.destination);

	// Base and melody tracks - alternates between A minor, C major, G major, and D major every 8 notes
	const baseNotesAMinor = [A2, C3, E3, A3];
	const baseNotesCMajor = [C3, E3, G3, C4];
	const baseNotesGMajor = [G2, B2, D3, G3];
	const baseNotesDMajor = [D3, Gb3, A3, D4];
	const melodyNotesAMinor = [A4, C5, E5, A5];
	const melodyNotesCMajor = [C4, E4, G4, C5];
	const melodyNotesGMajor = [G4, B4, D5, G5];
	const melodyNotesDMajor = [D4, Gb4, A4, D5];
	const baseScales = [baseNotesAMinor, baseNotesCMajor, baseNotesGMajor, baseNotesDMajor];
	const melodyScales = [melodyNotesAMinor, melodyNotesCMajor, melodyNotesGMajor, melodyNotesDMajor];
	let baseNotesPlayed = 0;

	// Schedule base track - slower, deeper notes
	const scheduleBaseNotes = () => {
		const now = audioContext.currentTime;
		const interval = 2;
		const noteDuration = 2.1;

		// Alternate between A minor, C major, G major, and D major every 4 notes
		const notes = baseScales[Math.floor(baseNotesPlayed / 4) % 4];

		if (baseNotesPlayed % 4 === 0) {
			playNote(audioContext, musicGain, notes[0], now, noteDuration);
			playNote(audioContext, musicGain, notes[1], now, noteDuration);
			playNote(audioContext, musicGain, notes[2], now, noteDuration);
		} else {
			const randomNote = notes[Math.floor(Math.random() * notes.length)];
			playNote(audioContext, musicGain, randomNote, now, noteDuration);
		}

		baseNotesPlayed++;

		setTimeout(scheduleBaseNotes, interval * 1000);
	};

	// Schedule melody track - faster, higher notes
	const scheduleMelodyNotes = () => {
		const now = audioContext.currentTime;
		const interval = Math.ceil(Math.random() * 4) * 0.25;
		const noteDuration = interval + 0.1;

		// Alternate between A minor, C major, G major, and D major every 4 notes
		const notes = melodyScales[Math.floor(baseNotesPlayed / 4) % 4];

		const randomNote = notes[Math.floor(Math.random() * notes.length)];
		playNote(audioContext, musicGain, randomNote, now, noteDuration);

		setTimeout(scheduleMelodyNotes, interval * 1000);
	};

	// Start both tracks
	scheduleBaseNotes();
	scheduleMelodyNotes();

	// Store reference for potential future control
	hexAudioContext = audioContext;
	_hexMusicGain = musicGain;
	hexSoundGain = soundGain;
}

function playSound(notes: ReadonlyArray<number>, interval: number): void {
	const audioContext = hexAudioContext;
	const soundGain = hexSoundGain;
	if (!audioContext || !soundGain) return;

	const steps = notes.length;
	for (let i = 0; i < steps; i++) {
		playNote(audioContext, soundGain, notes[i], audioContext.currentTime + i * interval, interval + 0.1);
	}
}

export function playManualIncinerationSound(): void {
	const notes = [];
	const steps = 16;
	for (let i = 0; i < steps; i++) {
		notes.push(Ab5 + i * ((A5 - G5) / steps));
	}
	playSound(notes, 1 / 32);
}

export function playUpgradeSound(): void {
	playSound([G5, Ab5, A5, Bb5, B5], 1 / 8);
}

export function playRotateSound(): void {
	playSound([G2, G2, G2, G2], 1 / 8);
}

export function playConstructionSound(): void {
	playSound([G2, Bb2, D3, G3], 1 / 8);
}

export function playCancelConstructionSound(): void {
	playSound([G3, D3, Bb2, G2], 1 / 8);
}

export function playDemolitionSound(): void {
	playSound([G2, G2, G2, G2], 1 / 4);
}
