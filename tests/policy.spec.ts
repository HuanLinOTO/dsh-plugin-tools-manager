/**
 * policy.spec.ts — unit tests for the global enable/disable policy.
 *
 * Since 0.2.2 the model-visible layer is a per-agent `ctx.tools.restrict()`
 * mask (the prompt waterfall no longer carries tool declarations), while the
 * execution layer stays `ctx.tools.guard()`.
 *
 * @module dsh-tools-manager/tests/policy
 */

import { describe, it, expect, vi } from 'vitest'
import { filterTools, disabledReason, DISABLED_REASON_PREFIX, installPolicy } from '../src/policy.ts'

describe('filterTools', () => {
  it('removes disabled tools from the list', () => {
    const tools = [
      { name: 'tool_a', description: 'a' },
      { name: 'tool_b', description: 'b' },
      { name: 'tool_c', description: 'c' },
    ]
    expect(filterTools(tools, new Set(['tool_b'])).map(t => t.name)).toEqual(['tool_a', 'tool_c'])
  })

  it('returns a copy when the disabled set is empty', () => {
    const tools = [{ name: 'tool_a', description: 'a' }]
    const result = filterTools(tools, new Set())
    expect(result).toEqual(tools)
    expect(result).not.toBe(tools)
  })

  it('returns an empty array when all tools are disabled', () => {
    const tools = [{ name: 'tool_a' }, { name: 'tool_b' }]
    expect(filterTools(tools, new Set(['tool_a', 'tool_b']))).toEqual([])
  })
})

describe('disabledReason', () => {
  it('produces the canonical reason string', () => {
    expect(disabledReason('my_tool')).toBe(`${DISABLED_REASON_PREFIX} "my_tool"`)
  })

  it('JSON-encodes the tool name (handles special characters)', () => {
    expect(disabledReason('tool "quoted"')).toContain('"tool \\"quoted\\""')
  })
})

describe('installPolicy', () => {
  /** Harness that models the two seams the policy installs. */
  function makeHarness(known: string[]) {
    const lists = new Map<object, string[]>()
    const restrictions: Array<{ agent: object; deny: string[]; lift: () => void }> = []
    const listeners = new Map<string, (...args: never[]) => unknown>()
    let guardCb: ((exec: Readonly<{ name: string }>) => string | undefined) | undefined
    let guardDisposed = false

    const agent = {
      ctx: {
        tools: {
          restrict: vi.fn((filter: { deny?: string[] }) => {
            const entry = { agent, deny: [...(filter.deny ?? [])], lift: vi.fn() }
            restrictions.push(entry)
            lists.set(agent, entry.deny)
            return () => {
              entry.lift()
              const index = restrictions.indexOf(entry)
              if (index >= 0) restrictions.splice(index, 1)
              lists.delete(agent)
            }
          }),
        },
      },
    }

    const ctx = {
      on: (event: string, cb: (...args: never[]) => unknown) => {
        listeners.set(event, cb)
        return () => listeners.delete(event)
      },
      inject: (_names: string[], cb: (sub: unknown) => void) => {
        cb({ agents: { list: () => [] } })
      },
      tools: {
        schemas: () => known.map(name => ({ name })),
        guard: (g: typeof guardCb) => {
          guardCb = g
          return () => {
            guardDisposed = true
            guardCb = undefined
          }
        },
      },
      logger: () => ({ warn: vi.fn(), info: vi.fn() }),
    }

    return {
      ctx,
      agent,
      restrictions,
      fireCreated: () => (listeners.get('agent/created') as (payload: { agent: object }) => void)({ agent }),
      fireToolsChange: () => (listeners.get('tools/change') as () => void)(),
      guard: (name: string) => {
        if (guardCb === undefined) throw new Error('no guard registered')
        return guardCb({ name })
      },
      guardDisposed: () => guardDisposed,
    }
  }

  it('returns a handle with dispose and refresh', () => {
    const h = makeHarness(['read'])
    const policy = installPolicy(h.ctx as never, () => new Set())
    expect(policy.dispose).toBeTypeOf('function')
    expect(policy.refresh).toBeTypeOf('function')
    policy.dispose()
  })

  it('guard denies disabled tools and allows the rest', () => {
    const h = makeHarness(['read', 'web_search'])
    installPolicy(h.ctx as never, () => new Set(['web_search']))
    expect(h.guard('web_search')).toContain('disabled by tools-manager')
    expect(h.guard('read')).toBeUndefined()
  })

  it('installs a restriction mask on agent/created', () => {
    const h = makeHarness(['read', 'web_search'])
    installPolicy(h.ctx as never, () => new Set(['web_search']))
    h.fireCreated()
    expect(h.restrictions).toHaveLength(1)
    expect(h.restrictions[0].deny).toEqual(['web_search'])
  })

  it('never names the reserved run_code transport', () => {
    const h = makeHarness(['read', 'run_code'])
    installPolicy(h.ctx as never, () => new Set(['read', 'run_code']))
    h.fireCreated()
    expect(h.restrictions[0].deny).toEqual(['read'])
  })

  it('ignores names that are not registered globally', () => {
    const h = makeHarness(['read'])
    installPolicy(h.ctx as never, () => new Set(['read', 'ghost_tool']))
    h.fireCreated()
    expect(h.restrictions[0].deny).toEqual(['read'])
  })

  it('refresh re-installs the mask when the set changes and is a no-op otherwise', () => {
    const h = makeHarness(['read', 'web_search'])
    let disabled = new Set(['read'])
    const policy = installPolicy(h.ctx as never, () => disabled)
    h.fireCreated()
    expect(h.restrictions).toHaveLength(1)

    policy.refresh()
    expect(h.restrictions).toHaveLength(1)

    disabled = new Set(['read', 'web_search'])
    policy.refresh()
    expect(h.restrictions).toHaveLength(1)
    expect(h.restrictions[0].deny).toEqual(['read', 'web_search'])
  })

  it('tools/change converges the mask without a remount', () => {
    const h = makeHarness(['read', 'web_search'])
    let disabled = new Set(['read'])
    installPolicy(h.ctx as never, () => disabled)
    h.fireCreated()

    disabled = new Set()
    h.fireToolsChange()
    expect(h.restrictions).toHaveLength(0)
  })

  it('dispose lifts restrictions and removes the guard', () => {
    const h = makeHarness(['read'])
    const policy = installPolicy(h.ctx as never, () => new Set(['read']))
    h.fireCreated()
    expect(h.restrictions).toHaveLength(1)

    policy.dispose()
    expect(h.restrictions).toHaveLength(0)
    expect(h.guardDisposed()).toBe(true)
    expect(() => h.guard('read')).toThrow('no guard registered')
  })
})
