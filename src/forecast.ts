/** One map condition from the MetaForge events schedule. Times are epoch ms. */
export interface MapEvent {
	name: string;
	map: string;
	startTime: number;
	endTime: number;
}

export type Region = 'europe' | 'north-america';

export const REGIONS: { id: Region; name: string; short: string }[] = [
	{ id: 'europe', name: 'Europe', short: 'Europe' },
	{ id: 'north-america', name: 'North America', short: 'N. America' }
];

export const API = 'https://metaforge.app/api/arc-raiders/events-schedule';
export const SOURCE_URL = 'https://metaforge.app/arc-raiders';
export const HOUR = 3_600_000;

/** The maps in the order the widget lists them. Maps the schedule adds later go after these. */
export const MAP_ORDER = ['Dam', 'Buried City', 'Spaceport', 'Blue Gate', 'Stella Montis', 'Pendola Pass', 'Riven Tides'];

/** Keeps the well-formed events of a schedule answer and drops the rest. */
export function parseSchedule(body: unknown): MapEvent[] {
	const data = (body as { data?: unknown })?.data;
	if (!Array.isArray(data)) throw new Error('The schedule answer has no data list.');
	const out: MapEvent[] = [];
	for (const e of data) {
		if (!e || typeof e !== 'object') continue;
		const { name, map, startTime, endTime } = e as Record<string, unknown>;
		if (typeof name !== 'string' || typeof map !== 'string') continue;
		const s = Number(startTime);
		const t = Number(endTime);
		if (!Number.isFinite(s) || !Number.isFinite(t) || t <= s) continue;
		out.push({ name: name.trim(), map: map.trim(), startTime: s, endTime: t });
	}
	return out;
}

/** The conditions active on `map` at time `t`, without repeats. */
export function activeAt(events: MapEvent[], map: string, t: number): string[] {
	const names: string[] = [];
	for (const e of events) {
		if (e.map === map && e.startTime <= t && t < e.endTime && !names.includes(e.name)) names.push(e.name);
	}
	return names;
}

/** Every map that the known list or any schedule names, known ones first. */
export function mapList(...schedules: MapEvent[][]): string[] {
	const maps = [...MAP_ORDER];
	for (const list of schedules) for (const e of list) if (!maps.includes(e.map)) maps.push(e.map);
	return maps;
}

/** The start of the hour that holds `t`, and the start of the next one. Conditions change on the hour. */
export function hourBounds(t: number) {
	const start = Math.floor(t / HOUR) * HOUR;
	return { start, end: start + HOUR };
}

/** Whether the schedule still says something about time `t`. */
export function covers(events: MapEvent[], t: number) {
	return events.some((e) => e.endTime > t);
}

/** Reads the watched setting: "Night Raid, Matriarch". Lower case, for matching. */
export function parseWatched(text: string): string[] {
	return text
		.split(/[,;\n]/)
		.map((s) => s.trim().toLowerCase())
		.filter(Boolean);
}

/** mm:ss, or h:mm:ss past an hour. */
export function countdown(ms: number) {
	const s = Math.max(0, Math.ceil(ms / 1000));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const sec = String(s % 60).padStart(2, '0');
	return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
