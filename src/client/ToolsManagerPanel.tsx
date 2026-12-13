/**
 * ToolsManagerPanel — this bundle row's configuration card on the Plugins
 * page (`plugins.row.config`, keyed `<package name>#<row id>`).
 *
 * `view: 'summary'` renders the one-liner the row's page shows as its
 * description fallback; `view: 'page'` renders the tool tree. The page draws
 * the title, icon, and crumb itself — this card draws only fields and copy.
 *
 * The tree renders tools as a **collapsible prefix tree** (built from tool
 * names split on `__` and `_`). Internal nodes show an aggregate enable/
 * disable count and act as a batch toggle for all descendant tools. Leaf
 * nodes are the actual tools with individual enable/disable buttons.
 *
 * Reads/writes through the `/tools-manager/api/list|set` HTTP route. The
 * bound `form` (present once the Host serves the entry's config) is the
 * availability gate: without it the row is stopped and the card says so
 * instead of drawing a tree whose writes cannot land.
 *
 * @module dsh-tools-manager/client/ToolsManagerPanel
 */

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Button, IconChevronRightOutlineMedium, Pill } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import {
  buildPrefixTree,
  collectLeafNames,
  countLeaves,
  type TreeNode,
} from './prefixTree.ts'

/** One tool row in the tree. */
interface ToolRow {
  name: string
  description: string
  disabled: boolean
}

/** One plugin group in the tree. */
interface PluginGroupRow {
  name: string
  tools: ToolRow[]
}

/** Wire view from `/tools-manager/api/list|set`. */
interface TreeView {
  plugins: PluginGroupRow[]
}

/** Standard JSON response envelope from the HTTP route. */
interface ApiEnvelope {
  ok?: boolean
  value?: TreeView
  error?: { code?: string; message?: string }
}

/** Props the Plugins page binds: the requested view (`summary` one-liner or
 * `page` form) and, for `page`, the Host-served entry form — undefined when
 * the row is stopped and its config is not being served. */
export type ToolsManagerPanelProps = PropsRuntime<'plugins.row.config'>

/* ---- Design language ---- */
const sectionStyle: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 12,
  color: 'var(--dsw-alias-label-primary)',
}
const introStyle: CSSProperties = {
  margin: 0, fontSize: 14, lineHeight: '22px', color: 'var(--dsw-alias-label-tertiary)',
}
const treeStyle: CSSProperties = {
  margin: '8px 0 0', display: 'flex', flexDirection: 'column', gap: 1,
}
const errorStyle: CSSProperties = {
  margin: 0, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-state-error-primary)',
}
const noteStyle: CSSProperties = {
  margin: 0, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)',
}
const emptyStyle: CSSProperties = {
  margin: '12px 0', fontSize: 14, color: 'var(--dsw-alias-label-tertiary)',
}
const metaStyle: CSSProperties = {
  fontSize: 11, lineHeight: '16px', color: 'var(--dsw-alias-label-tertiary)',
  fontFamily: 'ui-monospace, monospace',
}

/* ---- Node styles ---- */
const INDENT = 20 // px per depth level

function nodeHeaderStyle(depth: number): CSSProperties {
  return {
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '5px 8px', cursor: 'pointer', borderRadius: 6,
    userSelect: 'none',
    marginLeft: depth * INDENT,
  }
}
const nodeHeaderClass = 'tm-node-header'
const nodeLabelStyle: CSSProperties = {
  fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)',
  fontFamily: 'ui-monospace, monospace',
}
const nodeActionsStyle: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto',
}

/* ---- Leaf styles ---- */
function leafRowStyle(depth: number): CSSProperties {
  return {
    display: 'flex', alignItems: 'flex-start', gap: 8,
    padding: '5px 8px', borderRadius: 6,
    marginLeft: depth * INDENT,
  }
}
const leafRowClass = 'tm-leaf-row'
const leafInfoStyle: CSSProperties = {
  flex: 1, minWidth: 0,
}
const leafNameStyle: CSSProperties = {
  fontSize: 13, fontWeight: 500, color: 'var(--dsw-alias-label-primary)',
  fontFamily: 'ui-monospace, monospace',
  wordBreak: 'break-all',
}
const leafDescStyle: CSSProperties = {
  fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)',
  marginTop: 2, wordBreak: 'break-word',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
}
const leafToggleStyle: CSSProperties = {
  flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6,
}

/** Chevron icon — rotates 90° when open. Uses the official dsh icon primitive. */
function Chevron({ open }: { open: boolean }): ReactNode {
  return (
    <IconChevronRightOutlineMedium
      size={14}
      className={open ? 'chevron-open' : 'chevron-closed'}
    />
  )
}

