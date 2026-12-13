/**
 * registry.spec.ts — unit tests for the ToolRegistry attribution engine.
 *
 * Tests the snapshot-diff attribution algorithm without a real cordis context:
 * the registry's constructor registers listeners on `ctx`, but the tests drive
 * `reconcile()` indirectly by emitting `tools/change` through a mock ctx, and
 * drive `internal/plugin` / `internal/status` the same way.
 *
 * @module dsh-tools-manager/tests/registry
 */

import { describe, it, expect, vi } from 'vitest'
import { ToolRegistry, BASELINE_GROUP, UNKNOWN_GROUP } from '../src/registry.ts'

/**
 * Minimal mock ctx: captures `on()` registrations so tests can fire events,
 * and returns a controllable `tools.getAll()`. Also provides `ctx.registry.values()`
 * (for plugin enumeration).
 */
interface MockCtx {
  on: (event: string, cb: (...args: unknown[]) => void) => () => void
  tools: {
    getAll: () => unknown[]
  }
  registry: { values: () => Iterable<{ name?: string; fibers: Array<{ name: string; state: number; uid: number | null }> }> }
  logger: (...args: unknown[]) => { info: (...a: unknown[]) => void; debug: (...a: unknown[]) => void; warn: (...a: unknown[]) => void }
}

/**
 * One mock tool definition. `@deepseek-ai/dsh-tools`'s `projectToolSchema` only
 * reads `name`/`description`/`parameters` (and `deferLoading`), so a plain
 * object stands in for the real `ToolDefinition`.
 */
function tool(name: string, description: string, parameters: unknown = {}): {
  name: string
  description: string
  parameters: unknown
} {
  return { name, description, parameters }
}

function makeMockCtx(initialTools: unknown[] = [], runtimes: { name?: string; fibers: Array<{ name: string; state: number; uid: number | null }> }[] = []): MockCtx & { fire: (event: string, ...args: unknown[]) => void } {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>()
  const tools = [...initialTools]
  return {
    on: (event: string, cb: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? []
      list.push(cb)
      listeners.set(event, list)
      return () => {
        const l = listeners.get(event)
        if (l) {
          const idx = l.indexOf(cb)
          if (idx >= 0) l.splice(idx, 1)
        }
      }
    },
    tools: {
      getAll: () => [...tools],
    },
    registry: { values: () => runtimes },
    logger: () => ({ info: vi.fn(), debug: vi.fn(), warn: vi.fn() }),
    fire: (event: string, ...args: unknown[]) => {
      const list = listeners.get(event) ?? []
      for (const cb of list) cb(...args)
    },
  }
}

/** Swap the getAll() return value and fire `tools/change`. */
function setTools(ctx: MockCtx & { fire: (event: string, ...args: unknown[]) => void }, tools: unknown[]): void {
  ctx.tools.getAll = () => [...tools]
  ctx.fire('tools/change')
}

describe('ToolRegistry baseline', () => {
  it('attributes pre-existing tools to the baseline group', () => {
    const ctx = makeMockCtx([
      tool('run_python', 'python'),
      tool('run_node', 'node'),
    ])
    const reg = new ToolRegistry(ctx as never)

    const tree = reg.getTree()
    expect(tree).toHaveLength(1)
    expect(tree[0]!.name).toBe(BASELINE_GROUP)
    expect(tree[0]!.tools.map(t => t.name)).toEqual(['run_python', 'run_node'])
  })

  it('handles an empty baseline', () => {
    const ctx = makeMockCtx([])
    const reg = new ToolRegistry(ctx as never)
    expect(reg.getTree()).toEqual([])
  })
})

