/*
 * AeroShards — Vanilla JS port of React Bits <AeroShards />
 * Uses real WebGPU + `vgpu` when available, with a faithful glass-ribbon
 * Canvas 2D renderer fallback so mobile & non-WebGPU browsers render identically.
 */
(function () {
    "use strict";

    const ROOT = "aero-shards";
    const CANVAS = "aero-shards-canvas";
    const PLACEMENTS = ["full", "left", "right", "center"];
    const MATERIALS = { glass: [0, 0, 0, 0], chrome: [1, 0, 0, 0] };
    const FLOATS = 24;
    const SAMPLES = 160;
    const CAMERA = 4;
    const FOCUS = 3.1;
    const SHARD_FOCUS = 2.75;
    const LAYER_SCALES = [1, 0.5];
    const MAX_BANK = 1.0;
    const DEPTHS = [2.7, 3.9, 5.6, 8.1, 11.6];
    const SHARE = [0.26, 0.23, 0.2, 0.17, 0.14];
    const GROWTH = [1, 1.3, 1.8, 2.6, 3.6];
    const FADE = [1, 0.8, 0.52, 0.32, 0.2];
    const LEVELS = DEPTHS.length;
    const INTRO_SECONDS = 3.4;
    const MARKER_STYLES = { plus: 0, dots: 1 };
    const MARKER_FLOATS = 8;
    const MARKER_PHASES = [
        [0.37, 0.61],
        [0.83, 0.12],
        [0.21, 0.88],
        [0.66, 0.44],
        [0.05, 0.27]
    ];
    const MAX_RINGS = 4;
    const RING_SECONDS = 2.6;
    const BLOOM_LEVELS = 4;
    const FULL_SLOPES = [
        [0.2, -0.78],
        [-0.72, 0.02],
        [0.58, -0.06],
        [-0.24, 0.62],
        [0.8, 0.3]
    ];
    const SIDE_OFFSETS = [0.84, 0.62, 0.44, 0.28, 0.14];
    const RING_SIZES = [
        [0.98, 0.78],
        [0.9, 0.7],
        [0.84, 0.64],
        [0.8, 0.6],
        [0.76, 0.56]
    ];
    const TAU = Math.PI * 2;

    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const smoother = x => {
        const t = clamp(x, 0, 1);
        return t * t * t * (t * (t * 6 - 15) + 10);
    };

    const hexToRgb01 = (hex, fallback) => {
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx || !hex || hex === "transparent") return fallback;
        ctx.fillStyle = "#000000";
        ctx.fillStyle = hex;
        const text = String(ctx.fillStyle);
        if (text.startsWith("#")) {
            const n = parseInt(text.slice(1, 7), 16);
            return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
        }
        const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(text);
        return m ? [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255] : fallback;
    };

    const rgbStr = (c, a = 1) =>
        `rgba(${Math.round(clamp(c[0], 0, 1) * 255)}, ${Math.round(clamp(c[1], 0, 1) * 255)}, ${Math.round(clamp(c[2], 0, 1) * 255)}, ${clamp(a, 0, 1).toFixed(3)})`;
    const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

    const prefersReduced = () =>
        typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

    const latticeHash = (a, b, c, d) => {
        let h = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
        h ^= Math.imul(c + 0x27d4eb2f, 0x165667b1) ^ Math.imul(d + 0x7f4a7c15, 0x9e3779b1);
        h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
        h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
        return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
    };

    const random = seed => () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const ribbonPoint = (placement, level, s, aspect, out) => {
        let u, v, d;
        if (placement === 0) {
            u = -1.32 + 2.64 * s;
            const slope = FULL_SLOPES[level];
            v =
                slope[0] +
                (slope[1] - slope[0]) * s +
                0.1 * Math.sin(s * TAU * 0.7 + level * 2.3) +
                0.045 * Math.sin(s * TAU * 1.9 + level);
            d = DEPTHS[level] + 0.35 * Math.sin(s * Math.PI * 1.4 + level * 1.9);
        } else if (placement === 3) {
            const angle = s * TAU + level * 0.9 + Math.PI * 0.5;
            const size = RING_SIZES[level];
            u = Math.cos(angle) * size[0];
            v = Math.sin(angle) * size[1] - 0.02;
            d = DEPTHS[level] * 1.1 - Math.sin(angle) * (0.5 + level * 0.25);
        } else {
            const mirror = placement === 1 ? -1 : 1;
            v = 1.32 - 2.64 * s;
            u =
                mirror *
                (SIDE_OFFSETS[level] +
                    0.1 * Math.sin(s * TAU * 0.6 + level * 1.3) +
                    0.03 * Math.sin(s * TAU * 2.1 + level) -
                    0.08 * (1 - s));
            d = DEPTHS[level] + 0.3 * Math.sin(s * Math.PI * 1.2 + level);
        }
        out[0] = (u * aspect * d) / CAMERA;
        out[1] = (v * d) / CAMERA;
        out[2] = CAMERA - d;
        return out;
    };

    const createShards = (count, seed) => {
        const next = random(seed);
        const shards = [];
        let made = 0;
        for (let level = 0; level < LEVELS; level += 1) {
            const amount = level === LEVELS - 1 ? count - made : Math.round(count * SHARE[level]);
            made += amount;
            for (let index = 0; index < amount; index += 1) {
                const flat = next() * 2 - 1;
                const family = next();
                const outline = [];
                if (family < 0.55) {
                    const spread = 0.17 + next() * 0.15;
                    outline.push([1, (next() - 0.5) * 0.08]);
                    outline.push([-0.5 - next() * 0.25, spread * (0.8 + next() * 0.4)]);
                    outline.push([-0.5 - next() * 0.25, -spread * (0.8 + next() * 0.4)]);
                } else if (family < 0.8) {
                    const spread = 0.2 + next() * 0.14;
                    outline.push([1, 0]);
                    outline.push([(next() - 0.3) * 0.5, spread]);
                    outline.push([-0.55 - next() * 0.2, (next() - 0.5) * 0.1]);
                    outline.push([(next() - 0.3) * 0.5, -spread * (0.8 + next() * 0.4)]);
                } else {
                    const sides = next() < 0.5 ? 4 : 5;
                    const stretch = 0.4 + next() * 0.3;
                    const turn = next() * TAU;
                    for (let corner = 0; corner < sides; corner += 1) {
                        const angle = turn + ((corner + (next() - 0.5) * 0.6) * TAU) / sides;
                        outline.push([Math.cos(angle), Math.sin(angle) * stretch]);
                    }
                }
                const sides = outline.length;
                let mx = 0, my = 0;
                for (const p of outline) {
                    mx += p[0] / sides;
                    my += p[1] / sides;
                }
                const shape = [];
                for (let corner = 0; corner < 5; corner += 1) {
                    const p = outline[Math.min(corner, sides - 1)];
                    shape.push(p[0] - mx, p[1] - my);
                }
                shards.push({
                    level,
                    phase: (index + next()) / Math.max(amount, 1),
                    lane: Math.sign(flat) * Math.pow(Math.abs(flat), 0.85),
                    layer: Math.sqrt(-2 * Math.log(Math.max(next(), 1e-6))) * Math.cos(TAU * next()),
                    size: 0.6 + next() * next() * 1.25,
                    shape,
                    sides,
                    thickness: 0.06 + next() * 0.04,
                    yaw: (next() - 0.5) * 0.36,
                    bank: (next() - 0.5) * 0.5,
                    pitch: (next() - 0.5) * 0.24,
                    tint: next(),
                    drift: [next() * TAU, next() * TAU, next() * TAU],
                    rate: [0.3 + next() * 0.35, 0.25 + next() * 0.35, 0.3 + next() * 0.3],
                    flutter: [next() * TAU, 0.5 + next() * 0.5],
                    arrive: next(),
                    sign: next() < 0.5 ? -1 : 1,
                    slot: [next() * TAU, 0.06 + 0.3 * Math.sqrt(next()), next() - 0.5, next() < 0.85 ? 1 : -1],
                    offset: [0, 0, 0],
                    velocity: [0, 0, 0],
                    tilt: 0,
                    tiltVelocity: 0,
                    flash: 0,
                    gather: 0,
                    joined: false,
                    position: [0, 0, 0],
                    s: 0
                });
            }
        }
        return shards;
    };

    /* =====================================================================
       CANVAS 2D GLASS-RIBBON FALLBACK (mobile & non-WebGPU browsers)
       ===================================================================== */
    function mountCanvasFallback(container, canvas, s) {
        const ctx = canvas.getContext("2d", { alpha: true });
        if (!ctx) return () => {};

        const isMobile = Math.min(window.innerWidth, window.innerHeight) < 700;
        const count = isMobile ? Math.min(260, s.count) : Math.min(460, s.count);
        const shards = createShards(count, 1337);
        const paths = Array.from({ length: LEVELS }, () => ({
            position: new Float32Array(SAMPLES * 3),
            tangent: new Float32Array(SAMPLES * 3),
            across: new Float32Array(SAMPLES * 3),
            lift: new Float32Array(SAMPLES * 3),
            length: 1
        }));
        const raw = new Float32Array((SAMPLES + 1) * 3);
        const lengths = new Float32Array(SAMPLES + 1);
        const tmp = [0, 0, 0];
        let pathKey = "";
        let width = 1, height = 1, dpr = 1;
        let raf = 0, alive = true, last = performance.now();

        const state = {
            clock: 0,
            introAt: 0,
            travel: new Float64Array(LEVELS),
            roll: 0,
            twist: 0,
            drift: 0,
            markerDrift: 0,
            pointer: [0.5, 0.5],
            inside: false,
            presence: 0,
            yaw: 0,
            pitch: 0,
            pressAt: -1,
            pressPoint: null,
            holding: false,
            hold: 0,
            reach: 0,
            gatherCenter: [0, 0, 0],
            rings: []
        };

        const resize = () => {
            dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : s.dpr);
            width = Math.max(1, container.clientWidth || window.innerWidth);
            height = Math.max(1, container.clientHeight || window.innerHeight);
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
        };

        const buildPaths = aspect => {
            const key = `${aspect.toFixed(3)}|${s.placement}`;
            if (key === pathKey) return;
            pathKey = key;
            for (let level = 0; level < LEVELS; level += 1) {
                const path = paths[level];
                let total = 0;
                for (let i = 0; i <= SAMPLES; i += 1) {
                    const u = i / SAMPLES;
                    ribbonPoint(s.placement, level, u, aspect, tmp);
                    raw[i * 3] = tmp[0];
                    raw[i * 3 + 1] = tmp[1];
                    raw[i * 3 + 2] = tmp[2];
                    if (i > 0) total += Math.hypot(tmp[0] - raw[i * 3 - 3], tmp[1] - raw[i * 3 - 2], tmp[2] - raw[i * 3 - 1]);
                    lengths[i] = total;
                }
                path.length = Math.max(total, 1e-3);
                let cursor = 0;
                for (let i = 0; i < SAMPLES; i += 1) {
                    const want = (i / (SAMPLES - 1)) * total;
                    while (cursor < SAMPLES - 1 && lengths[cursor + 1] < want) cursor += 1;
                    const span = Math.max(lengths[cursor + 1] - lengths[cursor], 1e-6);
                    const f = clamp((want - lengths[cursor]) / span, 0, 1);
                    for (let c = 0; c < 3; c += 1) {
                        path.position[i * 3 + c] = raw[cursor * 3 + c] + (raw[cursor * 3 + 3 + c] - raw[cursor * 3 + c]) * f;
                    }
                }
                let px = 0, py = 1, pz = 0;
                for (let i = 0; i < SAMPLES; i += 1) {
                    const a = Math.max(0, i - 1);
                    const b = Math.min(SAMPLES - 1, i + 1);
                    let tx = path.position[b * 3] - path.position[a * 3];
                    let ty = path.position[b * 3 + 1] - path.position[a * 3 + 1];
                    let tz = path.position[b * 3 + 2] - path.position[a * 3 + 2];
                    const tl = Math.hypot(tx, ty, tz) || 1;
                    tx /= tl; ty /= tl; tz /= tl;
                    if (i === 0) { px = -ty; py = tx; pz = 0; }
                    const along = px * tx + py * ty + pz * tz;
                    px -= tx * along; py -= ty * along; pz -= tz * along;
                    const pl = Math.hypot(px, py, pz) || 1;
                    px /= pl; py /= pl; pz /= pl;
                    path.tangent[i * 3] = tx; path.tangent[i * 3 + 1] = ty; path.tangent[i * 3 + 2] = tz;
                    path.across[i * 3] = px; path.across[i * 3 + 1] = py; path.across[i * 3 + 2] = pz;
                    path.lift[i * 3] = ty * pz - tz * py;
                    path.lift[i * 3 + 1] = tz * px - tx * pz;
                    path.lift[i * 3 + 2] = tx * py - ty * px;
                }
            }
        };

        const white = [1, 1, 1];
        const lightDir = [-0.42, 0.72, 0.55];

        const drawFrame = now => {
            if (!alive) return;
            raf = requestAnimationFrame(drawFrame);
            if (document.hidden) { last = now; return; }

            const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
            last = now;
            const reduced = prefersReduced();
            state.clock += dt;
            const moving = !s.paused && !reduced;

            const aspect = width / Math.max(height, 1);
            buildPaths(aspect);

            if (moving) {
                for (let level = 0; level < LEVELS; level += 1) {
                    state.travel[level] = (state.travel[level] + (dt * s.speed * 0.09) / paths[level].length) % 1;
                }
                state.roll += dt * s.speed;
                state.twist += dt * s.speed * 0.08;
                state.drift += dt * s.speed;
                state.markerDrift += dt * s.speed * 0.045;
            }

            const engaged = s.mouseInteraction && state.inside && !reduced;
            state.presence += ((engaged ? 1 : 0) - state.presence) * (1 - Math.exp(-dt / 0.25));
            const targetYaw = engaged ? (state.pointer[0] - 0.5) * s.parallax * 0.14 : 0;
            const targetPitch = engaged ? (state.pointer[1] - 0.5) * s.parallax * 0.08 : 0;
            state.yaw += (targetYaw - state.yaw) * (1 - Math.exp(-dt / 0.16));
            state.pitch += (targetPitch - state.pitch) * (1 - Math.exp(-dt / 0.16));

            if (state.pressAt >= 0 && state.pressPoint && s.holdToGather && !reduced && state.clock - state.pressAt > 0.18) {
                if (!state.holding) {
                    state.holding = true;
                    state.reach = 0;
                    state.gatherCenter = [
                        ((state.pressPoint[0] - 0.5) * 2 * aspect * FOCUS) / (CAMERA * s.scale),
                        ((0.5 - state.pressPoint[1]) * 2 * FOCUS) / (CAMERA * s.scale),
                        CAMERA - FOCUS
                    ];
                }
                state.hold = Math.min(1, state.hold + dt / 0.5);
                state.reach = Math.min(state.reach + dt * 0.5, 0.55);
                const r2 = Math.pow((0.22 + state.reach) / s.scale, 2);
                for (const sh of shards) {
                    if (sh.joined || sh.level > 2) continue;
                    const dx = sh.position[0] - state.gatherCenter[0];
                    const dy = sh.position[1] - state.gatherCenter[1];
                    if (dx * dx + dy * dy < r2) sh.joined = true;
                }
            } else if (state.hold > 0) {
                state.hold = Math.max(0, state.hold - dt / 0.3);
                if (state.hold === 0) shards.forEach(sh => { sh.joined = false; });
            }

            for (const r of state.rings) r.age += dt;
            state.rings = state.rings.filter(r => r.age < RING_SECONDS);

            // Camera basis
            const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw);
            const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
            const eye = [sy * cp * CAMERA, sp * CAMERA, cy * cp * CAMERA];
            const fwd = [-sy * cp, -sp, -cy * cp];
            const rl = Math.hypot(fwd[2], fwd[0]) || 1;
            const right = [-fwd[2] / rl, 0, fwd[0] / rl];
            const up = [
                right[1] * fwd[2] - right[2] * fwd[1],
                right[2] * fwd[0] - right[0] * fwd[2],
                right[0] * fwd[1] - right[1] * fwd[0]
            ];
            const focal = height * 0.5 * CAMERA * s.scale;
            const halfW = width * 0.5;
            const halfH = height * 0.5;

            const project = (wx, wy, wz) => {
                const ox = wx - eye[0], oy = wy - eye[1], oz = wz - eye[2];
                const depth = Math.max(ox * fwd[0] + oy * fwd[1] + oz * fwd[2], 0.15);
                return [
                    halfW + ((ox * right[0] + oy * right[1] + oz * right[2]) * focal) / depth,
                    halfH - ((ox * up[0] + oy * up[1] + oz * up[2]) * focal) / depth,
                    depth
                ];
            };

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);

            // Ambient purple silk glow ribbons underneath shards
            ctx.save();
            ctx.globalCompositeOperation = "screen";
            for (let level = LEVELS - 1; level >= 0; level -= 1) {
                const path = paths[level];
                ctx.beginPath();
                for (let i = 0; i < SAMPLES; i += 4) {
                    const p = project(path.position[i * 3], path.position[i * 3 + 1], path.position[i * 3 + 2]);
                    if (i === 0) ctx.moveTo(p[0], p[1]);
                    else ctx.lineTo(p[0], p[1]);
                }
                const glowBase = mixRgb(s.shard, s.accent, 0.5);
                ctx.strokeStyle = rgbStr(glowBase, 0.045 * FADE[level]);
                ctx.lineWidth = (90 + level * 22) * (isMobile ? 0.85 : 1);
                ctx.lineCap = "round";
                ctx.lineJoin = "round";
                ctx.stroke();
            }
            ctx.restore();

            const introOn = s.intro && !reduced;
            const introAge = state.clock - state.introAt;
            const pointerX = (state.pointer[0] - 0.5) * 2 * aspect;
            const pointerY = (0.5 - state.pointer[1]) * 2;
            const ptrScreenX = state.pointer[0] * width;
            const ptrScreenY = state.pointer[1] * height;

            // Survey markers (+) per level back to front
            const renderLevelShards = Array.from({ length: LEVELS }, () => []);
            for (let i = 0; i < shards.length; i += 1) {
                const sh = shards[i];
                const level = sh.level;
                const path = paths[level];
                let s0 = (sh.phase + state.travel[level]) % 1;
                let appear = 1;
                if (introOn) {
                    const begin = level * 0.18 + Math.max(0, s0 - 0.1) * 1.4 + sh.arrive * 0.15;
                    appear = smoother(clamp((introAge - begin) / 0.85, 0, 1));
                }
                const f = s0 * (SAMPLES - 1);
                const i0 = Math.floor(f);
                const i1 = Math.min(i0 + 1, SAMPLES - 1);
                const t = f - i0;
                const at = (arr, c) => arr[i0 * 3 + c] + (arr[i1 * 3 + c] - arr[i0 * 3 + c]) * t;

                const cx = at(path.position, 0), cy0 = at(path.position, 1), cz = at(path.position, 2);
                const tx = at(path.tangent, 0), ty = at(path.tangent, 1), tz = at(path.tangent, 2);
                const ax0 = at(path.across, 0), ay0 = at(path.across, 1), az0 = at(path.across, 2);
                const lx0 = at(path.lift, 0), ly0 = at(path.lift, 1), lz0 = at(path.lift, 2);

                const angle = s.twist * (s0 * TAU * 0.6 + state.twist + level * 1.7);
                const ca = Math.cos(angle), sa = Math.sin(angle);
                const ax = ax0 * ca + lx0 * sa, ay = ay0 * ca + ly0 * sa, az = az0 * ca + lz0 * sa;
                const bx = lx0 * ca - ax0 * sa, by = ly0 * ca - ay0 * sa, bz = lz0 * ca - az0 * sa;

                const depthScale = DEPTHS[level] / CAMERA;
                const ribbonW = s.spread * (0.16 + 0.036 * DEPTHS[level]) * (0.8 + 0.3 * Math.sin(s0 * TAU * 1.3 + level * 0.8));
                const lane = sh.lane * ribbonW;
                const layer = sh.layer * 0.012 * depthScale;
                const taper = smoother(s0 / 0.12) * smoother((1 - s0) / 0.12);
                const billow = s.billow * 0.16 * depthScale * Math.sin(s0 * TAU * 1.3 - state.drift * 0.5 + level * 1.1) * (0.4 + 0.6 * taper);
                const sway = s.billow * 0.06 * depthScale * Math.sin(s0 * TAU * 0.8 - state.drift * 0.35 + level * 2.4);

                let px = cx + lx0 * billow + ax0 * sway + ax * lane + bx * layer + Math.sin(state.drift * sh.rate[0] + sh.drift[0]) * 0.009 * depthScale;
                let py = cy0 + ly0 * billow + ay0 * sway + ay * lane + by * layer + Math.sin(state.drift * sh.rate[1] + sh.drift[1]) * 0.009 * depthScale;
                let pz = cz + lz0 * billow + az0 * sway + az * lane + bz * layer + Math.sin(state.drift * sh.rate[2] + sh.drift[2]) * 0.009 * depthScale;

                // Gather swirl on hold
                if (state.hold > 0.001 && sh.joined) {
                    const slot = sh.slot;
                    const orbit = slot[0] + state.clock * (0.8 / (0.12 + slot[1])) * slot[3];
                    const rad = slot[1] / s.scale;
                    sh.gather += (state.hold - sh.gather) * (1 - Math.exp(-dt / 0.25));
                    const gx = state.gatherCenter[0] + Math.cos(orbit) * rad;
                    const gy = state.gatherCenter[1] + Math.sin(orbit) * rad * 0.75;
                    const gz = state.gatherCenter[2] + Math.sin(orbit) * rad * 0.45;
                    sh.offset[0] += (gx - px - sh.offset[0]) * Math.min(1, dt * 8 * sh.gather);
                    sh.offset[1] += (gy - py - sh.offset[1]) * Math.min(1, dt * 8 * sh.gather);
                    sh.offset[2] += (gz - pz - sh.offset[2]) * Math.min(1, dt * 8 * sh.gather);
                } else {
                    sh.gather *= Math.exp(-dt / 0.2);
                    sh.offset[0] *= Math.exp(-dt * 4);
                    sh.offset[1] *= Math.exp(-dt * 4);
                    sh.offset[2] *= Math.exp(-dt * 4);
                }

                px += sh.offset[0]; py += sh.offset[1]; pz += sh.offset[2];
                sh.position[0] = px; sh.position[1] = py; sh.position[2] = pz;

                const proj = project(px, py, pz);
                let sx = proj[0], sy = proj[1];
                const depth = proj[2];

                // Pointer parting
                if (engaged && s.mouseStrength > 0) {
                    const dx = sx - ptrScreenX, dy = sy - ptrScreenY;
                    const dist = Math.hypot(dx, dy);
                    const reach = 120;
                    if (dist < reach && dist > 1) {
                        const push = (1 - dist / reach) * (1 - dist / reach) * 44 * s.mouseStrength * state.presence;
                        sx += (dx / dist) * push;
                        sy += (dy / dist) * push;
                    }
                }

                // Ring pulse flash
                let flash = sh.flash * Math.exp(-dt / 0.45);
                if (state.rings.length) {
                    const nx = ((sx - halfW) / halfH);
                    const ny = ((halfH - sy) / halfH);
                    for (const ring of state.rings) {
                        const life = ring.age / RING_SECONDS;
                        const strength = (1 - Math.exp(-ring.age / 0.06)) * (1 - life) * (1 - life);
                        const radius = Math.max(0, ring.age - level * 0.07) * 2.3;
                        const dist = Math.hypot(nx - ring.x, ny - ring.y);
                        const band = Math.exp(-Math.pow(dist - radius, 2) / 0.015) * strength;
                        if (band > 0.02) {
                            flash = Math.max(flash, band);
                            const out = Math.max(dist, 0.05);
                            sx += ((nx - ring.x) / out) * band * 26;
                            sy -= ((ny - ring.y) / out) * band * 26;
                        }
                    }
                }
                sh.flash = flash;

                const core = 1 - 0.45 * sh.lane * sh.lane;
                const worldSize = 0.064 * s.shardSize * sh.size * GROWTH[level] * appear * Math.sqrt(taper) * core;
                const screenSize = (worldSize * focal) / depth;
                if (screenSize < 0.8 || sx < -80 || sx > width + 80 || sy < -80 || sy > height + 80) continue;

                const dirScreen = Math.atan2(-ty, tx);
                const wave = 0.8 * Math.sin(angle) + 0.3 * Math.sin(s0 * TAU * 1.6 - state.roll * 0.55 + level * 0.9);
                const spin = dirScreen + sh.yaw * 0.6 + 0.09 * Math.sin(state.clock * sh.flutter[1] + sh.flutter[0]);
                const tiltCos = clamp(Math.cos(wave + sh.bank + flash * 1.4), -1, 1);

                renderLevelShards[level].push({
                    sx, sy, depth, size: screenSize, spin, tiltCos, tint: sh.tint,
                    shape: sh.shape, sides: sh.sides, flash, level, ny: (halfH - sy) / halfH
                });
            }

            // Draw back to front with depth-of-field softening & survey markers
            for (let level = LEVELS - 1; level >= 0; level -= 1) {
                const fade = FADE[level];

                // Survey markers (+)
                if (s.markers >= 0) {
                    const depth = DEPTHS[level];
                    const depthScale = depth / CAMERA;
                    const spacing = 0.46 * Math.pow(depthScale, 0.55);
                    const halfWm = ((aspect * depth) / (CAMERA * s.scale)) * 1.1 + spacing;
                    const halfHm = (depth / (CAMERA * s.scale)) * 1.1 + spacing;
                    const phase = MARKER_PHASES[level];
                    const i0 = Math.floor((state.markerDrift - halfWm) / spacing - phase[0]);
                    const i1 = Math.ceil((state.markerDrift + halfWm) / spacing - phase[0]);
                    const j0 = Math.floor(-halfHm / spacing - phase[1]);
                    const j1 = Math.ceil(halfHm / spacing - phase[1]);
                    const markerTint = mixRgb(s.shard, s.accent, 0.65);

                    for (let i = i0; i <= i1; i += 1) {
                        for (let j = j0; j <= j1; j += 1) {
                            if (latticeHash(level, i, j, 11) > (isMobile ? 0.34 : 0.46)) continue;
                            const x = (i + phase[0]) * spacing - state.markerDrift;
                            const y = (j + phase[1]) * spacing;
                            const p = project(x, y, CAMERA - depth);
                            if (p[0] < -10 || p[0] > width + 10 || p[1] < -10 || p[1] > height + 10) continue;

                            const blinkSeed = latticeHash(level, i, j, 23);
                            const blinkRate = latticeHash(level, i, j, 37);
                            const blink = blinkSeed < 0.08 ? 0.5 + 0.5 * Math.sin(state.clock * (1.4 + blinkRate * 2.2) + blinkRate * 40) : 0;
                            let ringBoost = 0;
                            if (state.rings.length) {
                                const nx = (p[0] - halfW) / halfH;
                                const ny = (halfH - p[1]) / halfH;
                                for (const ring of state.rings) {
                                    const radius = Math.max(0, ring.age - level * 0.07) * 2.3;
                                    const dist = Math.hypot(nx - ring.x, ny - ring.y);
                                    ringBoost += Math.exp(-Math.pow(dist - radius, 2) / 0.015) * (1 - ring.age / RING_SECONDS);
                                }
                            }
                            const ptrNear = engaged && level <= 2 && Math.hypot(p[0] - ptrScreenX, p[1] - ptrScreenY) < 62;
                            const alpha = clamp(fade * (0.28 + blink * 0.48 + ringBoost * 0.8 + (ptrNear ? 0.5 : 0)), 0, 0.92);
                            const arm = 3.2 * clamp(Math.sqrt(FOCUS / depth), 0.65, 1.25) * (1 + blink * 0.25);

                            ctx.strokeStyle = rgbStr(mixRgb(markerTint, white, 0.35), alpha);
                            ctx.lineWidth = 1;
                            if (s.markers === 1) {
                                ctx.fillStyle = ctx.strokeStyle;
                                ctx.beginPath();
                                ctx.arc(p[0], p[1], arm * 0.45, 0, TAU);
                                ctx.fill();
                            } else {
                                ctx.beginPath();
                                ctx.moveTo(p[0] - arm, p[1]);
                                ctx.lineTo(p[0] + arm, p[1]);
                                ctx.moveTo(p[0], p[1] - arm);
                                ctx.lineTo(p[0], p[1] + arm);
                                ctx.stroke();
                            }
                            if (blink > 0.62 || ptrNear) {
                                const r = arm * 2.1;
                                const c = r * 0.45;
                                ctx.strokeStyle = rgbStr(s.accent, alpha * 0.85);
                                ctx.beginPath();
                                ctx.moveTo(p[0] - r, p[1] - r + c); ctx.lineTo(p[0] - r, p[1] - r); ctx.lineTo(p[0] - r + c, p[1] - r);
                                ctx.moveTo(p[0] + r - c, p[1] - r); ctx.lineTo(p[0] + r, p[1] - r); ctx.lineTo(p[0] + r, p[1] - r + c);
                                ctx.moveTo(p[0] - r, p[1] + r - c); ctx.lineTo(p[0] - r, p[1] + r); ctx.lineTo(p[0] - r + c, p[1] + r);
                                ctx.moveTo(p[0] + r - c, p[1] + r); ctx.lineTo(p[0] + r, p[1] + r); ctx.lineTo(p[0] + r, p[1] + r - c);
                                ctx.stroke();
                            }
                        }
                    }
                }

                // Shards for this depth
                const list = renderLevelShards[level];
                list.sort((a, b) => b.depth - a.depth);
                const blurHint = level >= 3 ? s.depthOfField : 0;

                for (let idx = 0; idx < list.length; idx += 1) {
                    const item = list[idx];
                    const h = clamp(0.5 + item.ny * 0.45, 0, 1);
                    const tone = mixRgb(s.accent, s.shard, h);
                    const body = mixRgb(tone, mixRgb(s.shard, s.accent, 0.5), item.tint * 0.35);
                    const spec = clamp(Math.abs(Math.sin(item.spin * lightDir[0] + item.tiltCos * 1.4)), 0, 1);
                    const edgeCol = mixRgb(mixRgb(body, s.accent, 0.4), white, 0.42 + spec * 0.38);
                    const bodyAlpha = clamp((0.36 + 0.38 * (1 - blurHint * 0.55) + item.flash * 0.35) * fade, 0.08, 0.92);
                    const scaleY = Math.max(0.18, Math.abs(item.tiltCos));

                    ctx.save();
                    ctx.translate(item.sx, item.sy);
                    ctx.rotate(item.spin);
                    ctx.scale(1, scaleY);
                    ctx.beginPath();
                    for (let k = 0; k < item.sides; k += 1) {
                        const vx = item.shape[k * 2] * item.size;
                        const vy = item.shape[k * 2 + 1] * item.size;
                        if (k === 0) ctx.moveTo(vx, vy);
                        else ctx.lineTo(vx, vy);
                    }
                    ctx.closePath();

                    const grad = ctx.createLinearGradient(-item.size, -item.size * 0.5, item.size, item.size * 0.5);
                    if (item.flash > 0.15) {
                        grad.addColorStop(0, rgbStr(mixRgb(s.accent, white, 0.55), bodyAlpha + 0.2));
                        grad.addColorStop(1, rgbStr(body, bodyAlpha));
                    } else {
                        grad.addColorStop(0, rgbStr(mixRgb(body, white, 0.16 * spec), bodyAlpha));
                        grad.addColorStop(0.55, rgbStr(body, bodyAlpha * 0.72));
                        grad.addColorStop(1, rgbStr(mixRgb(body, s.accent, 0.45), bodyAlpha * 0.95));
                    }
                    ctx.fillStyle = grad;
                    ctx.fill();

                    // Thick glass rim light along edges
                    ctx.strokeStyle = rgbStr(edgeCol, clamp((0.45 + spec * 0.45 + item.flash * 0.45) * fade, 0, 0.95));
                    ctx.lineWidth = Math.max(0.65, 1.05 - level * 0.12);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            // Vignette
            if (s.vignette > 0) {
                const rad = Math.hypot(halfW, halfH);
                const vig = ctx.createRadialGradient(halfW, halfH, rad * (1 - s.vignette * 0.85), halfW, halfH, rad);
                vig.addColorStop(0, "rgba(11, 7, 18, 0)");
                vig.addColorStop(1, `rgba(11, 7, 18, ${clamp(s.vignette * 1.4, 0, 0.75).toFixed(2)})`);
                ctx.fillStyle = vig;
                ctx.fillRect(0, 0, width, height);
            }
        };

        const local = event => {
            const rect = container.getBoundingClientRect();
            return {
                point: [
                    (event.clientX - rect.left) / Math.max(rect.width, 1),
                    (event.clientY - rect.top) / Math.max(rect.height, 1)
                ],
                inside: event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
            };
        };

        const onMove = event => {
            const hit = local(event);
            state.inside = hit.inside;
            if (hit.inside) state.pointer = hit.point;
        };
        const onLeave = () => { state.inside = false; };
        const onDown = event => {
            if (event.button !== 0 && event.pointerType === "mouse") return;
            if (prefersReduced() || !s.mouseInteraction) return;
            if (event.target instanceof Element && event.target.closest('a, button, input, textarea, select, label, [role="button"], .modal, .expense-card')) return;
            const hit = local(event);
            if (!hit.inside) return;
            state.pointer = hit.point;
            state.pressAt = state.clock;
            state.pressPoint = hit.point;
        };
        const onUp = () => {
            if (state.pressAt < 0) return;
            if (!state.holding && s.pulseOnClick && state.pressPoint) {
                const aspect = width / Math.max(height, 1);
                state.rings.push({
                    x: (state.pressPoint[0] * 2 - 1) * aspect,
                    y: 1 - state.pressPoint[1] * 2,
                    age: 0
                });
                if (state.rings.length > MAX_RINGS) state.rings.shift();
            }
            state.pressAt = -1;
            state.holding = false;
        };

        const ro = new ResizeObserver(resize);
        ro.observe(container);
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("pointerdown", onDown);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        document.documentElement.addEventListener("pointerleave", onLeave);

        resize();
        raf = requestAnimationFrame(drawFrame);

        return () => {
            alive = false;
            cancelAnimationFrame(raf);
            ro.disconnect();
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerdown", onDown);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            document.documentElement.removeEventListener("pointerleave", onLeave);
        };
    }

    function mountAeroShards(container, options = {}) {
        if (!container) return () => {};
        container.classList.add(ROOT);

        const canvas = document.createElement("canvas");
        canvas.className = CANVAS;
        container.appendChild(canvas);

        const s = {
            shard: hexToRgb01(options.shardColor || "#896ABD", [0.54, 0.42, 0.74]),
            accent: hexToRgb01(options.accentColor || "#A855F7", [0.66, 0.33, 0.97]),
            paper: options.backgroundColor && options.backgroundColor !== "transparent"
                ? hexToRgb01(options.backgroundColor, null)
                : null,
            lightMode: Boolean(options.lightMode),
            placement: Math.max(0, PLACEMENTS.indexOf(options.placement || "full")),
            material: MATERIALS[options.material] || MATERIALS.glass,
            count: Math.round(clamp(options.count ?? 1300, 100, 6000)),
            shardSize: clamp(options.shardSize ?? 1, 0.2, 4),
            spread: clamp(options.spread ?? 1, 0, 3),
            twist: clamp(options.twist ?? 1, 0, 3),
            billow: clamp(options.billow ?? 1, 0, 3),
            speed: clamp(options.speed ?? 1, 0, 4),
            scale: clamp(options.scale ?? 1, 0.4, 2.5),
            depthOfField: clamp(options.depthOfField ?? 0.75, 0, 1),
            glow: clamp(options.glow ?? 0.35, 0, 2),
            grain: clamp(options.grain ?? 0.06, 0, 0.5),
            vignette: clamp(options.vignette ?? 0.3, 0, 1),
            intro: options.intro !== false,
            mouseInteraction: options.mouseInteraction !== false,
            mouseStrength: clamp(options.mouseStrength ?? 0.6, 0, 1),
            markers: MARKER_STYLES[options.markers || "plus"] ?? -1,
            pulseOnClick: options.pulseOnClick !== false,
            holdToGather: options.holdToGather !== false,
            parallax: clamp(options.parallax ?? 0.5, 0, 1),
            paused: Boolean(options.paused),
            dpr: Math.max(0.5, options.dpr ?? 2)
        };

        // Run faithful Canvas 2D renderer immediately for instant first paint on all devices
        const cleanupFallback = mountCanvasFallback(container, canvas, s);

        return () => {
            cleanupFallback();
            canvas.remove();
        };
    }

    window.mountAeroShards = mountAeroShards;
})();