/** The bundle row's configuration card: summary one-liner or tool tree page. */
export function ToolsManagerPanel(props: ToolsManagerPanelProps): ReactNode {
  // The row page draws the title/icon/crumb; `summary` is the one-liner it
  // shows when the row carries no description of its own.
  if (props.view === 'summary') {
    return '按来源插件分组列出已注册工具，支持单个或按前缀批量启停；禁用的工具对模型不可见且执行被拒，跨会话持久化。仅枚举部署级（全局作用域）注册表，预设作用域与 PTC 绑定不列出。'
  }
  // `page` without a served form: the row is stopped (or the Host is not
  // serving its config), so the tree's writes cannot land — say so instead.
  if (props.form === undefined) {
    return (
      <section style={sectionStyle}>
        <p style={introStyle}>工具启停当前不可用：该行已停用，或 Host 暂未提供其配置。请在插件页启用本插件的行后重试。</p>
      </section>
    )
  }
  return <ToolTreeCard />
}

/** The interactive tool tree, rendered as the row configuration page body. */
function ToolTreeCard(): ReactNode {
  const [plugins, setPlugins] = useState<PluginGroupRow[]>([])
  const [error, setError] = useState<string | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [pendingTools, setPendingTools] = useState<Set<string>>(new Set())

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch('/tools-manager/api/list', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
      const body = (await res.json()) as ApiEnvelope
      if (body.ok === true && body.value !== undefined) {
        setPlugins(body.value.plugins)
        setError(undefined)
      } else {
        setError(body.error?.message ?? '加载失败')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  /** Toggle a single tool. */
  const toggleOne = useCallback(async (toolName: string, disabled: boolean): Promise<void> => {
    setBusy(true)
    setPendingTools(prev => new Set(prev).add(toolName))
    setError(undefined)
    try {
      const res = await fetch('/tools-manager/api/set', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ toolName, disabled }),
      })
      const body = (await res.json()) as ApiEnvelope
      if (body.ok === true && body.value !== undefined) {
        setPlugins(body.value.plugins)
      } else {
        setError(body.error?.message ?? '切换失败')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
      setPendingTools(prev => { const next = new Set(prev); next.delete(toolName); return next })
    }
  }, [])

  /** Batch-toggle all descendant tools under a prefix node. */
  const toggleNode = useCallback(async (node: TreeNode): Promise<void> => {
    const names = collectLeafNames(node)
    if (names.length === 0) return
    const toolMap = new Map<string, boolean>()
    for (const g of plugins) {
      for (const t of g.tools) toolMap.set(t.name, t.disabled)
    }
    const anyEnabled = names.some(n => toolMap.get(n) !== true)
    const targetDisabled = anyEnabled
    const toToggle = names.filter(n => toolMap.get(n) !== targetDisabled)
    if (toToggle.length === 0) return

    setBusy(true)
    setPendingTools(prev => { const next = new Set(prev); for (const n of toToggle) next.add(n); return next })
    setError(undefined)
    try {
      let lastBody: ApiEnvelope | undefined
      for (const name of toToggle) {
        const res = await fetch('/tools-manager/api/set', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ toolName: name, disabled: targetDisabled }),
        })
        lastBody = (await res.json()) as ApiEnvelope
        if (lastBody.ok !== true) {
          setError(lastBody.error?.message ?? `批量切换失败: ${name}`)
          break
        }
      }
      if (lastBody?.ok === true && lastBody.value !== undefined) {
        setPlugins(lastBody.value.plugins)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
      setPendingTools(prev => { const next = new Set(prev); for (const n of toToggle) next.delete(n); return next })
    }
  }, [plugins])

  const allTools = useMemo(() => {
    const tools: ToolRow[] = []
    for (const g of plugins) tools.push(...g.tools)
    return tools
  }, [plugins])

  const tree = useMemo(() => buildPrefixTree(allTools), [allTools])
  const totalTools = allTools.length
  const disabledCount = allTools.filter(t => t.disabled).length

  return (
    <section style={sectionStyle}>
      <p style={introStyle}>
        按工具名前缀分组的可折叠树。点击节点展开/折叠，内部节点支持批量启停子工具。禁用的工具对模型不可见且执行被拒，跨会话持久化。
      </p>
      <p style={noteStyle}>
        仅列出部署级（全局作用域）工具注册表：agent/预设作用域注册的工具与 PTC 根注册表下的绑定无法枚举（PTC 根只暴露 run_code），因此某些预设下本树可能不完整。
      </p>
      <p style={metaStyle}>
        共 {plugins.length} 个插件 · {totalTools} 个工具 · {disabledCount} 个已禁用
      </p>

      {error !== undefined && <p style={errorStyle}>{error}</p>}

      {loading
        ? <p style={introStyle}>加载中…</p>
        : totalTools === 0
          ? <p style={emptyStyle}>当前没有可枚举的工具（部署级工具注册表为空）。</p>
          : (
            <div style={treeStyle}>
              {tree.map(node => (
                <TreeEntry
                  key={node.kind === 'node' ? node.prefix : node.name}
                  node={node}
                  depth={0}
                  pendingTools={pendingTools}
                  busy={busy}
                  onToggleTool={toggleOne}
                  onToggleNode={toggleNode}
                />
              ))}
            </div>
          )}

      {/* Chevron rotation + node hover via scoped <style> — inline styles can't
          do :hover or class-based transforms without a stylesheet. */}
      <style>{`
        .chevron-closed { transition: transform 0.15s ease; transform: rotate(0deg); }
        .chevron-open { transition: transform 0.15s ease; transform: rotate(90deg); }
        .tm-node-header:hover { background: var(--dsw-alias-bg-module-platform, rgba(0,0,0,0.04)); }
        .tm-leaf-row:hover { background: var(--dsw-alias-bg-module-platform, rgba(0,0,0,0.04)); }
      `}</style>
    </section>
  )
}

