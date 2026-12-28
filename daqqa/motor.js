// Everything that can shake: the motor of a phone, or a game controller plugged into a computer. Also shows and logs every beat, for the helper beside the person.
export class Motor {
    constructor(show = () => {}) { this.show = show; this.run = 0; this.power = 1; this.busy = false; this.force = null; }
    pad() { return [...(navigator.getGamepads?.() ?? [])].find((p) => p?.vibrationActuator) ?? null; }
    phone() { return typeof navigator.vibrate === 'function' && (matchMedia('(pointer:coarse)').matches || /Android/i.test(navigator.userAgent)); }
    kind() { return this.phone() ? 'phone' : this.pad() ? 'pad' : 'none'; }
    stop() { this.run++; this.busy = false; navigator.vibrate?.(0); this.pad()?.vibrationActuator.reset?.(); this.show(false); }
    /** beats: [on, off, on ...] in ms. Resolves true when it was felt to the end, false when something else took over. */
    async play(beats, after = 0) {
        const me = ++this.run; this.busy = true; const pad = !this.phone() && this.pad(); let t = performance.now();
        for (let i = 0; i < beats.length;) { // browsers cut long patterns, so they go out in pieces that end with a pause
            let n = Math.min(beats.length - i, 60); if (n % 2 && i + n < beats.length) n++; const part = beats.slice(i, i + n); i += n; if (navigator.vibrate) navigator.vibrate(part.length % 2 ? part : part.slice(0, -1));
            for (let k = 0; k < part.length; k++) { if (me !== this.run) return false; if (k % 2 === 0) { this.show(true); pad?.vibrationActuator.playEffect('dual-rumble', { duration: part[k], strongMagnitude: 1, weakMagnitude: 1 }).catch(() => {}); } else this.show(false); t += part[k]; await new Promise((r) => setTimeout(r, Math.max(0, t - performance.now()))); } this.show(false); }
        if (after) await new Promise((r) => setTimeout(r, after)); if (me !== this.run) return false; this.busy = false; return true;
    }
    /** Short signals that are not letters. */
    sign(name) { return this.play({ tick: [25], yes: [60, 70, 60], done: [60, 70, 60, 70, 260], end: [30, 50, 30, 50, 30, 50, 30], no: [450], edge: [90], start: [250, 120, 60, 120, 60] }[name], 180); }
}