describe('ToolRegistry attribution on tools/change', () => {
  it('attributes new tools to the pending plugin (stack top)', () => {
    const ctx = makeMockCtx([])
    const reg = new ToolRegistry(ctx as never)

    // Simulate a plugin fiber being created (pushed onto pending stack).
    ctx.fire('internal/plugin', { name: 'my-plugin', state: 1, uid: 1 })
    // Tools registered during apply():
    setTools(ctx, [
      tool('tool_a', 'a'),
      tool('tool_b', 'b'),
    ])
    // Plugin finishes loading → ACTIVE
    ctx.fire('internal/status', { name: 'my-plugin', state: 2, uid: 1 })

    const tree = reg.getTree()
    const group = tree.find(g => g.name === 'my-plugin')
    expect(group).toBeDefined()
    expect(group!.tools.map(t => t.name)).toEqual(['tool_a', 'tool_b'])
  })

  it('attributes tools to unknown group when no plugin is pending', () => {
    const ctx = makeMockCtx([])
    const reg = new ToolRegistry(ctx as never)

    // No internal/plugin fired — tools appear out of band.
    setTools(ctx, [tool('mystery_tool', 'm', {})])

    const tree = reg.getTree()
    const group = tree.find(g => g.name === UNKNOWN_GROUP)
    expect(group).toBeDefined()
    expect(group!.tools.map(t => t.name)).toEqual(['mystery_tool'])
  })

  it('removes tools from their group when unregistered', () => {
    const ctx = makeMockCtx([
      tool('baseline_tool', 'b'),
    ])
    const reg = new ToolRegistry(ctx as never)

    ctx.fire('internal/plugin', { name: 'my-plugin', state: 1, uid: 1 })
    setTools(ctx, [
      tool('baseline_tool', 'b'),
      tool('tool_a', 'a'),
    ])
    ctx.fire('internal/status', { name: 'my-plugin', state: 2, uid: 1 })

    // tool_a unregistered
    setTools(ctx, [tool('baseline_tool', 'b', {})])

    const tree = reg.getTree()
    const myGroup = tree.find(g => g.name === 'my-plugin')
    // Empty groups are now retained (they may represent loaded plugins).
    expect(myGroup).toBeDefined()
    expect(myGroup!.tools).toEqual([])
    const baseGroup = tree.find(g => g.name === BASELINE_GROUP)
    expect(baseGroup!.tools.map(t => t.name)).toEqual(['baseline_tool'])
  })

  it('refreshes description/parameters of an existing tool in place', () => {
    const ctx = makeMockCtx([
      tool('tool_a', 'old desc', { old: true }),
    ])
    const reg = new ToolRegistry(ctx as never)

    setTools(ctx, [tool('tool_a', 'new desc', { new: true })])

    const tree = reg.getTree()
    const entry = tree[0]!.tools[0]!
    expect(entry.description).toBe('new desc')
    expect(entry.parameters).toEqual({ new: true })
  })
})

describe('ToolRegistry plugin disposal', () => {
  it('clears a plugin group on DISPOSED status', () => {
    const ctx = makeMockCtx([])
    const reg = new ToolRegistry(ctx as never)

    ctx.fire('internal/plugin', { name: 'my-plugin', state: 1, uid: 1 })
    setTools(ctx, [tool('tool_a', 'a', {})])
    ctx.fire('internal/status', { name: 'my-plugin', state: 2, uid: 1 })

    // Plugin disposed: its tools auto-unregister via effect cleanup, then
    // internal/status fires DISPOSED.
    setTools(ctx, [])
    ctx.fire('internal/status', { name: 'my-plugin', state: 4, uid: null })

    const tree = reg.getTree()
    expect(tree.find(g => g.name === 'my-plugin')).toBeUndefined()
  })
})

describe('ToolRegistry isDisabled', () => {
  it('returns true for tools in the disabled set', () => {
    const ctx = makeMockCtx([])
    const reg = new ToolRegistry(ctx as never)
    const set = new Set(['tool_a'])
    expect(reg.isDisabled('tool_a', set)).toBe(true)
    expect(reg.isDisabled('tool_b', set)).toBe(false)
  })
})
