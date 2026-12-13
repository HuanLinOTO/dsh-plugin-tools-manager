/**
 * policy.ts — global tool enable/disable (DSH 0.2.3).
 *
 * Since rc.2 the prompt waterfall no longer carries tool declarations: its
 * `PromptPresentation` has no `tools`, and a returned `tools` array is ignored.
 * Visibility is decided by the step admission set, and a plugin can narrow it
 * per agent with `ctx.tools.restrict({ deny })` (scoped contexts only, and
 * `run_code` cannot be named). Execution is still denied by the monotonic
 * `ctx.tools.guard()`, which keeps working across native and PTC modes.
 *
 * Two layers therefore stay consistent:
 *
 *   | Layer          | Seam                          | Effect |
 *   |----------------|-------------------------------|--------|
 *   | Hidden (model) | `agent.ctx.tools.restrict()`   | Removes disabled names from that agent's visible set |
 *   | Denied (exec)  | `ctx.tools.guard()`            | Denies calls, including `run_code` subcalls |
 *
 * Restrictions are compiled per call, so a settings change re-applies them:
 * `refresh()` disposes the previous mask and installs the current one. The
 * policy also re-applies on `tools/change` (the event restriction changes
 * emit) so edits made outside the HTTP gateway converge without a remount.
 *
 * @module dsh-tools-manager/policy
 */
/** Canonical denial reason returned by the guard for a disabled tool. */
export const DISABLED_REASON_PREFIX = 'tool is disabled by tools-manager:';
/** `run_code` is the PTC transport and cannot be restricted by name. */
const RESERVED = 'run_code';
/**
 * Build the canonical denial reason string.
 * @param toolName - the disabled tool's name.
 * @returns the reason handed to {@link ToolGuard}.
 */
export function disabledReason(toolName) {
    return `${DISABLED_REASON_PREFIX} ${JSON.stringify(toolName)}`;
}
/**
 * Pure helper: filter a tool schema list by a disabled-name set.
 *
 * Kept for callers that transform a plain tool list (tests, HTTP view); the
 * live policy applies a per-agent `restrict({ deny })` mask instead of
 * rewriting a prompt section.
 * @param tools - the input tool schemas.
 * @param disabled - the disabled-name set.
 * @returns the input list with disabled tools removed.
 */
export function filterTools(tools, disabled) {
    if (disabled.size === 0)
        return [...tools];
    return tools.filter(tool => !disabled.has(tool.name));
}
/** Whether two deny lists name the same set. */
function sameDeny(left, right) {
    if (left.length !== right.length)
        return false;
    const set = new Set(left);
    return right.every(name => set.has(name));
}
/**
 * Install the two-layer enable/disable policy.
 *
 * @param ctx - host context carrying `tools` (and optionally `agents`).
 * @param disabled - a thunk returning the current disabled-name set.
 * @returns the handle that lifts the policy and refreshes it after edits.
 */
export function installPolicy(ctx, disabled) {
    const applied = new Map();
    const cleanups = [];
    let closed = false;
    /**
     * Global names a scoped restriction may legitimately name.
     *
     * `getAll()` is the deployment-global view (same view the removed
     * `schemas()` returned); agent/preset-scoped registrations are not part of
     * it. `deny` accepts any name, so an unknown name is harmless — the filter
     * below merely keeps the mask limited to tools this view can see.
     * @returns the names the unscoped registry view offers.
     */
    const knownNames = () => {
        try {
            return new Set(ctx.tools.getAll().map(definition => definition.name));
        }
        catch {
            return new Set();
        }
    };
    /** Disabled names that exist globally and may be restricted. */
    const denyFor = (known) => [...disabled()].filter(name => name !== RESERVED && known.has(name));
    const applyTo = (agent, known) => {
        if (closed)
            return;
        const deny = denyFor(known);
        const previous = applied.get(agent);
        if (previous !== undefined && sameDeny(previous.deny, deny))
            return;
        previous?.dispose();
        if (deny.length === 0) {
            applied.set(agent, { dispose: () => { }, deny });
            return;
        }
        try {
            const dispose = agent.ctx.tools.restrict({ deny });
            applied.set(agent, { dispose, deny });
        }
        catch (error) {
            ctx.logger('tools-manager').warn('tools-manager: tools.restrict() failed: %o', error);
        }
    };
    const refresh = () => {
        if (closed)
            return;
        const known = knownNames();
        for (const agent of [...applied.keys()])
            applyTo(agent, known);
    };
    const onAgentCreated = ctx.on('agent/created', ({ agent }) => {
        applyTo(agent, knownNames());
        return undefined;
    });
    cleanups.push(onAgentCreated);
    // Tool registration changes can make a disabled name restriable or remove it;
    // restriction changes also land here, and the set comparison stops the loop.
    const onToolsChange = ctx.on('tools/change', () => {
        refresh();
        return undefined;
    });
    cleanups.push(onToolsChange);
    // Agents that already exist when this plugin (re)applies still need a mask.
    ctx.inject(['agents'], (agentsCtx) => {
        const registry = agentsCtx.agents;
        if (registry === undefined)
            return;
        const known = knownNames();
        for (const agent of registry.list())
            applyTo(agent, known);
    });
    const guard = (exec) => {
        const set = disabled();
        if (set.size === 0)
            return undefined;
        if (set.has(exec.name))
            return disabledReason(exec.name);
        return undefined;
    };
    const disposeGuard = ctx.tools.guard(guard);
    return {
        refresh,
        dispose() {
            if (closed)
                return;
            closed = true;
            disposeGuard();
            for (const cleanup of cleanups.splice(0))
                cleanup();
            for (const entry of applied.values())
                entry.dispose();
            applied.clear();
        },
    };
}
