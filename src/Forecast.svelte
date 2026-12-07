<script lang="ts">
	import type { WidgetApi } from '@edgestation/sdk';
	import { onMount } from 'svelte';
	import {
		API, HOUR, REGIONS, SOURCE_URL, activeAt, countdown, covers, hourBounds, mapList, parseSchedule, parseWatched,
		type MapEvent, type Region
	} from './forecast.ts';

	let props: { api: WidgetApi } = $props();
	// `api` does not change. A changed setting mounts the widget again.
	// svelte-ignore state_referenced_locally
	const { api } = props;
	const s = api.settings;
	const theme = s.colors === 'mint' ? 'mint' : 'blue';
	const watched = parseWatched(String(s.watched ?? ''));
	const hourCycle = s.hours === '12' ? 'h12' : s.hours === '24' ? 'h23' : undefined;
	const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hourCycle });

	// ---- Schedules, one per region, kept in widget storage so a restart shows them at once.
	interface Saved { events: MapEvent[]; at: number }
	let sched = $state<Record<Region, Saved | null>>({ europe: null, 'north-america': null });
	let failed = $state<Record<Region, boolean>>({ europe: false, 'north-america': false });
	let lastTry: Record<Region, number> = { europe: 0, 'north-america': 0 };

	async function fetchRegion(region: Region) {
		lastTry[region] = Date.now();
		try {
			const res = await api.fetch(`${API}?region=${region}`, {
				headers: { Accept: 'application/json', 'User-Agent': 'EdgeStation Raid Forecast widget' }
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const events = parseSchedule(await res.json());
			sched[region] = { events, at: Date.now() };
			failed[region] = false;
			api.storage.widget.set(`schedule:${region}`, { events, at: Date.now() });
		} catch {
			failed[region] = true;
		}
	}
	const refreshAll = () => Promise.all(REGIONS.map((r) => fetchRegion(r.id)));

	// ---- Clock
	let now = $state(Date.now());
	const bounds = $derived(hourBounds(now));
	const left = $derived(bounds.end - now);
	const elapsed = $derived(Math.min(1, Math.max(0, (now - bounds.start) / HOUR)));

	function tick() {
		now = Date.now();
		// A schedule that runs out within the hour, or one that failed, is fetched again,
		// at most once every two minutes (MetaForge allows 20 calls a minute).
		for (const r of REGIONS) {
			const sv = sched[r.id];
			const stale = !sv || !covers(sv.events, now + HOUR) || failed[r.id];
			if (stale && now - lastTry[r.id] > 120_000) fetchRegion(r.id);
		}
	}

	// ---- What each region shows
	const isWatched = (names: string[]) => names.some((n) => watched.includes(n.toLowerCase()));
	const maps = $derived(mapList(...REGIONS.map((r) => sched[r.id]?.events ?? [])));
	const panels = $derived(
		REGIONS.map((r) => {
			const sv = sched[r.id];
			const ev = sv?.events ?? [];
			const ok = !!sv && covers(ev, now);
			return {
				...r,
				ok,
				note: failed[r.id] ? "Can't reach MetaForge. Trying again soon." : 'Loading the schedule...',
				stale: failed[r.id] && ok,
				rows: maps.map((map) => {
					const a = activeAt(ev, map, now);
					const b = activeAt(ev, map, bounds.end);
					return {
						map,
						cells: [a, b].map((names) => ({ text: names.join(' + '), watch: isWatched(names), empty: names.length === 0 }))
					};
				})
			};
		})
	);

	// ---- Size: the design is drawn for whole grid cells, then scaled to the card.
	const CELL_W = 307, CELL_H = 342, GAP = 12;
	let root = $state<HTMLDivElement>();
	let box = $state({ w: CELL_W * 4 + GAP * 3, h: CELL_H * 2 + GAP });
	const cols = $derived(Math.round((box.w + GAP) / (CELL_W + GAP)) >= 4 ? 4 : 3);
	const W = $derived(cols * CELL_W + (cols - 1) * GAP);
	const H = CELL_H * 2 + GAP;
	const scale = $derived(Math.min(box.w / W, box.h / H));

	onMount(() => {
		const ro = new ResizeObserver(([e]) => {
			const { width, height } = e.contentRect;
			if (width && height) box = { w: width, h: height };
		});
		if (root) ro.observe(root);
		api.loading(
			Promise.all(
				REGIONS.map(async (r) => {
					const saved = await api.storage.widget.get<Saved>(`schedule:${r.id}`);
					if (saved && Array.isArray(saved.events)) sched[r.id] = saved;
				})
			).then(refreshAll)
		);
		api.every(1000, tick);
		api.every(30 * 60_000, refreshAll);
		return () => ro.disconnect();
	});
</script>

<div class="root {theme}" bind:this={root}>
	<div
		class="stage lay{cols}"
		style:width="{W}px"
		style:height="{H}px"
		style:transform="translate({(box.w - W * scale) / 2}px, {(box.h - H * scale) / 2}px) scale({scale})"
	>
		<header>
			<span class="title">Map conditions</span>
			<button class="source" onclick={() => api.openUrl(SOURCE_URL)}>Data: MetaForge</button>
		</header>

		<div class="regions">
			{#each panels as p (p.id)}
				<section class="panel">
					<div class="grid head">
						<span class="region">{cols === 4 ? p.name : p.short}</span>
						<span class="dim">Now</span>
						<span class="dim">Next hour</span>
					</div>
					{#if p.ok}
						<div class="rows" style:grid-template-rows="repeat({p.rows.length}, minmax(0, 1fr))">
							{#each p.rows as r (r.map)}
								<div class="grid">
									<span class="map">{r.map}</span>
									{#each r.cells as c, i (i)}
										<span class="cell" class:watch={c.watch} class:empty={c.empty}><span>{c.empty ? 'Normal' : c.text}</span></span>
									{/each}
								</div>
							{/each}
						</div>
						{#if p.stale}<span class="dim small">Offline. Showing the saved schedule.</span>{/if}
					{:else}
						<div class="message dim">{p.note}</div>
					{/if}
				</section>
			{/each}
		</div>

		<footer>
			<div class="count">
				<span class="dim small">All maps change in</span>
				<span class="big">{countdown(left)}</span>
			</div>
			<div class="track">
				<span class="bar"><span style:width="{elapsed * 100}%"></span></span>
				<div class="ends dim small"><span>{timeFmt.format(bounds.start)}</span><span>{timeFmt.format(bounds.end)}</span></div>
			</div>
			<span class="chip">Next cycle {timeFmt.format(bounds.end)}</span>
		</footer>
	</div>
</div>

<style>
	.root {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		user-select: none;
		-webkit-user-select: none;
		color: var(--rf-text);
	}
	.blue {
		--rf-text: var(--card-foreground, var(--foreground, #fafafa));
		--rf-dim: var(--muted-foreground, #a1a1a1);
		--rf-acc: var(--primary, #62a2ff);
		--rf-on-acc: var(--primary-foreground, #0a1629);
	}
	.mint {
		--rf-text: #f2f4f5;
		--rf-dim: #a1a7ab;
		--rf-acc: #4fe3b5;
		--rf-on-acc: #052117;
	}
	.root {
		--rf-s1: color-mix(in oklab, var(--rf-text) 5%, transparent);
		--rf-s2: color-mix(in oklab, var(--rf-text) 10%, transparent);
		--rf-line: color-mix(in oklab, var(--rf-text) 14%, transparent);
		--rf-tint: color-mix(in oklab, var(--rf-acc) 18%, transparent);
	}
	.stage {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		padding: 20px;
		gap: 14px;
		--map-w: 130px;
		--cell-fs: 13px;
	}
	.stage.lay3 { padding: 16px; gap: 12px; --map-w: 104px; --cell-fs: 12px; }
	.dim { color: var(--rf-dim); }
	.small { font-size: 12px; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
	.title { font-size: 22px; font-weight: 600; }
	.lay3 .title { font-size: 20px; }
	button {
		font: inherit;
		color: inherit;
		border: none;
		cursor: pointer;
	}
	.source {
		padding: 8px 14px;
		border-radius: 999px;
		background: var(--rf-s1);
		font-size: 12px;
		color: var(--rf-dim);
	}
	.regions {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}
	.lay3 .regions { gap: 12px; }
	.panel {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-height: 0;
		padding: 16px;
		border-radius: 16px;
		background: var(--rf-s1);
	}
	.lay3 .panel { padding: 12px; }
	.grid {
		display: grid;
		grid-template-columns: var(--map-w) minmax(0, 1fr) minmax(0, 1fr);
		gap: 10px;
		min-height: 0;
	}
	.head { align-items: baseline; font-size: 12px; }
	.region { font-size: 18px; font-weight: 600; white-space: nowrap; }
	.lay3 .region { font-size: 15px; }
	.rows { flex: 1; min-height: 0; display: grid; gap: 6px; }
	.map { display: flex; align-items: center; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; }
	.lay3 .map { font-size: 13px; }
	.cell {
		display: flex;
		align-items: center;
		min-width: 0;
		padding: 0 10px;
		border-radius: 10px;
		background: var(--rf-s2);
		font-size: var(--cell-fs);
		line-height: 1.2;
	}
	.lay3 .cell { padding: 0 8px; border-radius: 9px; }
	.cell > span { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.cell.watch { background: var(--rf-acc); color: var(--rf-on-acc); font-weight: 600; }
	.cell.empty { background: none; border: 1px dashed var(--rf-line); color: var(--rf-dim); }
	.message { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 15px; padding: 0 20px; }
	footer {
		display: flex;
		align-items: center;
		gap: 22px;
		padding: 12px 20px;
		border-radius: 16px;
		background: var(--rf-s1);
	}
	.lay3 footer { gap: 18px; padding: 10px 16px; }
	.count { display: flex; flex-direction: column; gap: 2px; }
	.big { font-size: 38px; font-weight: 600; line-height: 1; color: var(--rf-acc); font-variant-numeric: tabular-nums; min-width: 4.2ch; }
	.lay3 .big { font-size: 34px; }
	.track { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
	.bar { height: 10px; border-radius: 5px; background: var(--rf-s2); display: flex; overflow: hidden; }
	.bar > span { height: 100%; border-radius: 5px; background: var(--rf-acc); }
	.ends { display: flex; justify-content: space-between; }
	.chip {
		padding: 10px 16px;
		border-radius: 12px;
		background: var(--rf-tint);
		color: var(--rf-acc);
		font-size: 14px;
		font-weight: 600;
		white-space: nowrap;
	}
</style>