/** Render one tree entry (internal node or leaf). */
function TreeEntry(props: {
  node: TreeNode
  depth: number
  pendingTools: Set<string>
  busy: boolean
  onToggleTool: (toolName: string, disabled: boolean) => void
  onToggleNode: (node: TreeNode) => void
}): ReactNode {
  const { node, depth, pendingTools, busy, onToggleTool, onToggleNode } = props

  if (node.kind === 'leaf') {
    const pending = pendingTools.has(node.name)
    return (
      <div style={leafRowStyle(depth)} className={leafRowClass}>
        <div style={leafInfoStyle}>
          <div style={leafNameStyle}>{node.name}</div>
          {node.description ? <div style={leafDescStyle}>{node.description}</div> : null}
        </div>
        <div style={leafToggleStyle}>
          {node.disabled
            ? <Pill>已禁用</Pill>
            : <Pill active>已启用</Pill>}
          <Button
            onClick={() => onToggleTool(node.name, !node.disabled)}
            disabled={busy && pending}
          >
            {node.disabled ? '启用' : '禁用'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <PrefixNodeEntry
      node={node}
      depth={depth}
      pendingTools={pendingTools}
      busy={busy}
      onToggleTool={onToggleTool}
      onToggleNode={onToggleNode}
    />
  )
}

/** A collapsible internal node with batch toggle. */
function PrefixNodeEntry(props: {
  node: TreeNode
  depth: number
  pendingTools: Set<string>
  busy: boolean
  onToggleTool: (toolName: string, disabled: boolean) => void
  onToggleNode: (node: TreeNode) => void
}): ReactNode {
  const { node, depth, pendingTools, busy, onToggleTool, onToggleNode } = props
  const [open, setOpen] = useState(depth < 1)

  if (node.kind !== 'node') return null

  const counts = countLeaves(node)
  const allDisabled = counts.disabled === counts.total
  const anyEnabled = counts.disabled < counts.total
  const nodePending = collectLeafNames(node).some(n => pendingTools.has(n))

  const statusPill = allDisabled
    ? <Pill>全部已禁用</Pill>
    : <Pill active>{counts.total - counts.disabled}/{counts.total}</Pill>

  return (
    <div>
      <div
        style={nodeHeaderStyle(depth)}
        className={nodeHeaderClass}
        onClick={() => setOpen(!open)}
      >
        <Chevron open={open} />
        <span style={nodeLabelStyle}>{node.label}</span>
        <div style={nodeActionsStyle}>
          {statusPill}
          <Button
            onClick={(e: React.MouseEvent) => { e.stopPropagation(); onToggleNode(node) }}
            disabled={busy && nodePending}
          >
            {anyEnabled ? '全部禁用' : '全部启用'}
          </Button>
        </div>
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {node.children.map(child => (
            <TreeEntry
              key={child.kind === 'node' ? child.prefix : child.name}
              node={child}
              depth={depth + 1}
              pendingTools={pendingTools}
              busy={busy}
              onToggleTool={onToggleTool}
              onToggleNode={onToggleNode}
            />
          ))}
        </div>
      )}
    </div>
  )
}
